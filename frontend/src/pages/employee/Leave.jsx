import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiFetch } from '../../api';
import { formatDateRange } from '../../utils/formatters';
import CustomSelect from '../../components/CustomSelect';

export default function Leave() {
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [balance, setBalance] = useState({
    year: 2026,
    total: 12,
    used: 0,
    pending: 0,
    remaining: 12
  });

  const [leaves, setLeaves] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');

  // Slide form state
  const [formOpen, setFormOpen] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    leave_type: 'casual',
    day_type: 'full',
    start_date: '',
    end_date: '',
    reason: ''
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);

      // GET /api/leave/balance
      const balRes = await apiFetch('/leave/balance');
      const balData = balRes.data || balRes;
      setBalance({
        year: balData.year || 2026,
        total: Number(balData.total) || 12,
        used: Number(balData.used) || 0,
        pending: Number(balData.pending) || 0,
        remaining: Number(balData.remaining) || 0
      });

      // GET /api/leaves
      const leavesRes = await apiFetch('/leaves?scope=mine');
      setLeaves(Array.isArray(leavesRes.data) ? leavesRes.data : []);
    } catch (err) {
      console.error('Failed to load leave data:', err);
      setError(err.message || 'Could not load leave records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    if (searchParams.get('apply') === 'true') {
      setFormOpen(true);
    }
  }, [searchParams]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const next = { ...prev, [name]: value };
      if (name === 'day_type') {
        if (value === 'half') {
          if (next.start_date) {
            next.end_date = next.start_date;
          }
        }
      }
      if (name === 'start_date') {
        if (next.day_type === 'half') {
          next.end_date = value;
        }
      }
      return next;
    });
    setFormError('');
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const { leave_type, start_date, end_date, reason } = formData;
    let currentDayType = 'full';
    if (formData.day_type) {
      currentDayType = formData.day_type;
    }

    let finalEndDate = end_date;
    if (currentDayType === 'half') {
      finalEndDate = start_date;
    }

    if (!start_date || !finalEndDate) {
      setFormError('Start date and End date are required');
      return;
    }

    if (finalEndDate < start_date) {
      setFormError('End date cannot be earlier than start date');
      return;
    }

    const sYear = start_date.split('-')[0];
    const eYear = finalEndDate.split('-')[0];
    if (sYear !== eYear) {
      setFormError('Start date and end date must be in the same year');
      return;
    }

    // Working days calculation excluding Saturday and Sunday
    let diffDays = 0;
    if (currentDayType === 'half') {
      const parts = start_date.split('-');
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      const dow = d.getDay();
      if (dow !== 0 && dow !== 6) {
        diffDays = 0.5;
      }
    } else {
      const sParts = start_date.split('-');
      const eParts = finalEndDate.split('-');
      let cur = new Date(parseInt(sParts[0], 10), parseInt(sParts[1], 10) - 1, parseInt(sParts[2], 10));
      const end = new Date(parseInt(eParts[0], 10), parseInt(eParts[1], 10) - 1, parseInt(eParts[2], 10));
      while (cur <= end) {
        const dow = cur.getDay();
        if (dow !== 0 && dow !== 6) {
          diffDays += 1;
        }
        cur.setDate(cur.getDate() + 1);
      }
    }

    if (diffDays === 0) {
      setFormError('Selected date range contains only weekends');
      return;
    }

    if (diffDays > balance.remaining) {
      setFormError(`Not enough leave days remaining (Requested ${diffDays}, available ${balance.remaining})`);
      return;
    }

    if (!reason || reason.trim().length === 0) {
      setFormError('Reason is required');
      return;
    }

    try {
      setFormSubmitting(true);
      await apiFetch('/leave', {
        method: 'POST',
        body: {
          leave_type,
          day_type: currentDayType,
          start_date,
          end_date: finalEndDate,
          reason: reason.trim()
        }
      });

      // Reset form and close
      setFormData({
        leave_type: 'casual',
        day_type: 'full',
        start_date: '',
        end_date: '',
        reason: ''
      });
      setFormOpen(false);

      // Refresh list and balance
      await fetchData();
    } catch (err) {
      console.error('Error submitting leave request:', err);
      setFormError(err.message || 'Failed to submit leave request');
    } finally {
      setFormSubmitting(false);
    }
  };

  const filteredLeaves = leaves.filter((l) => {
    if (statusFilter === 'all') return true;
    return l.status?.toLowerCase() === statusFilter.toLowerCase();
  });

  const pendingCount = leaves.filter((l) => l.status === 'pending').length;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-48 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="h-32 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
          <div className="h-32 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
          <div className="h-32 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
        </div>
        <div className="h-64 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-sm">
        <p className="text-base text-[#B71C1C] font-medium mb-4">{error}</p>
        <button
          onClick={fetchData}
          className="px-5 py-2.5 bg-[#B4531C] hover:bg-[#9A4213] text-white font-medium rounded-xl transition-colors duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  // Remaining progress percentage
  const progressPercent = balance.total > 0
    ? Math.min(Math.round((balance.remaining / balance.total) * 100), 100)
    : 0;

  return (
    <div className="space-y-7 pb-12">
      {/* Header and Apply Leave button */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-[#1F2933] tracking-tight">
            Leave
          </h1>
          <p className="text-sm text-[#5B6470] mt-1 font-normal">
            Your leave balance and requests
          </p>
        </div>

        <button
          onClick={() => setFormOpen((prev) => !prev)}
          className="px-4 py-2.5 bg-[#B4531C] hover:bg-[#9A4213] text-white text-sm font-medium rounded-xl transition-all duration-150 shadow-xs"
        >
          {formOpen ? 'Close Form' : 'Apply Leave'}
        </button>
      </div>

      {/* Three Balance Tiles */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Total leave days */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 shadow-sm">
          <span className="text-xs font-medium text-[#5B6470]">
            Total leave days
          </span>
          <div className="text-[34px] font-bold text-[#1F2933] tracking-tight mt-2 flex items-baseline gap-1.5">
            <span>{balance.total}</span>
            <span className="text-sm font-medium text-[#5B6470]">days</span>
          </div>
          <p className="text-xs text-[#5B6470] mt-2 font-normal">
            Allotted for {balance.year}
          </p>
        </div>

        {/* Used days */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 shadow-sm">
          <span className="text-xs font-medium text-[#5B6470]">
            Used
          </span>
          <div className="text-[34px] font-bold text-[#1F2933] tracking-tight mt-2 flex items-baseline gap-1.5">
            <span>{balance.used}</span>
            <span className="text-sm font-medium text-[#5B6470]">days</span>
          </div>
          <p className="text-xs text-[#5B6470] mt-2 font-normal">
            Approved leave taken
          </p>
        </div>

        {/* Remaining days with progress bar */}
        <div className="bg-[#FDE8D7] border border-[#B4531C]/30 rounded-2xl p-6 shadow-sm">
          <span className="text-xs font-medium text-[#7C2D12]">
            Remaining
          </span>
          <div className="text-[34px] font-bold text-[#7C2D12] tracking-tight mt-2 flex items-baseline gap-1.5">
            <span>{balance.remaining}</span>
            <span className="text-sm font-medium text-[#7C2D12]">days</span>
          </div>
          <div className="mt-2.5">
            {/* Progress bar */}
            <div className="h-1.5 w-full bg-[#E8DCC4] rounded-full overflow-hidden">
              <div
                style={{ width: `${progressPercent}%` }}
                className="h-full bg-[#B4531C] rounded-full transition-all duration-300"
              />
            </div>
          </div>
          <p className="text-xs text-[#7C2D12] mt-2 font-normal">
            {balance.pending > 0
              ? `${balance.pending} more day${balance.pending > 1 ? 's' : ''} pending approval`
              : '0 days pending approval'}
          </p>
        </div>
      </div>

      {/* Main Content Layout: Table on left, Sliding Form on right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Leave Requests Table Card */}
        <div className={`${formOpen ? 'lg:col-span-7' : 'lg:col-span-12'} bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 transition-all duration-300 shadow-sm`}>
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <label htmlFor="status-filter" className="text-xs font-semibold text-[#5B6470] tracking-wide uppercase">
                Status
              </label>
              <CustomSelect
                id="status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter leaves by status"
              >
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </CustomSelect>
            </div>

            <span className="text-xs font-medium text-[#5B6470]">
              {pendingCount} pending
            </span>
          </div>

          {filteredLeaves.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#5B6470]">
              No leave requests found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E8DCC4] text-xs text-[#5B6470]">
                    <th className="py-3 pr-4 font-medium">Type</th>
                    <th className="py-3 pr-4 font-medium">Dates</th>
                    <th className="py-3 pr-4 font-medium">Reason</th>
                    <th className="py-3 pr-4 font-medium">Status</th>
                    <th className="py-3 font-medium text-right">Decided by</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DCC4]/60">
                  {filteredLeaves.map((l) => (
                    <tr key={l.leave_id} className="hover:bg-[#FBF5E6] transition-colors duration-150">
                      <td className="py-3.5 pr-4 text-[#1F2933] font-medium capitalize">
                        {l.leave_type}
                      </td>
                      <td className="py-3.5 pr-4 text-[#5B6470] whitespace-nowrap">
                        {formatDateRange(l.start_date, l.end_date)}
                      </td>
                      <td className="py-3.5 pr-4 text-[#5B6470] max-w-xs truncate">
                        {l.reason || '—'}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                            l.status === 'pending'
                              ? 'bg-[#FDE8D7] text-[#7C2D12] border border-[#B4531C]/40'
                              : l.status === 'approved'
                              ? 'bg-[#DDF0DF] text-[#1B5E20] border border-[#2E7D32]/30'
                              : 'bg-[#FBE0DD] text-[#B71C1C] border border-[#C62828]/30'
                          }`}
                        >
                          {l.status}
                        </span>
                      </td>
                      <td className="py-3.5 text-right text-[#5B6470] text-xs">
                        {l.approved_by_email
                          ? l.approved_by_email.split('@')[0]
                          : l.approved_by
                          ? 'Leader'
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Sliding Apply For Leave Form Panel */}
        {formOpen && (
          <div className="lg:col-span-5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 animate-fade-in-up shadow-sm">
            <h2 className="text-xl font-bold text-[#1F2933]">
              Apply for leave
            </h2>
            <p className="text-xs text-[#5B6470] mt-1 font-normal mb-5">
              {balance.remaining} leave days available
            </p>

            {formError && (
              <div className="mb-4 p-3 bg-[#FBE0DD] border border-[#C62828]/30 rounded-xl text-xs text-[#B71C1C] font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              {/* Leave Type */}
              <div>
                <label htmlFor="leave_type" className="block text-xs font-medium text-[#5B6470] mb-1.5">
                  Leave type
                </label>
                <CustomSelect
                  id="leave_type"
                  name="leave_type"
                  value={formData.leave_type}
                  onChange={handleInputChange}
                  variant="form"
                  aria-label="Select leave type"
                >
                  <option value="casual">Casual</option>
                  <option value="sick">Sick</option>
                </CustomSelect>
              </div>

              {/* Day Type Duration */}
              <div>
                <label className="block text-xs font-medium text-[#5B6470] mb-1.5">
                  Leave duration
                </label>
                <div className="flex gap-5 pt-0.5">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-[#1F2933]">
                    <input
                      type="radio"
                      name="day_type"
                      value="full"
                      checked={formData.day_type !== 'half'}
                      onChange={handleInputChange}
                      className="text-[#B4531C] focus:ring-[#B4531C]"
                    />
                    Full day
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-[#1F2933]">
                    <input
                      type="radio"
                      name="day_type"
                      value="half"
                      checked={formData.day_type === 'half'}
                      onChange={handleInputChange}
                      className="text-[#B4531C] focus:ring-[#B4531C]"
                    />
                    Half day (0.5 day)
                  </label>
                </div>
              </div>

              {/* Weekends not counted notice */}
              <div className="p-2.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-xs text-[#5B6470]">
                <span className="font-semibold text-[#B4531C]">Note: </span>
                Weekends (Saturday &amp; Sunday) are not counted against leave balance.
              </div>

              {/* Start Date */}
              <div>
                <label htmlFor="start_date" className="block text-xs font-medium text-[#5B6470] mb-1.5">
                  Start date
                </label>
                <input
                  id="start_date"
                  type="date"
                  name="start_date"
                  value={formData.start_date}
                  onChange={handleInputChange}
                  className="w-full bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-1 focus:ring-[#B4531C] focus:border-[#B4531C]"
                />
              </div>

              {/* End Date */}
              <div>
                <label htmlFor="end_date" className="block text-xs font-medium text-[#5B6470] mb-1.5">
                  End date
                </label>
                <input
                  id="end_date"
                  type="date"
                  name="end_date"
                  value={formData.end_date}
                  onChange={handleInputChange}
                  disabled={formData.day_type === 'half'}
                  className="w-full bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-1 focus:ring-[#B4531C] focus:border-[#B4531C] disabled:bg-[#E8DCC4]/30 disabled:text-[#5B6470]"
                />
              </div>

              {/* Reason */}
              <div>
                <label htmlFor="reason" className="block text-xs font-medium text-[#5B6470] mb-1.5">
                  Reason
                </label>
                <textarea
                  id="reason"
                  name="reason"
                  rows={3}
                  value={formData.reason}
                  onChange={handleInputChange}
                  placeholder="Enter reason for leave"
                  className="w-full bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-1 focus:ring-[#B4531C] focus:border-[#B4531C] resize-none"
                />
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-5 py-2.5 bg-[#FFFDF8] hover:bg-[#FBF5E6] text-[#1F2933] text-xs font-medium border border-[#E8DCC4] rounded-xl transition-all duration-150"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-6 py-2.5 bg-[#B4531C] hover:bg-[#9A4213] text-white text-xs font-medium rounded-xl transition-all duration-150 disabled:opacity-50"
                >
                  {formSubmitting ? 'Submitting...' : 'Submit'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
