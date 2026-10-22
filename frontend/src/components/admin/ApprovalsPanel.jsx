import React, { useState, useEffect, useCallback } from 'react';
import SlideOver from './ui/SlideOver';
import Button from './ui/Button';
import Chip from './ui/Chip';
import Skeleton from './ui/Skeleton';
import Toast from './ui/Toast';
import { getApprovals, decideApproval } from '../../pages/admin/adminApi';
import { formatTime } from '../../utils/formatters';

/**
 * ApprovalsPanel slide-over.
 * Exact spec:
 * - 400px wide (full width under 480px)
 * - Lists Leader and HR requests (leave and attendance corrections)
 * - Sorted by longest waiting (descending)
 * - 3+ days highlighted red with an "overdue" label
 * - Yes / No buttons per row
 * - Inline required note for rejection
 * - Deciding a row removes it and updates dashboard counts
 * - Empty state "All caught up"
 * - Esc & overlay click close
 * - Zero ternary operators.
 */
export default function ApprovalsPanel({ isOpen, onClose, onDecided }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [approvals, setApprovals] = useState([]);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectNote, setRejectNote] = useState('');
  const [rejectError, setRejectError] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  const fetchList = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getApprovals();
      if (res && res.data) {
        setApprovals(res.data);
      }
    } catch (err) {
      console.error('Failed to load approvals:', err);
      setError('Could not load approvals');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchList();
      setRejectingId(null);
      setRejectNote('');
      setRejectError(null);
    }
  }, [isOpen, fetchList]);

  const handleDecision = async (id, decision, note) => {
    try {
      setActionLoadingId(id);
      await decideApproval(id, decision, note);

      const nextList = [];
      let i = 0;
      while (i < approvals.length) {
        if (approvals[i].id !== id) {
          nextList.push(approvals[i]);
        }
        i += 1;
      }
      setApprovals(nextList);
      setRejectingId(null);
      setRejectNote('');
      setRejectError(null);

      if (typeof onDecided === 'function') {
        onDecided(id, decision);
      }
      fetchList();
    } catch (err) {
      console.error('Failed to decide approval:', err);
      let errMsg = 'Failed to process approval decision';
      if (err && err.message) {
        errMsg = err.message;
      }
      setToastMessage(errMsg);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleStartReject = (item) => {
    setRejectingId(item.id);
    setRejectNote('');
    setRejectError(null);
  };

  const handleConfirmReject = (item) => {
    if (!rejectNote || rejectNote.trim().length === 0) {
      setRejectError('A note explaining your rejection is required.');
      return;
    }
    if (rejectNote.trim().length > 255) {
      setRejectError('Note must be 255 characters or less.');
      return;
    }
    handleDecision(item.id, 'no', rejectNote.trim());
  };

  const handleAttendanceDecision = async (item, status) => {
    try {
      setActionLoadingId(item.id);
      await decideApproval(item.id, status);

      const nextList = [];
      let i = 0;
      while (i < approvals.length) {
        if (approvals[i].id !== item.id) {
          nextList.push(approvals[i]);
        }
        i += 1;
      }
      setApprovals(nextList);

      if (typeof onDecided === 'function') {
        onDecided(item.id, status);
      }
      fetchList();
    } catch (err) {
      console.error('Failed to decide attendance approval:', err);
      let errMsg = 'Failed to confirm attendance';
      if (err && err.message) {
        errMsg = err.message;
      }
      setToastMessage(errMsg);
    } finally {
      setActionLoadingId(null);
    }
  };

  let contentNode = null;

  if (loading) {
    contentNode = (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
      </div>
    );
  } else if (error) {
    contentNode = (
      <div className="p-6 text-center bg-[#FBE0DD] rounded-2xl border border-[#C62828]/20">
        <p className="text-sm text-[#C62828] font-medium mb-3">{error}</p>
        <Button size="sm" variant="outline" onClick={fetchList}>
          Retry
        </Button>
      </div>
    );
  } else if (approvals.length === 0) {
    contentNode = (
      <div className="p-10 text-center">
        <div className="w-12 h-12 rounded-full bg-[#DDF0DF] text-[#2E7D32] flex items-center justify-center mx-auto mb-3">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h3 className="text-base font-bold text-[#1F2933]">All caught up</h3>
        <p className="text-xs text-[#5B6470] mt-1">
          No pending approvals from Leaders or HR right now.
        </p>
      </div>
    );
  } else {
    contentNode = (
      <div className="space-y-3">
        {approvals.map((item) => {
          let isOverdue = false;
          if (item.daysWaiting !== '-' && typeof item.daysWaiting === 'number') {
            if (item.daysWaiting >= 3) {
              isOverdue = true;
            }
          }

          let cardBorder = 'border-[#E8DCC4]';
          let bgClass = 'bg-[#FFFDF8]';
          if (isOverdue) {
            cardBorder = 'border-[#C62828]/40';
            bgClass = 'bg-[#FFF8F8]';
          }

          let badgeNode = null;
          if (isOverdue) {
            badgeNode = (
              <Chip variant="red" className="text-[10px] h-5 px-2">
                Overdue ({item.daysWaiting}d)
              </Chip>
            );
          } else {
            let waitLabel = item.daysWaiting + 'd waiting';
            if (item.daysWaiting === '-') {
              waitLabel = 'Pending';
            }
            badgeNode = (
              <span className="text-xs text-[#5B6470]">
                {waitLabel}
              </span>
            );
          }

          let roleBadge = null;
          if (item.requesterRole === 'leader') {
            roleBadge = <Chip variant="peach" className="h-5 text-[10px] uppercase">Leader</Chip>;
          } else {
            roleBadge = <Chip variant="amber" className="h-5 text-[10px] uppercase">HR</Chip>;
          }

          let anyProcessing = false;
          if (actionLoadingId !== null) {
            anyProcessing = true;
          }

          let inlineRejectNode = null;
          if (rejectingId === item.id) {
            inlineRejectNode = (
              <div className="mt-3 p-3 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl space-y-2">
                <label className="block text-xs font-semibold text-[#1F2933]">
                  Rejection Note (required)
                </label>
                <input
                  type="text"
                  value={rejectNote}
                  onChange={(e) => {
                    setRejectNote(e.target.value);
                    setRejectError(null);
                  }}
                  placeholder="Explain reason for rejection..."
                  className="w-full p-2 text-xs border border-[#E8DCC4] rounded-lg focus:border-[#B4531C] outline-none"
                />
                {rejectError && (
                  <p className="text-xs text-[#C62828] font-medium">{rejectError}</p>
                )}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={anyProcessing}
                    onClick={() => {
                      setRejectingId(null);
                      setRejectError(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={anyProcessing}
                    onClick={() => handleConfirmReject(item)}
                  >
                    Confirm Rejection
                  </Button>
                </div>
              </div>
            );
          }

          let normalActionsNode = null;
          if (rejectingId !== item.id) {
            normalActionsNode = (
              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={anyProcessing}
                  onClick={() => handleStartReject(item)}
                >
                  No
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={anyProcessing}
                  onClick={() => handleDecision(item.id, 'yes')}
                >
                  Yes
                </Button>
              </div>
            );
          }

          let detailNode = null;
          if (item.type === 'attendance') {
            let inStr = '—';
            if (item.loggedInAt) {
              inStr = formatTime(item.loggedInAt);
            }
            let outStr = 'Not checked out';
            if (item.checkedOutAt) {
              outStr = formatTime(item.checkedOutAt);
            }
            detailNode = (
              <div className="text-xs text-[#1F2933] bg-[#FBF5E6]/70 p-2.5 rounded-xl border border-[#E8DCC4] my-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#5B6470]">Date:</span>
                  <span className="font-semibold text-[#1F2933]">{item.date}</span>
                </div>
                <div className="flex items-center justify-between text-[#5B6470]">
                  <span>In: <strong className="text-[#1F2933] font-medium">{inStr}</strong></span>
                  <span>Out: <strong className="text-[#1F2933] font-medium">{outStr}</strong></span>
                </div>
              </div>
            );
          } else {
            detailNode = (
              <p className="text-xs text-[#1F2933] bg-[#FBF5E6]/70 p-2.5 rounded-xl border border-[#E8DCC4] my-2.5">
                {item.detail}
              </p>
            );
          }

          let actionsNode = null;
          if (item.type === 'attendance') {
            actionsNode = (
              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={anyProcessing}
                  onClick={() => handleAttendanceDecision(item, 'absent')}
                >
                  Absent
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={anyProcessing}
                  onClick={() => handleAttendanceDecision(item, 'half-day')}
                >
                  Half-day
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={anyProcessing}
                  onClick={() => handleAttendanceDecision(item, 'present')}
                >
                  Present
                </Button>
              </div>
            );
          } else {
            if (rejectingId === item.id) {
              actionsNode = inlineRejectNode;
            } else {
              actionsNode = normalActionsNode;
            }
          }

          return (
            <div
              key={item.id}
              className={
                'p-4 rounded-2xl border shadow-xs transition-all ' +
                cardBorder + ' ' + bgClass
              }
            >
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm text-[#1F2933]">
                      {item.requesterName}
                    </span>
                    {roleBadge}
                  </div>
                  <p className="text-xs text-[#5B6470] mt-0.5">{item.teamName}</p>
                </div>
                {badgeNode}
              </div>

              {detailNode}
              {actionsNode}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <>
      <SlideOver
        isOpen={isOpen}
        onClose={onClose}
        title="Pending Approvals"
        subtitle="Leader and HR requests awaiting Admin sign-off"
      >
        {contentNode}
      </SlideOver>
      <Toast
        message={toastMessage}
        type="error"
        onClose={() => setToastMessage(null)}
      />
    </>
  );
}
