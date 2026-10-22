import React, { useState, useEffect, useMemo } from 'react';
import { apiFetch } from '../../api';
import { formatDate } from '../../utils/formatters';
import StatusChip from '../../components/StatusChip';

export default function HRCorrections() {
  const [activeTab, setActiveTab] = useState('requests'); // 'requests' | 'history'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [pendingRequests, setPendingRequests] = useState([]);
  const [historyRequests, setHistoryRequests] = useState([]);

  // Review Drawer
  const [reviewRequest, setReviewRequest] = useState(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  const fetchCorrections = async () => {
    try {
      setLoading(true);
      setError(null);
      const [pendingRes, allRes] = await Promise.all([
        apiFetch('/attendance/corrections?status=pending'),
        apiFetch('/attendance/corrections'),
      ]);

      setPendingRequests(Array.isArray(pendingRes?.data) ? pendingRes.data : []);
      const allList = Array.isArray(allRes?.data) ? allRes.data : [];
      setHistoryRequests(allList.filter((item) => item.status !== 'pending'));
    } catch (err) {
      console.error('Failed to load attendance corrections:', err);
      setError(err.message || 'Could not load corrections data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCorrections();
  }, []);

  // Format IST time
  const formatIST = (isoString) => {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return '—';
    }
  };

  // Open Review Drawer
  const handleOpenReview = (item) => {
    setReviewRequest(item);
    setDecisionNote('');
    setActionError(null);
    setActionSuccess(null);
  };

  // Handle Decision (Approve / Reject)
  const handleDecision = async (status) => {
    if (!reviewRequest) return;
    setActionError(null);
    setActionSuccess(null);

    const note = decisionNote.trim();
    if (!note) {
      setActionError('Decision note is required (1 to 255 characters).');
      return;
    }
    if (note.length > 255) {
      setActionError('Decision note cannot exceed 255 characters.');
      return;
    }

    try {
      setActionLoading(true);
      await apiFetch(`/attendance/corrections/${reviewRequest.request_id}`, {
        method: 'PATCH',
        body: {
          status,
          note,
          decision_note: note,
        },
      });

      setActionSuccess(`Request ${status === 'approved' ? 'approved' : 'rejected'} successfully!`);
      // Update sidebar badge
      window.dispatchEvent(new CustomEvent('hr-badge-refresh'));
      // Refetch data
      fetchCorrections();
      setTimeout(() => {
        setReviewRequest(null);
      }, 1200);
    } catch (err) {
      console.error('Review decision error:', err);
      // Surface 409 already decided or 403 forbidden directly inline
      setActionError(err.message || 'Failed to submit decision.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2933]">Attendance Corrections</h1>
          <p className="text-xs text-[#5B6470] mt-0.5">
            Review and resolve employee attendance adjustment requests
          </p>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-[#F7F0DF] border border-[#E8DCC4] rounded-xl self-start">
          <button
            onClick={() => setActiveTab('requests')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'requests'
                ? 'bg-[#B4531C] text-white shadow-xs'
                : 'text-[#5B6470] hover:text-[#1F2933]'
            }`}
          >
            <span>Requests</span>
            {pendingRequests.length > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                activeTab === 'requests' ? 'bg-white text-[#B4531C]' : 'bg-[#B4531C] text-white'
              }`}>
                {pendingRequests.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'bg-[#B4531C] text-white shadow-xs'
                : 'text-[#5B6470] hover:text-[#1F2933]'
            }`}
          >
            History
          </button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="p-6 rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] space-y-3">
          <div className="h-6 w-48 bg-[#E8DCC4]/40 rounded-lg animate-pulse" />
          <div className="h-10 bg-[#E8DCC4]/20 rounded-xl animate-pulse" />
          <div className="h-10 bg-[#E8DCC4]/20 rounded-xl animate-pulse" />
          <div className="h-10 bg-[#E8DCC4]/20 rounded-xl animate-pulse" />
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="p-6 rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] text-center space-y-3">
          <p className="text-sm font-semibold text-[#C62828]">{error}</p>
          <button
            onClick={fetchCorrections}
            className="px-4 py-2 rounded-xl bg-[#B4531C] text-white text-xs font-semibold hover:bg-[#974214] transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* TAB 1: PENDING REQUESTS */}
      {!loading && !error && activeTab === 'requests' && (
        <div className="rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#1F2933]">
              <thead>
                <tr className="border-b border-[#E8DCC4] bg-[#F7F0DF]/60 text-[11px] font-semibold text-[#5B6470] uppercase tracking-wider">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Team</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Marked Status</th>
                  <th className="py-3 px-4">Requested Status</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Submitted At</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCC4]/60">
                {pendingRequests.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-xs text-[#5B6470]">
                      No pending correction requests
                    </td>
                  </tr>
                ) : (
                  pendingRequests.map((req) => {
                    const isEmployee = req.role === 'employee';
                    return (
                      <tr key={req.request_id} className="hover:bg-[#FFFDF8] transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-[#1F2933]">
                          {req.employee_name}
                        </td>
                        <td className="py-3.5 px-4 text-[#5B6470]">
                          {req.team_name || '—'}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-[#1F2933]">
                          {formatDate(req.date)}
                        </td>
                        <td className="py-3.5 px-4">
                          {req.status_at_request ? (
                            <StatusChip status={req.status_at_request} />
                          ) : (
                            <span className="text-[#5B6470] italic">Not logged in</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusChip status={req.requested_status} />
                        </td>
                        <td className="py-3.5 px-4 text-[#5B6470] max-w-xs truncate" title={req.reason}>
                          {req.reason}
                        </td>
                        <td className="py-3.5 px-4 text-[#5B6470]">
                          {formatIST(req.created_at)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {isEmployee ? (
                            <button
                              onClick={() => handleOpenReview(req)}
                              className="px-3 py-1.5 rounded-lg bg-[#B4531C] text-white text-xs font-semibold hover:bg-[#974214] transition-colors cursor-pointer shadow-xs"
                            >
                              Review
                            </button>
                          ) : (
                            <button
                              disabled
                              title="HR may only decide employee requests. Leaders/HR requests are decided by Admin."
                              className="px-3 py-1.5 rounded-lg bg-[#E8DCC4]/40 text-[#5B6470] text-xs font-semibold cursor-not-allowed"
                            >
                              Admin decides
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: HISTORY */}
      {!loading && !error && activeTab === 'history' && (
        <div className="rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#1F2933]">
              <thead>
                <tr className="border-b border-[#E8DCC4] bg-[#F7F0DF]/60 text-[11px] font-semibold text-[#5B6470] uppercase tracking-wider">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Team</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Requested Status</th>
                  <th className="py-3 px-4">Decision</th>
                  <th className="py-3 px-4">Decided By</th>
                  <th className="py-3 px-4">Decided At</th>
                  <th className="py-3 px-4">Decision Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCC4]/60">
                {historyRequests.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-xs text-[#5B6470]">
                      No past correction records found
                    </td>
                  </tr>
                ) : (
                  historyRequests.map((item) => (
                    <tr key={item.request_id} className="hover:bg-[#FFFDF8] transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-[#1F2933]">
                        {item.employee_name}
                      </td>
                      <td className="py-3.5 px-4 text-[#5B6470]">
                        {item.team_name || '—'}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#1F2933]">
                        {formatDate(item.date)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusChip status={item.requested_status} />
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusChip status={item.status} />
                      </td>
                      <td className="py-3.5 px-4 text-[#1F2933] font-medium">
                        {item.decided_by_name || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-[#5B6470]">
                        {formatIST(item.decided_at)}
                      </td>
                      <td className="py-3.5 px-4 text-[#5B6470] max-w-sm" title={item.decision_note}>
                        {item.decision_note || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Review Decision Drawer */}
      {reviewRequest && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="fixed inset-0 bg-black/40 transition-opacity"
            onClick={() => setReviewRequest(null)}
          />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-[#FFFBF1] border-l border-[#E8DCC4] shadow-xl flex flex-col justify-between p-6 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-y-auto">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[#E8DCC4]">
                  <div>
                    <h3 className="text-lg font-bold text-[#1F2933]">
                      Review Correction Request
                    </h3>
                    <p className="text-xs text-[#5B6470] mt-0.5">
                      {reviewRequest.employee_name} ({reviewRequest.team_name || 'No team'})
                    </p>
                  </div>
                  <button
                    onClick={() => setReviewRequest(null)}
                    className="p-1.5 rounded-lg text-[#5B6470] hover:bg-[#E8DCC4]/40 transition-colors cursor-pointer"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {actionError && (
                  <div className="mt-4 p-3 rounded-xl bg-[#FBE0DD] border border-[#C62828] text-xs font-semibold text-[#C62828]">
                    {actionError}
                  </div>
                )}

                {actionSuccess && (
                  <div className="mt-4 p-3 rounded-xl bg-[#DDF0DF] border border-[#2E7D32] text-xs font-semibold text-[#2E7D32]">
                    {actionSuccess}
                  </div>
                )}

                {/* Request Details Card */}
                <div className="mt-5 p-4 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#5B6470]">Attendance Date:</span>
                    <span className="font-bold text-[#1F2933]">{formatDate(reviewRequest.date)}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[#5B6470]">Leader Marked:</span>
                    <div>
                      {reviewRequest.status_at_request ? (
                        <StatusChip status={reviewRequest.status_at_request} />
                      ) : (
                        <span className="text-[#5B6470] italic">Not logged in</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[#5B6470]">Requested Status:</span>
                    <div>
                      <StatusChip status={reviewRequest.requested_status} />
                    </div>
                  </div>

                  <div>
                    <span className="block text-[#5B6470] mb-1">Employee Reason:</span>
                    <p className="p-2.5 rounded-lg bg-[#F7F0DF] text-[#1F2933] font-medium leading-relaxed">
                      {reviewRequest.reason}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-[11px] text-[#5B6470]">
                    <span>Submitted:</span>
                    <span>{formatIST(reviewRequest.created_at)}</span>
                  </div>
                </div>

                {/* Decision Note Form */}
                <div className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Decision Note (Required, 1-255 characters) *
                    </label>
                    <textarea
                      rows={3}
                      maxLength={255}
                      required
                      value={decisionNote}
                      onChange={(e) => setDecisionNote(e.target.value)}
                      placeholder="e.g. Verified biometric sensor outage with facility lead. Approved."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-xs text-[#1F2933] placeholder-[#5B6470] focus:outline-none focus:border-[#B4531C]"
                    />
                    <div className="flex justify-end text-[11px] text-[#5B6470] mt-1">
                      {decisionNote.trim().length} / 255
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleDecision('approved')}
                      className="py-2.5 px-4 rounded-xl bg-[#2E7D32] text-white font-semibold text-xs hover:bg-[#236026] transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
                    >
                      {actionLoading ? 'Processing...' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleDecision('rejected')}
                      className="py-2.5 px-4 rounded-xl bg-[#C62828] text-white font-semibold text-xs hover:bg-[#A31D1D] transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
                    >
                      {actionLoading ? 'Processing...' : 'Reject'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
