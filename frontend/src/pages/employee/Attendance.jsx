import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiFetch } from '../../api';
import { useAuth } from '../../AuthContext';
import { formatDate, formatTime } from '../../utils/formatters';
import CustomSelect from '../../components/CustomSelect';
import { getMyCorrectionRequests } from './attendanceApi';
import { isCorrectable, showsMarker, getRequestedStatusOptions } from './attendanceCorrectionUtils';
import CorrectionModal from '../../components/employee/CorrectionModal';
import TodayAttendanceCard from '../../components/shared/TodayAttendanceCard';

export { isCorrectable, showsMarker, getRequestedStatusOptions };

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function Attendance({ showTodayCard = true }) {
  let user = null;
  try {
    const auth = useAuth();
    if (auth) {
      user = auth.user;
    }
  } catch (e) {
    // Outside AuthProvider fallback
  }
  const location = useLocation();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Month selector (last 12 months)
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1; // 1-12
  const todayDateStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  // Generate last 12 months options
  const monthOptions = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(currentYear, currentMonth - 1 - i, 1);
    const yr = d.getFullYear();
    const mo = d.getMonth() + 1;
    monthOptions.push({
      year: yr,
      month: mo,
      label: `${MONTH_NAMES[mo - 1]} ${yr}`
    });
  }

  const [selectedMonthOption, setSelectedMonthOption] = useState(monthOptions[0]);
  const [monthAttendance, setMonthAttendance] = useState([]);
  const [leaveBalance, setLeaveBalance] = useState(null);
  const [approvedLeaves, setApprovedLeaves] = useState([]);
  
  // Correction requests state
  const [correctionRequests, setCorrectionRequests] = useState([]);
  const [correctionsLoading, setCorrectionsLoading] = useState(true);
  const [correctionsError, setCorrectionsError] = useState(null);

  // Modal & Banner state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalPrefillDate, setModalPrefillDate] = useState(null);
  const [successBanner, setSuccessBanner] = useState('');

  // Auto-dismiss banner after 3 seconds
  useEffect(() => {
    if (successBanner) {
      const timer = setTimeout(() => {
        setSuccessBanner('');
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [successBanner]);

  // Load attendance data for selected month
  const fetchMonthData = async () => {
    try {
      setLoading(true);
      setError(null);
      const monthRes = await apiFetch(
        `/attendance?month=${selectedMonthOption.month}&year=${selectedMonthOption.year}&scope=mine`
      );
      let list = [];
      if (monthRes) {
        if (Array.isArray(monthRes.data)) {
          list = monthRes.data;
        }
      }
      setMonthAttendance(list);
    } catch (err) {
      console.error('Failed to load attendance:', err);
      let msg = 'Could not load attendance data';
      if (err) {
        if (err.message) {
          msg = err.message;
        }
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Load correction requests (isolated so failure does not block calendar)
  const fetchCorrectionRequests = async () => {
    try {
      setCorrectionsLoading(true);
      setCorrectionsError(null);
      const res = await getMyCorrectionRequests();
      let list = [];
      if (res) {
        if (Array.isArray(res.data)) {
          list = res.data;
        }
      }
      setCorrectionRequests(list);
    } catch (err) {
      console.error('Failed to load correction requests:', err);
      let msg = 'Could not load correction requests';
      if (err) {
        if (err.message) {
          msg = err.message;
        }
      }
      setCorrectionsError(msg);
    } finally {
      setCorrectionsLoading(false);
    }
  };

  // Load leave balance and approved leaves
  const fetchLeaveData = async () => {
    try {
      const balRes = await apiFetch('/leave/balance');
      if (balRes) {
        if (balRes.data) {
          setLeaveBalance(balRes.data);
        }
      }
    } catch (balErr) {
      console.error('Failed to load leave balance:', balErr);
    }

    try {
      const leavesRes = await apiFetch('/leaves?scope=mine');
      if (leavesRes) {
        if (Array.isArray(leavesRes.data)) {
          const approved = [];
          for (let i = 0; i < leavesRes.data.length; i++) {
            const item = leavesRes.data[i];
            if (item.status === 'approved') {
              approved.push(item);
            }
          }
          setApprovedLeaves(approved);
        }
      }
    } catch (leavesErr) {
      console.error('Failed to load approved leaves:', leavesErr);
    }
  };

  useEffect(() => {
    fetchMonthData();
  }, [selectedMonthOption]);

  useEffect(() => {
    fetchCorrectionRequests();
    fetchLeaveData();
  }, []);

  // Set of dates with pending correction requests
  const pendingDates = new Set();
  let pendingCount = 0;
  let approvedCount = 0;
  let rejectedCount = 0;

  for (let i = 0; i < correctionRequests.length; i++) {
    const item = correctionRequests[i];
    if (item.status === 'pending') {
      pendingDates.add(item.date);
      pendingCount++;
    } else if (item.status === 'approved') {
      approvedCount++;
    } else if (item.status === 'rejected') {
      rejectedCount++;
    }
  }

  // Build calendar matrix (Monday first)
  const selYear = selectedMonthOption.year;
  const selMonth = selectedMonthOption.month; // 1-12
  const daysInMonth = new Date(selYear, selMonth, 0).getDate();

  // First day of month: 0=Sun, 1=Mon, ..., 6=Sat
  const firstDaySun = new Date(selYear, selMonth - 1, 1).getDay();
  // Convert to Monday-first (0=Mon, 1=Tue, ..., 6=Sun)
  const firstDayMon = (firstDaySun + 6) % 7;

  // Map attendance records by day 'YYYY-MM-DD'
  const attendanceMap = {};
  monthAttendance.forEach((rec) => {
    if (rec.date) {
      let dateKey = rec.date;
      if (dateKey instanceof Date) {
        dateKey = dateKey.toISOString().split('T')[0];
      } else if (typeof dateKey === 'string') {
        dateKey = dateKey.slice(0, 10);
      }
      attendanceMap[dateKey] = rec;
    }
  });

  // Overlay APPROVED leave days from GET /leaves?scope=mine
  approvedLeaves.forEach((leave) => {
    if (leave.start_date && leave.end_date) {
      const sStr = String(leave.start_date).slice(0, 10);
      const eStr = String(leave.end_date).slice(0, 10);
      const sParts = sStr.split('-').map(Number);
      const eParts = eStr.split('-').map(Number);
      let cur = new Date(sParts[0], sParts[1] - 1, sParts[2]);
      const end = new Date(eParts[0], eParts[1] - 1, eParts[2]);

      while (cur <= end) {
        const cYear = cur.getFullYear();
        const cMonth = cur.getMonth() + 1;
        const cDay = cur.getDate();
        if (cYear === selYear && cMonth === selMonth) {
          const dow = cur.getDay(); // 0 is Sunday, 6 is Saturday
          if (dow !== 0 && dow !== 6) {
            // Weekday only: weekends untouched!
            const dateStr = `${cYear}-${String(cMonth).padStart(2, '0')}-${String(cDay).padStart(2, '0')}`;
            if (!attendanceMap[dateStr]) {
              attendanceMap[dateStr] = {
                date: dateStr,
                status: 'leave',
                leave_overlay: true
              };
            }
          }
        }
        cur.setDate(cur.getDate() + 1);
      }
    }
  });

  // Calculate summary counts for the selected month using attendanceMap
  const summaryCounts = {
    present: 0,
    halfDay: 0,
    absent: 0,
    leave: 0
  };

  for (let d = 1; d <= daysInMonth; d++) {
    const dStr = `${selYear}-${String(selMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const rec = attendanceMap[dStr];
    if (rec) {
      if (rec.status === 'present') {
        summaryCounts.present++;
      } else if (rec.status === 'half-day') {
        summaryCounts.halfDay++;
      } else if (rec.status === 'absent') {
        summaryCounts.absent++;
      } else if (rec.status === 'leave') {
        summaryCounts.leave++;
      }
    }
  }

  // Calculate eligible dates for correction in current month (newest first)
  const eligibleDates = [];
  const isCurrentMonthViewed = selYear === currentYear && selMonth === currentMonth;
  if (isCurrentMonthViewed) {
    const currentDay = today.getDate();
    for (let day = currentDay; day >= 1; day--) {
      const dateStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const rec = attendanceMap[dateStr];
      const eligible = isCorrectable(dateStr, rec, pendingDates);
      if (eligible) {
        let label = formatDate(dateStr, 'full');
        if (rec) {
          if (rec.status) {
            label = `${formatDate(dateStr, 'full')} (${rec.status})`;
          }
        } else {
          label = `${formatDate(dateStr, 'full')} (Not marked)`;
        }
        let recStatus = 'not_marked';
        if (rec) {
          if (rec.status) {
            recStatus = rec.status;
          }
        }
        eligibleDates.push({
          date: dateStr,
          status: recStatus,
          label: label
        });
      }
    }
  }

  const isEarlierMonth = selYear < currentYear || (selYear === currentYear && selMonth < currentMonth);

  // Calculate working days so far (Mon-Fri)
  let workingDaysSoFar = 0;
  let lastDayToCount = 0;
  if (isCurrentMonthViewed) {
    lastDayToCount = today.getDate();
  } else if (isEarlierMonth) {
    lastDayToCount = daysInMonth;
  }

  for (let day = 1; day <= lastDayToCount; day++) {
    const dObj = new Date(selYear, selMonth - 1, day);
    const dow = dObj.getDay();
    if (dow !== 0 && dow !== 6) {
      workingDaysSoFar++;
    }
  }

  const recordedDaysCount = summaryCounts.present + summaryCounts.halfDay + summaryCounts.absent + summaryCounts.leave;
  let notMarkedDays = workingDaysSoFar - recordedDaysCount;
  if (notMarkedDays < 0) {
    notMarkedDays = 0;
  }

  let presentPct = 0;
  let halfDayPct = 0;
  let absentPct = 0;
  let leavePct = 0;
  if (workingDaysSoFar > 0) {
    presentPct = (summaryCounts.present / workingDaysSoFar) * 100;
    halfDayPct = (summaryCounts.halfDay / workingDaysSoFar) * 100;
    absentPct = (summaryCounts.absent / workingDaysSoFar) * 100;
    leavePct = (summaryCounts.leave / workingDaysSoFar) * 100;
  }

  const handleOpenModal = (prefillDate) => {
    if (prefillDate) {
      setModalPrefillDate(prefillDate);
    } else if (eligibleDates.length > 0) {
      setModalPrefillDate(eligibleDates[0].date);
    } else {
      setModalPrefillDate(null);
    }
    setIsModalOpen(true);
  };

  let subtitleText = 'Log in daily. Your team leader confirms your status.';
  let correctionCardSubtitle = 'Marked absent by mistake? Ask HR to fix it.';
  let modalSuccessMsg = 'Request sent to HR';

  if (user) {
    if (user.role === 'leader' || user.role === 'hr') {
      subtitleText = 'Log in daily. Admin confirms your status.';
      correctionCardSubtitle = 'Marked absent by mistake? Ask Admin to fix it.';
      modalSuccessMsg = 'Request sent to Admin';
    }
  }

  const handleModalSuccess = () => {
    setSuccessBanner(modalSuccessMsg);
    fetchCorrectionRequests();
    fetchMonthData();
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-48 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-44 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
          <div className="h-44 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
        </div>
        <div className="h-96 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-sm">
        <p className="text-base text-[#B71C1C] font-medium mb-4">{error}</p>
        <button
          onClick={fetchMonthData}
          className="px-5 py-2.5 bg-[#B4531C] hover:bg-[#9A4213] text-white font-medium rounded-xl transition-colors duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  let requestCorrectionBtnTitle = '';
  if (eligibleDates.length === 0) {
    requestCorrectionBtnTitle = 'No dates to correct';
  }

  let shouldShowTodayCard = false;
  if (showTodayCard) {
    shouldShowTodayCard = true;
  } else if (location.pathname.includes('/attendance')) {
    shouldShowTodayCard = true;
  }

  const handleRequestLeave = () => {
    if (location.pathname.startsWith('/leader')) {
      navigate('/leader/my-leave');
    } else if (location.pathname.startsWith('/hr')) {
      navigate('/hr/my-leave');
    } else {
      navigate('/employee/leave?apply=true');
    }
  };

  let balanceYear = selYear;
  let remainingDays = 12;
  let totalDays = 12;
  let usedDays = 0;
  let pendingDays = 0;

  if (leaveBalance) {
    if (leaveBalance.year !== undefined && leaveBalance.year !== null) {
      balanceYear = leaveBalance.year;
    }
    if (leaveBalance.remaining !== undefined && leaveBalance.remaining !== null) {
      remainingDays = leaveBalance.remaining;
    }
    if (leaveBalance.total !== undefined && leaveBalance.total !== null) {
      totalDays = leaveBalance.total;
    }
    if (leaveBalance.used !== undefined && leaveBalance.used !== null) {
      usedDays = leaveBalance.used;
    }
    if (leaveBalance.pending !== undefined && leaveBalance.pending !== null) {
      pendingDays = leaveBalance.pending;
    }
  }

  return (
    <div className="space-y-7 pb-12">
      {/* Success Notification Banner */}
      {successBanner && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#DDF0DF] border border-[#2E7D32]/30 text-[#1B5E20] px-4 py-3 rounded-xl flex items-center justify-between shadow-sm animate-fade-in-up"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <svg className="w-5 h-5 text-[#2E7D32]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner('')}
            aria-label="Dismiss banner"
            className="text-[#1B5E20] hover:text-[#0D3813] p-1 rounded-lg transition-colors"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      )}

      {/* Top Header & Month selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#1F2933] tracking-tight">
            Attendance
          </h1>
          <p className="text-sm text-[#5B6470] mt-1 font-normal">
            {subtitleText}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <label htmlFor="month-select" className="text-xs font-semibold text-[#5B6470] tracking-wide uppercase">
            Month
          </label>
          <CustomSelect
            id="month-select"
            value={`${selectedMonthOption.year}-${selectedMonthOption.month}`}
            onChange={(e) => {
              const [y, m] = e.target.value.split('-').map(Number);
              const found = monthOptions.find((o) => o.year === y && o.month === m);
              if (found) {
                setSelectedMonthOption(found);
              }
            }}
            aria-label="Select attendance month"
          >
            {monthOptions.map((opt) => (
              <option key={`${opt.year}-${opt.month}`} value={`${opt.year}-${opt.month}`}>
                {opt.label}
              </option>
            ))}
          </CustomSelect>
        </div>
      </div>

      {/* Row 1: Today's attendance and Leave balance (equal height, 2 columns on desktop, stacked on mobile) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {shouldShowTodayCard && (
          <TodayAttendanceCard />
        )}

        {/* Leave balance & Request Leave */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 flex flex-col justify-between shadow-sm">
          <div>
            <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
              Leave balance ({balanceYear})
            </span>
            <div className="flex flex-wrap items-center gap-3 sm:gap-6 mt-2">
              <div className="text-2xl font-bold text-[#1F2933]">
                {remainingDays}
                <span className="text-xs font-normal text-[#5B6470] ml-1.5">days remaining</span>
              </div>
              <div className="h-4 w-px bg-[#E8DCC4] hidden sm:block" />
              <div className="flex items-center gap-3 text-xs text-[#5B6470]">
                <span>Total: <strong className="text-[#1F2933] font-semibold">{totalDays}</strong></span>
                <span>Used: <strong className="text-[#1F2933] font-semibold">{usedDays}</strong></span>
                <span>Pending: <strong className="text-[#1F2933] font-semibold">{pendingDays}</strong></span>
              </div>
            </div>
          </div>

          <div className="mt-auto pt-4 h-9 flex items-center">
            <button
              type="button"
              onClick={handleRequestLeave}
              className="h-9 px-5 bg-[#B4531C] hover:bg-[#9A4213] text-white text-xs font-medium rounded-xl transition-all duration-150 inline-flex items-center justify-center whitespace-nowrap shadow-sm"
            >
              Request Leave
            </button>
          </div>
        </div>
      </div>

      {/* Inline styles for segmented progress bar animation */}
      <style>{`
        @keyframes segmentGrow {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
      `}</style>

      {/* Row 2: Attendance corrections card and Attendance overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {/* Attendance Corrections Card (Row 2 Left) */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 flex flex-col justify-between shadow-sm">
          <div>
            <span className="text-xs font-medium text-[#5B6470]">
              Attendance corrections
            </span>
            <p className="text-sm font-semibold text-[#1F2933] mt-2 mb-3">
              {correctionCardSubtitle}
            </p>

            {/* Count Tiles */}
            <div className="grid grid-cols-3 gap-2.5 my-3">
              <div className="bg-[#FFF1C2] text-[#744210] border border-[#B7791F]/30 rounded-xl p-3 flex flex-col justify-between min-h-[72px]">
                <span className="text-xl font-bold">{pendingCount}</span>
                <span className="text-xs font-medium">Pending</span>
              </div>
              <div className="bg-[#DDF0DF] text-[#1B5E20] border border-[#2E7D32]/30 rounded-xl p-3 flex flex-col justify-between min-h-[72px]">
                <span className="text-xl font-bold">{approvedCount}</span>
                <span className="text-xs font-medium">Approved</span>
              </div>
              <div className="bg-[#FBE0DD] text-[#B71C1C] border border-[#C62828]/30 rounded-xl p-3 flex flex-col justify-between min-h-[72px]">
                <span className="text-xl font-bold">{rejectedCount}</span>
                <span className="text-xs font-medium">Rejected</span>
              </div>
            </div>
          </div>

          <div className="mt-auto pt-3 h-9 flex items-center">
            <button
              type="button"
              onClick={() => handleOpenModal(null)}
              disabled={eligibleDates.length === 0}
              title={requestCorrectionBtnTitle}
              className="h-9 px-5 bg-[#B4531C] hover:bg-[#9A4213] text-white text-xs font-medium rounded-xl transition-all duration-150 disabled:opacity-50 inline-flex items-center justify-center whitespace-nowrap shadow-sm"
            >
              Request correction
            </button>
          </div>
        </div>

        {/* Attendance Overview Card (Row 1 Right) */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 flex flex-col justify-between shadow-sm">
          <div>
            <span className="text-xs font-medium text-[#5B6470]">
              Attendance overview
            </span>
            <p className="text-xs text-[#5B6470] mt-1 font-normal">
              {selectedMonthOption.label} · {workingDaysSoFar} working days so far
            </p>

            {/* Segmented Progress Bar */}
            <div
              className="w-full h-3 rounded-full bg-[#E8DCC4] overflow-hidden flex my-3"
              role="progressbar"
              aria-valuenow={recordedDaysCount}
              aria-valuemin={0}
              aria-valuemax={workingDaysSoFar}
              aria-label="Attendance working days progress bar"
            >
              {presentPct > 0 && (
                <div
                  className="h-full bg-[#2E7D32] origin-left motion-reduce:!transform-none motion-reduce:!animate-none"
                  style={{ width: `${presentPct}%`, animation: 'segmentGrow 500ms ease-out 0ms both' }}
                  title={`Present: ${summaryCounts.present} days`}
                  aria-label={`Present: ${summaryCounts.present} days`}
                />
              )}
              {halfDayPct > 0 && (
                <div
                  className="h-full bg-[#B7791F] origin-left motion-reduce:!transform-none motion-reduce:!animate-none"
                  style={{ width: `${halfDayPct}%`, animation: 'segmentGrow 500ms ease-out 80ms both' }}
                  title={`Half-day: ${summaryCounts.halfDay} days`}
                  aria-label={`Half-day: ${summaryCounts.halfDay} days`}
                />
              )}
              {absentPct > 0 && (
                <div
                  className="h-full bg-[#C62828] origin-left motion-reduce:!transform-none motion-reduce:!animate-none"
                  style={{ width: `${absentPct}%`, animation: 'segmentGrow 500ms ease-out 160ms both' }}
                  title={`Absent: ${summaryCounts.absent} days`}
                  aria-label={`Absent: ${summaryCounts.absent} days`}
                />
              )}
              {leavePct > 0 && (
                <div
                  className="h-full bg-[#B4531C] opacity-80 origin-left motion-reduce:!transform-none motion-reduce:!animate-none"
                  style={{ width: `${leavePct}%`, animation: 'segmentGrow 500ms ease-out 240ms both' }}
                  title={`Leave: ${summaryCounts.leave} days`}
                  aria-label={`Leave: ${summaryCounts.leave} days`}
                />
              )}
            </div>

            <p className="text-xs text-[#5B6470] mt-1 font-normal">
              Not marked: {notMarkedDays} {notMarkedDays === 1 ? 'day' : 'days'}
            </p>
          </div>

          {/* Four Count Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-auto pt-3">
            <div className="bg-[#DDF0DF] text-[#1B5E20] border border-[#2E7D32]/30 rounded-xl p-3 flex flex-col justify-between min-h-[72px]">
              <span className="text-xl font-bold">{summaryCounts.present}</span>
              <span className="text-xs font-medium">Present</span>
            </div>
            <div className="bg-[#FFF1C2] text-[#744210] border border-[#B7791F]/30 rounded-xl p-3 flex flex-col justify-between min-h-[72px]">
              <span className="text-xl font-bold">{summaryCounts.halfDay}</span>
              <span className="text-xs font-medium">Half-day</span>
            </div>
            <div className="bg-[#FBE0DD] text-[#B71C1C] border border-[#C62828]/30 rounded-xl p-3 flex flex-col justify-between min-h-[72px]">
              <span className="text-xl font-bold">{summaryCounts.absent}</span>
              <span className="text-xs font-medium">Absent</span>
            </div>
            <div className="bg-[#FDE8D7] text-[#7C2D12] border border-[#B4531C]/30 rounded-xl p-3 flex flex-col justify-between min-h-[72px]">
              <span className="text-xl font-bold">{summaryCounts.leave}</span>
              <span className="text-xs font-medium">Leave</span>
            </div>
          </div>
        </div>
      </div>

      {/* Monday-first Calendar Card */}
      <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 shadow-sm">
        {/* Calendar Header with Legend */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <h2 className="text-lg font-bold text-[#1F2933]">
            {selectedMonthOption.label}
          </h2>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#5B6470]">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#DDF0DF] border border-[#2E7D32]/40" />
              <span>Present</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#FFF1C2] border border-[#B7791F]/40" />
              <span>Half-day</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#FBE0DD] border border-[#C62828]/40" />
              <span>Absent</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#FDE8D7] border border-[#B4531C]/40" />
              <span>Leave</span>
            </div>
          </div>
        </div>

        {/* Days of week header (Mon first) */}
        <div className="grid grid-cols-7 gap-2 sm:gap-3 text-xs font-medium text-[#5B6470] text-left mb-2 px-1">
          <div>Mon</div>
          <div>Tue</div>
          <div>Wed</div>
          <div>Thu</div>
          <div>Fri</div>
          <div>Sat</div>
          <div>Sun</div>
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-2 sm:gap-3">
          {/* Empty spacer slots before 1st of month */}
          {Array.from({ length: firstDayMon }).map((_, idx) => (
            <div key={`spacer-${idx}`} className="h-20 sm:h-24" />
          ))}

          {/* Actual Month Days */}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const dateStr = `${selYear}-${String(selMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const dayOfWeek = (firstDayMon + idx) % 7; // 0=Mon, 5=Sat, 6=Sun
            const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;
            const rec = attendanceMap[dateStr];
            const isFuture = dateStr > todayDateStr;
            const isPastWorkingWithoutRecord = !isFuture && !isWeekend && !rec;
            const isPending = pendingDates.has(dateStr);
            const canCorrect = isCorrectable(dateStr, rec, pendingDates);
            const hasMarker = showsMarker(dateStr, rec, pendingDates);

            // Status styling
            let tileClass = 'bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933]';
            let label = '';
            let iconSvg = null;

            if (isWeekend) {
              tileClass = 'bg-[#FBF5E6] border border-dashed border-[#E8DCC4] text-[#5B6470]';
              label = 'Weekend';
            } else if (rec) {
              if (rec.status === 'present') {
                tileClass = 'bg-[#DDF0DF] text-[#1B5E20] border border-[#2E7D32]/30';
                label = 'Present';
                iconSvg = (
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                );
              } else if (rec.status === 'half-day') {
                tileClass = 'bg-[#FFF1C2] text-[#744210] border border-[#B7791F]/30';
                label = 'Half-day';
                iconSvg = (
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="2" x2="12" y2="22" />
                  </svg>
                );
              } else if (rec.status === 'absent') {
                tileClass = 'bg-[#FBE0DD] text-[#B71C1C] border border-[#C62828]/30';
                label = 'Absent';
                iconSvg = (
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                );
              } else if (rec.status === 'leave') {
                tileClass = 'bg-[#FDE8D7] text-[#7C2D12] border border-[#B4531C]/40';
                label = 'Leave';
                iconSvg = (
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                );
              } else if (rec.status === 'logged_in') {
                tileClass = 'bg-[#FDE8D7] text-[#7C2D12] border border-[#B4531C]/40';
                label = 'Logged in';
              }
            } else if (isPastWorkingWithoutRecord) {
              tileClass = 'bg-[#FFFDF8] border border-[#E8DCC4] text-[#8C95A0]';
              label = 'Not marked';
            }

            const handleTileClick = () => {
              if (hasMarker) {
                handleOpenModal(dateStr);
              }
            };

            const handleTileKeyDown = (e) => {
              if (hasMarker) {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleOpenModal(dateStr);
                }
              }
            };

            let tileAriaLabel = `${dateStr}: ${label}`;
            if (!label) {
              tileAriaLabel = `${dateStr}: No record`;
            }
            if (hasMarker) {
              tileAriaLabel = `${tileAriaLabel} - Click to request correction`;
            } else if (isPending) {
              tileAriaLabel = `${tileAriaLabel} - Correction pending`;
            }

            let cursorClass = 'cursor-default';
            if (hasMarker) {
              cursorClass = 'cursor-pointer';
            }

            let tooltipStatus = 'None';
            if (rec) {
              if (rec.status) {
                tooltipStatus = rec.status;
              }
            } else if (label) {
              tooltipStatus = label;
            }

            return (
              <div key={dateStr} className="relative group">
                {/* Real Button Tile */}
                <button
                  type="button"
                  onClick={handleTileClick}
                  onKeyDown={handleTileKeyDown}
                  aria-label={tileAriaLabel}
                  className={`w-full h-20 sm:h-24 p-2.5 rounded-xl flex flex-col justify-between text-left transition-all duration-150 transform hover:-translate-y-1 focus:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-[#B4531C] relative ${tileClass} ${cursorClass}`}
                >
                  {/* Terracotta Corner Marker for eligible tiles */}
                  {hasMarker && (
                    <span
                      className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#B4531C]"
                      aria-hidden="true"
                    />
                  )}

                  <div className="flex items-center justify-between w-full">
                    <span className="text-sm font-bold">{dayNum}</span>
                    <div className="flex items-center gap-1">
                      {isPending && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#FFF1C2] text-[#744210] border border-[#B7791F]/30 leading-none">
                          Pending
                        </span>
                      )}
                      {iconSvg && <span>{iconSvg}</span>}
                    </div>
                  </div>
                  <span className="text-[11px] font-medium truncate w-full">{label}</span>
                </button>

                {/* Dark Hover & Keyboard Focus Tooltip */}
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:flex group-focus-within:flex flex-col z-30 pointer-events-none transition-all duration-150">
                  <div className="bg-[#2F3A45] text-[#FFFDF8] text-xs rounded-xl p-3 shadow-lg whitespace-nowrap space-y-1 border border-[#E8DCC4]/20">
                    <p className="font-bold border-b border-[#E8DCC4]/20 pb-1">
                      {formatDate(dateStr, 'full')}
                    </p>
                    <p>
                      Status: <span className="font-semibold capitalize">{tooltipStatus}</span>
                    </p>
                    {rec && rec.logged_in_at && (
                      <p>Logged in: {formatTime(rec.logged_in_at)}</p>
                    )}
                    {rec && rec.marked_by_name && (
                      <p>Marked by: {rec.marked_by_name}</p>
                    )}
                    {rec && rec.status === 'absent' && (
                      <p className="text-[#FF8A8A] font-semibold text-[11px]">
                        No leave applied. Loss of pay applies
                      </p>
                    )}
                    {hasMarker && (
                      <p className="text-[#F0C7A5] font-semibold text-[11px] pt-1 border-t border-[#E8DCC4]/20">
                        Click to request correction
                      </p>
                    )}
                  </div>
                  {/* Tooltip beak */}
                  <div className="w-2 h-2 bg-[#2F3A45] rotate-45 mx-auto -mt-1" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Note for earlier months */}
        {isEarlierMonth && (
          <p className="text-xs text-[#5B6470] mt-4 font-normal">
            For earlier months, contact HR directly.
          </p>
        )}
      </div>

      {/* Row 3: My Correction Requests Table Card */}
      <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-[#1F2933]">
            My correction requests
          </h2>
          {correctionsError && (
            <button
              type="button"
              onClick={fetchCorrectionRequests}
              className="text-xs text-[#B4531C] font-semibold hover:underline"
            >
              Retry
            </button>
          )}
        </div>

        {correctionsLoading && (
          <div className="space-y-3 py-4">
            <div className="h-10 bg-[#E8DCC4]/30 rounded-xl animate-pulse" />
            <div className="h-10 bg-[#E8DCC4]/30 rounded-xl animate-pulse" />
            <div className="h-10 bg-[#E8DCC4]/30 rounded-xl animate-pulse" />
          </div>
        )}

        {!correctionsLoading && correctionsError && (
          <div className="p-4 bg-[#FBE0DD] border border-[#C62828]/30 rounded-xl text-xs font-semibold text-[#B71C1C]">
            {correctionsError}
          </div>
        )}

        {!correctionsLoading && !correctionsError && correctionRequests.length === 0 && (
          <div className="py-10 text-center text-sm text-[#5B6470]">
            No correction requests yet
          </div>
        )}

        {!correctionsLoading && !correctionsError && correctionRequests.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#1F2933]">
              <thead>
                <tr className="border-b border-[#E8DCC4] text-[#5B6470] uppercase font-semibold text-[11px] tracking-wider">
                  <th className="py-3 px-4 whitespace-nowrap">Date</th>
                  <th className="py-3 px-4 whitespace-nowrap">Requested</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4">HR Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCC4]/60">
                {correctionRequests.map((req) => {
                  let statusBadgeClass = 'bg-[#FFF1C2] text-[#744210] border border-[#B7791F]/30';
                  let statusLabel = 'Pending';
                  if (req.status === 'approved') {
                    statusBadgeClass = 'bg-[#DDF0DF] text-[#1B5E20] border border-[#2E7D32]/30';
                    statusLabel = 'Approved';
                  } else if (req.status === 'rejected') {
                    statusBadgeClass = 'bg-[#FBE0DD] text-[#B71C1C] border border-[#C62828]/30';
                    statusLabel = 'Rejected';
                  }

                  let requestedBadgeClass = 'bg-[#DDF0DF] text-[#1B5E20] border border-[#2E7D32]/30';
                  if (req.requested_status === 'half-day') {
                    requestedBadgeClass = 'bg-[#FFF1C2] text-[#744210] border border-[#B7791F]/30';
                  }

                  let hrNoteText = '—';
                  if (req.status === 'approved' || req.status === 'rejected') {
                    let notePart = 'No note provided';
                    if (req.decision_note) {
                      notePart = req.decision_note;
                    }
                    let reviewerPart = 'HR';
                    if (req.decided_by_name) {
                      reviewerPart = req.decided_by_name;
                    }
                    hrNoteText = `${notePart} (${reviewerPart})`;
                  }

                  return (
                    <tr
                      key={req.request_id || req.created_at || req.date}
                      className="hover:bg-[#FBF5E6]/60 transition-colors animate-fade-in-up"
                    >
                      <td className="py-3.5 px-4 font-semibold whitespace-nowrap">
                        {formatDate(req.date, 'full')}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${requestedBadgeClass}`}>
                          {req.requested_status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs truncate" title={req.reason}>
                        <span className="truncate block" tabIndex={0} aria-label={`Reason: ${req.reason}`}>
                          {req.reason}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider ${statusBadgeClass}`}>
                          {statusLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-[#5B6470] max-w-sm truncate" title={hrNoteText}>
                        <span className="truncate block">
                          {hrNoteText}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Attendance Correction Modal */}
      <CorrectionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleModalSuccess}
        eligibleDates={eligibleDates}
        initialDate={modalPrefillDate}
        monthAttendanceMap={attendanceMap}
      />
    </div>
  );
}
