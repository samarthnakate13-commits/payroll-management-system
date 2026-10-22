import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../api';
import { useAuth } from '../../AuthContext';
import { formatDate } from '../../utils/formatters';

function getInitials(name) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export default function LeaveApprovals() {
  const { user } = useAuth();
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Status Filter: all / pending / approved / rejected
  const [statusFilter, setStatusFilter] = useState('all');

  // Inline confirmation state: { leave_id, action: 'approved' | 'rejected' }
  const [confirmState, setConfirmState] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState(null); // { leave_id, message }

  const fetchLeaves = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiFetch('/leave');
      setLeaves(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to load leaves:', err);
      setError(err.message || 'Could not load leave requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, []);

  const handleDecision = async (leaveId, decisionStatus) => {
    try {
      setActionLoading(true);
      setActionError(null);
      await apiFetch(`/leaves/${leaveId}`, {
        method: 'PATCH',
        body: { status: decisionStatus },
      });

      // Update state in place
      setLeaves((prev) =>
        prev.map((l) =>
          l.leave_id === leaveId ? { ...l, status: decisionStatus } : l
        )
      );
      setConfirmState(null);
    } catch (err) {
      console.error('Failed to update leave:', err);
      setActionError({
        leave_id: leaveId,
        message: err.message || `Failed to ${decisionStatus} leave`,
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Filter leaves
  const filteredLeaves = leaves.filter((l) => {
    if (statusFilter === 'all') return true;
    return l.status === statusFilter;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#1F2933] tracking-tight">
            Leave Approvals
          </h1>
          <p className="text-sm text-[#5B6470] mt-1 font-normal">
            Review and manage team leave requests
          </p>
        </div>

        {/* Status Select Filter */}
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setConfirmState(null);
            setActionError(null);
          }}
          className="app-select self-start sm:self-auto"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {/* 2. Content */}
      {loading ? (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-8 space-y-4 shadow-xs">
          <div className="h-10 bg-[#FBF5E6] rounded-xl animate-skeleton" />
          <div className="h-10 bg-[#FBF5E6] rounded-xl animate-skeleton" />
          <div className="h-10 bg-[#FBF5E6] rounded-xl animate-skeleton" />
        </div>
      ) : error ? (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-8 text-center text-[#C62828] shadow-xs">
          <p className="font-semibold">{error}</p>
          <button
            onClick={fetchLeaves}
            className="mt-3 px-4 py-2 bg-[#B4531C] text-white text-xs font-semibold rounded-xl"
          >
            Retry
          </button>
        </div>
      ) : filteredLeaves.length === 0 ? (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-12 text-center text-[#5B6470] shadow-xs">
          No leave requests found for status "{statusFilter}".
        </div>
      ) : (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FBF5E6] border-b border-[#E8DCC4] text-[11px] font-semibold text-[#5B6470] uppercase tracking-wider">
                  <th className="py-3.5 px-4">Employee</th>
                  <th className="py-3.5 px-3">Start</th>
                  <th className="py-3.5 px-3">End</th>
                  <th className="py-3.5 px-3">Reason</th>
                  <th className="py-3.5 px-4 text-right">Status / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCC4]/60 text-sm">
                {filteredLeaves.map((leave) => {
                  const isLeaderSelf = leave.employee_id === user?.employee_id;
                  const isPending = leave.status === 'pending';
                  const isConfirming = confirmState?.leave_id === leave.leave_id;
                  const hasRowError = actionError?.leave_id === leave.leave_id;
                  const dayTypeLabel = leave.day_type === 'half' ? 'Half day' : 'Full day';

                  return (
                    <tr
                      key={leave.leave_id}
                      className="hover:bg-[#FBF5E6]/40 transition-colors"
                    >
                      {/* Employee */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-[#FBEADB] text-[#B4531C] font-semibold text-xs flex items-center justify-center flex-shrink-0">
                            {getInitials(leave.employee_name)}
                          </div>
                          <div>
                            <span className="font-bold text-[#1F2933]">
                              {leave.employee_name}
                            </span>
                            {isLeaderSelf && (
                              <span className="ml-2 text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-[#FBF5E6] border border-[#E8DCC4] text-[#5B6470]">
                                You
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Start Date */}
                      <td className="py-3.5 px-3 text-[#1F2933] font-medium">
                        {formatDate(leave.start_date)}
                      </td>

                      {/* End Date */}
                      <td className="py-3.5 px-3 text-[#1F2933] font-medium">
                        {formatDate(leave.end_date)}
                      </td>

                      {/* Reason */}
                      <td className="py-3.5 px-3 text-[#5B6470]">
                        <span className="capitalize font-semibold text-[#1F2933]">
                          {leave.leave_type}
                        </span>{' '}
                        · <span className="font-medium text-[#1F2933]">{dayTypeLabel}</span>
                        {leave.reason ? ` — ${leave.reason}` : ''}
                      </td>

                      {/* Status / Action Column */}
                      <td className="py-3.5 px-4 text-right">
                        {isPending ? (
                          isLeaderSelf ? (
                            <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-[#F1F3F5] text-[#5B6470] border border-[#D0D7DE]">
                              Admin decides
                            </span>
                          ) : isConfirming ? (
                            <div className="inline-flex flex-col items-end gap-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-[#1F2933]">
                                  Confirm {confirmState.action}?
                                </span>
                                <button
                                  disabled={actionLoading}
                                  onClick={() => handleDecision(leave.leave_id, confirmState.action)}
                                  className="px-2.5 py-1 bg-[#B4531C] text-white text-xs font-semibold rounded hover:bg-[#974214] transition-colors"
                                >
                                  Yes
                                </button>
                                <button
                                  disabled={actionLoading}
                                  onClick={() => {
                                    setConfirmState(null);
                                    setActionError(null);
                                  }}
                                  className="px-2.5 py-1 border border-[#E8DCC4] text-[#5B6470] text-xs font-medium rounded hover:bg-black/5 transition-colors"
                                >
                                  Cancel
                                </button>
                              </div>
                              {hasRowError && (
                                <span className="text-[11px] text-[#C62828] font-medium">
                                  {actionError.message}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <button
                                onClick={() => {
                                  setConfirmState({
                                    leave_id: leave.leave_id,
                                    action: 'approved',
                                  });
                                  setActionError(null);
                                }}
                                className="px-3 py-1 bg-[#B4531C] hover:bg-[#974214] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => {
                                  setConfirmState({
                                    leave_id: leave.leave_id,
                                    action: 'rejected',
                                  });
                                  setActionError(null);
                                }}
                                className="px-3 py-1 border border-[#B4531C] text-[#B4531C] hover:bg-[#FFF9F5] text-xs font-semibold rounded-lg transition-colors"
                              >
                                Reject
                              </button>
                            </div>
                          )
                        ) : leave.status === 'approved' ? (
                          <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-[#DDF0DF] border border-[#2E7D32] text-[#2E7D32]">
                            Approved
                          </span>
                        ) : (
                          <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-[#FBE0DD] border border-[#C62828] text-[#C62828]">
                            Rejected
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
