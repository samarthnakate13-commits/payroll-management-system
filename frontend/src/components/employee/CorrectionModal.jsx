import React, { useState, useEffect, useRef } from 'react';
import { createCorrectionRequest } from '../../pages/employee/attendanceApi';
import { getRequestedStatusOptions } from '../../pages/employee/attendanceCorrectionUtils';
import { formatDate } from '../../utils/formatters';
import { useAuth } from '../../AuthContext';

/**
 * Self-contained Attendance Correction Modal for Employee role.
 * Strictly uses if-else without ternary operators.
 */
export default function CorrectionModal({
  isOpen,
  onClose,
  onSuccess,
  eligibleDates,
  initialDate,
  monthAttendanceMap,
}) {
  let user = null;
  try {
    const auth = useAuth();
    if (auth) {
      user = auth.user;
    }
  } catch (e) {
    // Outside AuthProvider fallback
  }
  const [selectedDate, setSelectedDate] = useState('');
  const [requestedStatus, setRequestedStatus] = useState('present');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  let reviewerName = 'HR';
  if (user) {
    if (user.role === 'leader' || user.role === 'hr') {
      reviewerName = 'Admin';
    }
  }

  const modalRef = useRef(null);
  const previousActiveElement = useRef(null);

  // Sync state when modal opens or initialDate changes
  useEffect(() => {
    if (isOpen) {
      previousActiveElement.current = document.activeElement;
      setErrorMessage('');
      setReason('');

      let dateToSelect = '';
      if (initialDate) {
        dateToSelect = initialDate;
      } else if (eligibleDates) {
        if (eligibleDates.length > 0) {
          dateToSelect = eligibleDates[0].date;
        }
      }
      setSelectedDate(dateToSelect);

      let record = null;
      if (monthAttendanceMap) {
        if (dateToSelect) {
          record = monthAttendanceMap[dateToSelect];
        }
      }
      const opts = getRequestedStatusOptions(record);
      if (opts.length > 0) {
        setRequestedStatus(opts[0].value);
      } else {
        setRequestedStatus('present');
      }
    } else {
      if (previousActiveElement.current) {
        if (typeof previousActiveElement.current.focus === 'function') {
          previousActiveElement.current.focus();
        }
      }
    }
  }, [isOpen, initialDate, eligibleDates]);

  // Handle selected date change
  const handleDateChange = (e) => {
    const newDate = e.target.value;
    setSelectedDate(newDate);

    let record = null;
    if (monthAttendanceMap) {
      if (newDate) {
        record = monthAttendanceMap[newDate];
      }
    }
    const opts = getRequestedStatusOptions(record);
    let isCurrentStatusStillValid = false;
    for (let i = 0; i < opts.length; i++) {
      if (opts[i].value === requestedStatus) {
        isCurrentStatusStillValid = true;
        break;
      }
    }
    if (!isCurrentStatusStillValid) {
      if (opts.length > 0) {
        setRequestedStatus(opts[0].value);
      }
    }
  };

  // Keyboard trap and Escape listener
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab') {
        if (!modalRef.current) {
          return;
        }
        const focusable = modalRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) {
          return;
        }
        const firstElem = focusable[0];
        const lastElem = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElem) {
            e.preventDefault();
            lastElem.focus();
          }
        } else {
          if (document.activeElement === lastElem) {
            e.preventDefault();
            firstElem.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  let recordForCurrentDate = null;
  if (monthAttendanceMap) {
    if (selectedDate) {
      recordForCurrentDate = monthAttendanceMap[selectedDate];
    }
  }
  const statusOptions = getRequestedStatusOptions(recordForCurrentDate);

  let hasNoRecordForSelectedDate = false;
  if (selectedDate) {
    if (!recordForCurrentDate) {
      hasNoRecordForSelectedDate = true;
    } else if (recordForCurrentDate.status === 'not_marked') {
      hasNoRecordForSelectedDate = true;
    }
  }

  const trimmedReason = reason.trim();
  let isFormInvalid = false;
  if (!selectedDate) {
    isFormInvalid = true;
  } else if (!requestedStatus) {
    isFormInvalid = true;
  } else if (trimmedReason.length === 0) {
    isFormInvalid = true;
  } else if (reason.length > 255) {
    isFormInvalid = true;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isFormInvalid || submitting) {
      return;
    }

    try {
      setSubmitting(true);
      setErrorMessage('');
      await createCorrectionRequest({
        date: selectedDate,
        requested_status: requestedStatus,
        reason: trimmedReason,
      });
      if (onSuccess) {
        onSuccess();
      }
      onClose();
    } catch (err) {
      let msg = 'Failed to submit correction request';
      if (err) {
        if (err.message) {
          msg = err.message;
        }
      }
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  let submitButtonLabel = 'Submit request';
  if (submitting) {
    submitButtonLabel = 'Submitting...';
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px] transition-opacity duration-[180ms] motion-reduce:transition-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="correction-modal-title"
        className="w-full max-w-lg bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl shadow-xl p-6 sm:p-7 transition-all duration-[220ms] scale-100 opacity-100 motion-reduce:transition-none"
      >
        <div className="flex items-center justify-between pb-4 border-b border-[#E8DCC4]">
          <h2 id="correction-modal-title" className="text-xl font-bold text-[#1F2933]">
            Request attendance correction
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5B6470] hover:text-[#1F2933] hover:bg-[#E8DCC4]/30 transition-colors"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {errorMessage && (
          <div className="mt-4 p-3 rounded-xl bg-[#FBE0DD] border border-[#C62828]/30 text-xs font-semibold text-[#B71C1C]">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Date Selector */}
          <div>
            <label htmlFor="correction-date-select" className="block text-xs font-semibold uppercase tracking-wider text-[#5B6470] mb-1.5">
              Date to correct
            </label>
            <select
              id="correction-date-select"
              value={selectedDate}
              onChange={handleDateChange}
              disabled={submitting}
              className="app-select w-full h-10 px-3.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-sm text-[#1F2933] focus:outline-none focus:ring-2 focus:ring-[#B4531C]"
            >
              {eligibleDates && eligibleDates.map((item) => {
                let dateDisplay = item.date;
                if (item.label) {
                  dateDisplay = item.label;
                } else {
                  dateDisplay = formatDate(item.date, 'full');
                }
                return (
                  <option key={item.date} value={item.date}>
                    {dateDisplay}
                  </option>
                );
              })}
            </select>
            {hasNoRecordForSelectedDate && (
              <p className="text-xs text-[#5B6470] mt-1.5 font-normal">
                No attendance record for this day. {reviewerName} will review your request.
              </p>
            )}
          </div>

          {/* Requested Status */}
          <div>
            <label htmlFor="correction-status-select" className="block text-xs font-semibold uppercase tracking-wider text-[#5B6470] mb-1.5">
              Requested status
            </label>
            <select
              id="correction-status-select"
              value={requestedStatus}
              onChange={(e) => setRequestedStatus(e.target.value)}
              disabled={submitting}
              className="app-select w-full h-10 px-3.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-sm text-[#1F2933] focus:outline-none focus:ring-2 focus:ring-[#B4531C]"
            >
              {statusOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Reason Textarea */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="correction-reason" className="block text-xs font-semibold uppercase tracking-wider text-[#5B6470]">
                Reason
              </label>
              <span className="text-xs text-[#5B6470]">
                {reason.length} / 255
              </span>
            </div>
            <textarea
              id="correction-reason"
              rows={4}
              maxLength={255}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={submitting}
              placeholder="Explain why this attendance date needs correction (e.g. biometric machine offline, worked full day)..."
              className="w-full p-3.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-sm text-[#1F2933] placeholder-[#8C95A0] focus:outline-none focus:ring-2 focus:ring-[#B4531C] resize-none"
            />
          </div>

          {/* Actions */}
          <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#E8DCC4]">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-9 px-4 rounded-xl border border-[#E8DCC4] text-xs font-medium text-[#1F2933] hover:bg-[#E8DCC4]/20 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isFormInvalid || submitting}
              className="h-9 px-5 bg-[#B4531C] hover:bg-[#9A4213] text-white text-xs font-medium rounded-xl transition-all duration-150 disabled:opacity-50 inline-flex items-center justify-center whitespace-nowrap shadow-sm"
            >
              {submitButtonLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
