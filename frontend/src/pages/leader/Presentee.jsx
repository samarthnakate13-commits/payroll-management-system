import React, { useState, useEffect, useRef, useCallback } from 'react';
import { apiFetch } from '../../api';
import { formatDate, formatTime } from '../../utils/formatters';

export const COMPANY_HOURS = 9;
export const EXTRA_MINUTES = 30;

export function getProductionHoursDetails(production_hours, isHalfDay = false) {
  if (production_hours === null || production_hours === undefined) {
    return { chipText: '—', chipColor: null, overtimeText: '—' };
  }
  const target = isHalfDay ? COMPANY_HOURS / 2 : COMPANY_HOURS;
  const prodHours = Number(production_hours);
  const prodMinutes = Math.round(prodHours * 60);
  const targetMinutes = Math.round(target * 60);
  const diffMinutes = prodMinutes - targetMinutes;

  // Solid chip color:
  // red = less than target
  // green = target up to target + 30 min
  // amber = 30 min or more extra (#FFF1C2 / #B7791F)
  let chipColor = '#C62828';
  let chipTextColor = '#FFFFFF';
  if (diffMinutes >= 0 && diffMinutes <= EXTRA_MINUTES) {
    chipColor = '#2E7D32';
    chipTextColor = '#FFFFFF';
  } else if (diffMinutes > EXTRA_MINUTES) {
    chipColor = '#FFF1C2';
    chipTextColor = '#B7791F';
  }

  let overtimeText = '—';
  if (diffMinutes > 0) {
    const hrs = Math.floor(diffMinutes / 60);
    const mins = diffMinutes % 60;
    if (hrs > 0 && mins > 0) {
      overtimeText = `${hrs} h ${mins} Min`;
    } else if (hrs > 0) {
      overtimeText = `${hrs} h`;
    } else {
      overtimeText = `${mins} Min`;
    }
  }

  return {
    chipText: `${prodHours % 1 === 0 ? prodHours : prodHours.toFixed(1)} hrs`,
    chipColor,
    chipTextColor,
    overtimeText,
  };
}

function getInitials(name) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function Presentee() {
  const todayStr = getTodayString();
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [roster, setRoster] = useState([]);

  // Client-side search and filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Calendar popover state
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calYear, setCalYear] = useState(() => parseInt(todayStr.split('-')[0], 10));
  const [calMonth, setCalMonth] = useState(() => parseInt(todayStr.split('-')[1], 10));
  const calendarRef = useRef(null);

  // Inline action / confirmation state: { employee_id, status }
  const [confirmAction, setConfirmAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rowError, setRowError] = useState(null); // { employee_id, message }

  const isToday = selectedDate === todayStr;

  // Fetch roster
  const fetchRoster = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        setError(null);

        const endpoint = selectedDate === todayStr
          ? '/attendance/roster'
          : `/attendance/roster?date=${selectedDate}`;

        const res = await apiFetch(endpoint);
        setRoster(Array.isArray(res?.data) ? res.data : []);
      } catch (err) {
        console.error('Failed to fetch roster:', err);
        setError(err.message || 'Could not load attendance roster');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [selectedDate, todayStr]
  );

  useEffect(() => {
    fetchRoster();
  }, [fetchRoster]);

  // Poll today's roster every 30s WITHOUT flicker
  useEffect(() => {
    if (!isToday) return;

    const timer = setInterval(() => {
      // Skip refresh while a Confirm is open
      if (confirmAction !== null) return;
      fetchRoster(true);
    }, 30000);

    return () => clearInterval(timer);
  }, [isToday, confirmAction, fetchRoster]);

  // Close calendar popover on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (calendarRef.current && !calendarRef.current.contains(event.target)) {
        setCalendarOpen(false);
      }
    }
    if (calendarOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [calendarOpen]);

  // Handle Mark Action Submit
  const handleMarkSubmit = async () => {
    if (!confirmAction) return;
    try {
      setActionLoading(true);
      setRowError(null);

      await apiFetch('/attendance/mark', {
        method: 'PATCH',
        body: {
          employee_id: confirmAction.employee_id,
          status: confirmAction.status,
        },
      });

      // Update row in place
      setRoster((prev) =>
        prev.map((emp) => {
          if (emp.employee_id === confirmAction.employee_id) {
            return {
              ...emp,
              status: confirmAction.status,
              marked_at: new Date().toISOString(),
              marked_by_name: 'You',
            };
          }
          return emp;
        })
      );
      setConfirmAction(null);
    } catch (err) {
      console.error('Mark attendance failed:', err);
      setRowError({
        employee_id: confirmAction.employee_id,
        message: err.message || 'Failed to mark attendance',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Calendar Day Click
  const handleSelectCalendarDate = (year, month, day) => {
    const formatted = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (formatted > todayStr) return; // Future date blocked
    setSelectedDate(formatted);
    setCalendarOpen(false);
    setCurrentPage(1);
    setConfirmAction(null);
    setRowError(null);
  };

  // Calendar Navigation
  const prevMonth = () => {
    if (calMonth === 1) {
      setCalYear((y) => y - 1);
      setCalMonth(12);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    const nextY = calMonth === 12 ? calYear + 1 : calYear;
    const nextM = calMonth === 12 ? 1 : calMonth + 1;
    // Don't navigate into future months
    const todayY = parseInt(todayStr.split('-')[0], 10);
    const todayM = parseInt(todayStr.split('-')[1], 10);
    if (nextY > todayY || (nextY === todayY && nextM > todayM)) {
      return;
    }
    setCalYear(nextY);
    setCalMonth(nextM);
  };

  // Render Calendar Grid
  const daysInMonth = new Date(calYear, calMonth, 0).getDate();
  const firstDayWeekday = new Date(calYear, calMonth - 1, 1).getDay(); // 0 = Sun
  const calDays = [];
  for (let i = 0; i < firstDayWeekday; i++) {
    calDays.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    calDays.push(d);
  }

  // Filter roster client-side
  const filteredRoster = roster.filter((emp) => {
    const matchName = emp.full_name?.toLowerCase().includes(searchTerm.toLowerCase().trim());
    if (!matchName) return false;

    if (statusFilter === 'all') return true;
    if (statusFilter === 'waiting') return emp.status === 'logged_in';
    if (statusFilter === 'not_logged_in') return emp.status === 'not_logged_in';
    return emp.status === statusFilter;
  });

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredRoster.length / rowsPerPage));
  const validPage = Math.min(currentPage, totalPages);
  const startIndex = (validPage - 1) * rowsPerPage;
  const paginatedRows = filteredRoster.slice(startIndex, startIndex + rowsPerPage);

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header with Title and Date Picker */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#1F2933] tracking-tight">
            Employee attendance
          </h1>
          <p className="text-sm text-[#5B6470] mt-1 font-normal">
            Daily team roster and attendance management
          </p>
        </div>

        {/* Date Selector Popover Button */}
        <div className="relative" ref={calendarRef}>
          <button
            onClick={() => setCalendarOpen((v) => !v)}
            className="flex items-center gap-2.5 px-4 py-2 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-sm font-semibold text-[#1F2933] hover:border-[#B4531C] shadow-xs transition-colors"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B4531C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span>
              {isToday ? `Today (${formatDate(todayStr)})` : formatDate(selectedDate)}
            </span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {/* Calendar Popover */}
          {calendarOpen && (
            <div className="absolute right-0 mt-2 z-50 w-72 p-4 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl shadow-md">
              {/* Month Navigation */}
              <div className="flex items-center justify-between pb-3 border-b border-[#E8DCC4]">
                <button
                  onClick={prevMonth}
                  className="p-1 hover:bg-[#FBF5E6] rounded-lg text-[#1F2933] transition-colors"
                  aria-label="Previous month"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                </button>
                <span className="text-sm font-bold text-[#1F2933]">
                  {MONTH_NAMES[calMonth - 1]} {calYear}
                </span>
                <button
                  onClick={nextMonth}
                  className="p-1 hover:bg-[#FBF5E6] rounded-lg text-[#1F2933] transition-colors"
                  aria-label="Next month"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
              </div>

              {/* Day of Week Headers */}
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[#5B6470] my-2">
                <span>Su</span>
                <span>Mo</span>
                <span>Tu</span>
                <span>We</span>
                <span>Th</span>
                <span>Fr</span>
                <span>Sa</span>
              </div>

              {/* Days Grid */}
              <div className="grid grid-cols-7 gap-1">
                {calDays.map((d, idx) => {
                  if (d === null) {
                    return <div key={`empty-${idx}`} />;
                  }
                  const dateStr = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                  const isFuture = dateStr > todayStr;
                  const isCurrentDay = dateStr === todayStr;
                  const isSelected = dateStr === selectedDate;

                  let cellClass = 'h-8 text-xs font-semibold rounded-lg flex items-center justify-center transition-colors ';
                  if (isSelected) {
                    cellClass += 'bg-[#B4531C] text-white shadow-xs';
                  } else if (isFuture) {
                    cellClass += 'text-[#CBD5E1] opacity-40 cursor-not-allowed';
                  } else if (isCurrentDay) {
                    cellClass += 'border border-[#B4531C] text-[#B4531C] hover:bg-[#FFF9F5]';
                  } else {
                    cellClass += 'text-[#1F2933] hover:bg-[#FBF5E6]';
                  }

                  return (
                    <button
                      key={dateStr}
                      disabled={isFuture}
                      onClick={() => handleSelectCalendarDate(calYear, calMonth, d)}
                      className={cellClass}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. Past Date Read-Only Banner */}
      {!isToday && (
        <div className="p-4 bg-[#FFF9F5] border border-[#B4531C]/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2 text-sm text-[#1F2933]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B4531C" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>
              Viewing <strong>{formatDate(selectedDate, 'full')}</strong>. Read only. Corrections go through HR or admin.
            </span>
          </div>
          <button
            onClick={() => setSelectedDate(todayStr)}
            className="px-4 py-1.5 bg-[#B4531C] hover:bg-[#974214] text-white text-xs font-semibold rounded-xl self-start sm:self-auto transition-colors"
          >
            Back to today
          </button>
        </div>
      )}

      {/* 3. Search and Filters Bar */}
      <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Search */}
        <div className="relative flex-1 max-w-sm">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5B6470]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </span>
          <input
            type="text"
            placeholder="Search employee name..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-10 pr-4 py-2 bg-[#FBF5E6] border border-[#E8DCC4] rounded-xl text-sm text-[#1F2933] placeholder-[#5B6470] focus:outline-none focus:border-[#B4531C] transition-colors"
          />
        </div>

        {/* Filter & Rows Per Page */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="app-select"
          >
            <option value="all">All Statuses</option>
            <option value="waiting">Waiting for you</option>
            <option value="present">Present</option>
            <option value="half-day">Half-day</option>
            <option value="absent">Absent</option>
            <option value="leave">Leave</option>
            <option value="not_logged_in">{isToday ? 'Not logged in' : 'No record'}</option>
          </select>

          {/* Rows Per Page */}
          <select
            value={rowsPerPage}
            onChange={(e) => {
              setRowsPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="app-select"
          >
            <option value={10}>10 per page</option>
            <option value={25}>25 per page</option>
          </select>
        </div>
      </div>

      {/* 4. Table */}
      {loading ? (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-8 space-y-4">
          <div className="h-10 bg-[#FBF5E6] rounded-xl animate-skeleton" />
          <div className="h-10 bg-[#FBF5E6] rounded-xl animate-skeleton" />
          <div className="h-10 bg-[#FBF5E6] rounded-xl animate-skeleton" />
          <div className="h-10 bg-[#FBF5E6] rounded-xl animate-skeleton" />
        </div>
      ) : error ? (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-8 text-center text-[#C62828]">
          <p className="font-semibold">{error}</p>
          <button
            onClick={() => fetchRoster()}
            className="mt-3 px-4 py-2 bg-[#B4531C] text-white text-xs font-semibold rounded-xl"
          >
            Retry
          </button>
        </div>
      ) : filteredRoster.length === 0 ? (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-12 text-center text-[#5B6470]">
          No matching employee attendance records found.
        </div>
      ) : (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FBF5E6] border-b border-[#E8DCC4] text-[11px] font-semibold text-[#5B6470] uppercase tracking-wider">
                  <th className="py-3.5 px-4">Employee</th>
                  <th className="py-3.5 px-3">Check In</th>
                  <th className="py-3.5 px-3">Status</th>
                  <th className="py-3.5 px-3">Check Out</th>
                  <th className="py-3.5 px-3">Production Hours</th>
                  <th className="py-3.5 px-3">Overtime</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCC4]/60 text-sm">
                {paginatedRows.map((emp) => {
                  const isHalfDay = emp.status === 'half-day';
                  const prodDetails = getProductionHoursDetails(emp.production_hours, isHalfDay);
                  const isMarked = ['present', 'absent', 'half-day', 'leave'].includes(emp.status);
                  const isConfirming = confirmAction?.employee_id === emp.employee_id;
                  const isRowInError = rowError?.employee_id === emp.employee_id;

                  // Status Chip Styling
                  let statusChip = null;
                  if (emp.status === 'present') {
                    statusChip = (
                      <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-[#DDF0DF] border border-[#2E7D32] text-[#2E7D32]">
                        Present
                      </span>
                    );
                  } else if (emp.status === 'absent') {
                    statusChip = (
                      <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-[#FBE0DD] border border-[#C62828] text-[#C62828]">
                        Absent
                      </span>
                    );
                  } else if (emp.status === 'half-day') {
                    statusChip = (
                      <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-[#FFF1C2] border border-[#B7791F] text-[#B7791F]">
                        Half-day
                      </span>
                    );
                  } else if (emp.status === 'leave') {
                    statusChip = (
                      <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-[#FBEADB] border border-[#B4531C] text-[#B4531C]">
                        Leave
                      </span>
                    );
                  } else if (emp.status === 'logged_in') {
                    statusChip = (
                      <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-[#FFF9F5] border border-dashed border-[#B4531C] text-[#B4531C]">
                        Waiting for you
                      </span>
                    );
                  } else {
                    // not_logged_in
                    statusChip = (
                      <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-[#F1F3F5] border border-[#D0D7DE] text-[#5B6470]">
                        {isToday ? 'Not logged in' : 'No record'}
                      </span>
                    );
                  }

                  return (
                    <tr
                      key={emp.employee_id}
                      className="hover:bg-[#FBF5E6]/40 transition-colors"
                    >
                      {/* Employee */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-[#FBEADB] text-[#B4531C] font-semibold text-xs flex items-center justify-center flex-shrink-0">
                            {getInitials(emp.full_name)}
                          </div>
                          <span className="font-bold text-[#1F2933]">
                            {emp.full_name}
                          </span>
                        </div>
                      </td>

                      {/* Check In */}
                      <td className="py-3.5 px-3 text-[#5B6470]">
                        {emp.logged_in_at ? formatTime(emp.logged_in_at) : '—'}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3">{statusChip}</td>

                      {/* Check Out */}
                      <td className="py-3.5 px-3 text-[#5B6470]">
                        {emp.checked_out_at ? formatTime(emp.checked_out_at) : '—'}
                      </td>

                      {/* Production Hours (Solid chip) */}
                      <td className="py-3.5 px-3">
                        {prodDetails.chipColor ? (
                          <span
                            style={{
                              backgroundColor: prodDetails.chipColor,
                              color: prodDetails.chipTextColor || '#FFFFFF'
                            }}
                            className="inline-block px-2.5 py-0.5 text-xs font-bold rounded-md shadow-xs"
                          >
                            {prodDetails.chipText}
                          </span>
                        ) : (
                          <span className="text-[#5B6470]">—</span>
                        )}
                      </td>

                      {/* Overtime */}
                      <td className="py-3.5 px-3 text-[#5B6470] font-medium">
                        {prodDetails.overtimeText}
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 text-right">
                        {!isToday ? (
                          <span className="text-xs text-[#5B6470] italic">
                            Read only
                          </span>
                        ) : isMarked ? (
                          <div className="text-xs text-[#5B6470]">
                            Marked by {emp.marked_by_name || 'Leader'} at {emp.marked_at ? formatTime(emp.marked_at) : '—'}
                          </div>
                        ) : isConfirming ? (
                          <div className="inline-flex flex-col items-end gap-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-[#1F2933]">
                                Mark {confirmAction.status}?
                              </span>
                              <button
                                disabled={actionLoading}
                                onClick={handleMarkSubmit}
                                className="px-2.5 py-1 bg-[#B4531C] text-white text-xs font-semibold rounded hover:bg-[#974214] transition-colors"
                              >
                                Confirm
                              </button>
                              <button
                                disabled={actionLoading}
                                onClick={() => {
                                  setConfirmAction(null);
                                  setRowError(null);
                                }}
                                className="px-2.5 py-1 border border-[#E8DCC4] text-[#5B6470] text-xs font-medium rounded hover:bg-black/5 transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                            {isRowInError && (
                              <span className="text-[11px] text-[#C62828] font-medium">
                                {rowError.message}
                              </span>
                            )}
                          </div>
                        ) : emp.on_approved_leave && emp.status === 'not_logged_in' ? (
                          <button
                            onClick={() => {
                              setConfirmAction({
                                employee_id: emp.employee_id,
                                status: 'leave',
                              });
                              setRowError(null);
                            }}
                            className="px-3 py-1.5 bg-[#B4531C] hover:bg-[#974214] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
                          >
                            Confirm Leave
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setConfirmAction({
                                  employee_id: emp.employee_id,
                                  status: 'present',
                                });
                                setRowError(null);
                              }}
                              className="px-2.5 py-1 bg-[#DDF0DF] border border-[#2E7D32] text-[#2E7D32] hover:bg-[#c9e8cb] text-xs font-semibold rounded-md transition-colors"
                            >
                              Present
                            </button>
                            <button
                              onClick={() => {
                                setConfirmAction({
                                  employee_id: emp.employee_id,
                                  status: 'half-day',
                                });
                                setRowError(null);
                              }}
                              className="px-2.5 py-1 bg-[#FFF1C2] border border-[#B7791F] text-[#B7791F] hover:bg-[#fde7a0] text-xs font-semibold rounded-md transition-colors"
                            >
                              Half-day
                            </button>
                            <button
                              onClick={() => {
                                setConfirmAction({
                                  employee_id: emp.employee_id,
                                  status: 'absent',
                                });
                                setRowError(null);
                              }}
                              className="px-2.5 py-1 bg-[#FBE0DD] border border-[#C62828] text-[#C62828] hover:bg-[#f6c8c4] text-xs font-semibold rounded-md transition-colors"
                            >
                              Absent
                            </button>
                            <button
                              onClick={() => {
                                setConfirmAction({
                                  employee_id: emp.employee_id,
                                  status: 'leave',
                                });
                                setRowError(null);
                              }}
                              className="px-2.5 py-1 bg-[#FBEADB] border border-[#B4531C] text-[#B4531C] hover:bg-[#f7dac4] text-xs font-semibold rounded-md transition-colors"
                            >
                              Leave
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Bar */}
          <div className="p-4 bg-[#FBF5E6] border-t border-[#E8DCC4] flex items-center justify-between text-xs text-[#5B6470]">
            <span>
              Showing {filteredRoster.length > 0 ? startIndex + 1 : 0} to{' '}
              {Math.min(startIndex + rowsPerPage, filteredRoster.length)} of {filteredRoster.length} employees
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={validPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-lg font-medium text-[#1F2933] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-black/5 transition-colors"
              >
                Previous
              </button>
              <span className="font-semibold text-[#1F2933]">
                {validPage} / {totalPages}
              </span>
              <button
                disabled={validPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-lg font-medium text-[#1F2933] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-black/5 transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
