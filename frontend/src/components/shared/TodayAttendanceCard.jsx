import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../api';
import { useAuth } from '../../AuthContext';
import { formatTime } from '../../utils/formatters';

export default function TodayAttendanceCard({ attendance: propAttendance, onAttendanceChange }) {
  let user = null;
  try {
    const auth = useAuth();
    if (auth) {
      user = auth.user;
    }
  } catch (e) {
    // Outside AuthProvider fallback
  }
  let initialAttendance = null;
  if (propAttendance !== undefined) {
    initialAttendance = propAttendance;
  }
  const [todayAttendance, setTodayAttendance] = useState(initialAttendance);
  const [loginLoading, setLoginLoading] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  const fetchTodayAttendance = async () => {
    try {
      const res = await apiFetch('/attendance/today');
      if (res) {
        if (res.data) {
          setTodayAttendance(res.data);
          if (onAttendanceChange) {
            onAttendanceChange(res.data);
          }
        }
      }
    } catch (err) {
      console.error('Failed to fetch today attendance:', err);
    }
  };

  useEffect(() => {
    if (propAttendance !== undefined) {
      setTodayAttendance(propAttendance);
    } else {
      fetchTodayAttendance();
    }
  }, [propAttendance]);

  const handleAttendanceLogin = async () => {
    try {
      setLoginLoading(true);
      const res = await apiFetch('/attendance/login', { method: 'POST' });
      if (res) {
        if (res.data) {
          setTodayAttendance(res.data);
          if (onAttendanceChange) {
            onAttendanceChange(res.data);
          }
        }
      }
    } catch (err) {
      let errMsg = 'Attendance login failed';
      if (err) {
        if (err.message) {
          errMsg = err.message;
        }
      }
      alert(errMsg);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleAttendanceCheckout = async () => {
    try {
      setCheckoutLoading(true);
      setCheckoutError('');
      const res = await apiFetch('/attendance/checkout', { method: 'PATCH' });
      if (res) {
        if (res.data) {
          setTodayAttendance(res.data);
          if (onAttendanceChange) {
            onAttendanceChange(res.data);
          }
        }
      }
    } catch (err) {
      let errMsg = 'Failed to check out attendance';
      if (err) {
        if (err.message) {
          errMsg = err.message;
        }
      }
      setCheckoutError(errMsg);
    } finally {
      setCheckoutLoading(false);
    }
  };

  let loginBtnLabel = 'Log In';
  if (loginLoading) {
    loginBtnLabel = 'Logging in...';
  }

  let checkoutBtnLabel = 'Check out';
  if (checkoutLoading) {
    checkoutBtnLabel = 'Checking out...';
  }

  let todayStatusBadgeClass = 'bg-[#FDE8D7] text-[#7C2D12] border border-[#B4531C]/40';
  if (todayAttendance) {
    if (todayAttendance.status === 'present') {
      todayStatusBadgeClass = 'bg-[#DDF0DF] text-[#1B5E20] border border-[#2E7D32]/30';
    } else if (todayAttendance.status === 'half-day') {
      todayStatusBadgeClass = 'bg-[#FFF1C2] text-[#744210] border border-[#B7791F]/30';
    } else if (todayAttendance.status === 'absent') {
      todayStatusBadgeClass = 'bg-[#FBE0DD] text-[#B71C1C] border border-[#C62828]/30';
    }
  }

  let defaultMarkedByName = 'Team Leader';
  let notLoggedInText = 'Log in when you reach the office. Your team leader then marks your attendance.';
  let waitingForTitle = 'Logged in, waiting for leader';
  let waitingForTextSuffix = 'Your team leader will confirm your attendance shortly.';

  if (user) {
    if (user.role === 'leader' || user.role === 'hr') {
      defaultMarkedByName = 'Admin';
      notLoggedInText = 'Log in when you reach the office. Admin then marks your attendance.';
      waitingForTitle = 'Logged in, waiting for admin';
      waitingForTextSuffix = 'Admin will confirm your attendance shortly.';
    }
  }

  let todayMarkedByName = defaultMarkedByName;
  if (todayAttendance) {
    if (todayAttendance.marked_by_name) {
      todayMarkedByName = todayAttendance.marked_by_name;
    }
  }

  return (
    <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 flex flex-col justify-between min-h-[190px] shadow-sm">
      <div>
        <span className="text-xs font-medium text-[#5B6470]">
          Today's attendance
        </span>

        {(!todayAttendance || todayAttendance.status === 'not_logged_in') && (
          <>
            <h3 className="text-xl font-bold text-[#1F2933] mt-2 mb-1">
              Not logged in yet
            </h3>
            <p className="text-xs text-[#5B6470] leading-relaxed">
              {notLoggedInText}
            </p>
          </>
        )}

        {todayAttendance && todayAttendance.status === 'logged_in' && (
          <>
            <h3 className="text-xl font-bold text-[#1F2933] mt-2 mb-1">
              {waitingForTitle}
            </h3>
            <p className="text-xs text-[#5B6470] leading-relaxed">
              Logged in{todayAttendance.logged_in_at && (
                <span> at {formatTime(todayAttendance.logged_in_at)}</span>
              )}. {waitingForTextSuffix}
            </p>
          </>
        )}

        {todayAttendance && todayAttendance.status !== 'not_logged_in' && todayAttendance.status !== 'logged_in' && (
          <>
            <div className="flex items-center gap-2 mt-2.5">
              <span
                className={`inline-block px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${todayStatusBadgeClass}`}
              >
                {todayAttendance.status}
              </span>
            </div>
            <p className="text-xs text-[#5B6470] mt-2 leading-relaxed">
              Marked by {todayMarkedByName}
              {todayAttendance.marked_at && (
                <span> at {formatTime(todayAttendance.marked_at)}</span>
              )}.
            </p>
            {todayAttendance.logged_in_at && (
              <p className="text-xs text-[#5B6470] mt-1 leading-relaxed">
                Logged in at {formatTime(todayAttendance.logged_in_at)}.
              </p>
            )}
          </>
        )}
      </div>

      {/* Action Slot: Log In / Check out / Checked out text */}
      {(!todayAttendance || todayAttendance.status === 'not_logged_in') && (
        <div className="mt-5 h-9 flex items-center">
          <button
            onClick={handleAttendanceLogin}
            disabled={loginLoading}
            className="h-9 px-5 bg-[#B4531C] hover:bg-[#9A4213] text-white text-xs font-medium rounded-xl transition-all duration-150 disabled:opacity-50 inline-flex items-center justify-center whitespace-nowrap"
          >
            {loginBtnLabel}
          </button>
        </div>
      )}

      {todayAttendance && todayAttendance.status !== 'not_logged_in' && todayAttendance.checked_out_at && (
        <div className="mt-5 h-9 flex items-center animate-fade-in-up">
          <span className="h-9 px-4 text-xs font-semibold text-[#1B5E20] bg-[#DDF0DF] border border-[#2E7D32]/30 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            Checked out at {formatTime(todayAttendance.checked_out_at)}
          </span>
        </div>
      )}

      {todayAttendance && todayAttendance.status !== 'not_logged_in' && !todayAttendance.checked_out_at && todayAttendance.status !== 'absent' && todayAttendance.status !== 'leave' && (
        <div className="mt-5 animate-fade-in-up">
          <div className="h-9 flex items-center">
            <button
              onClick={handleAttendanceCheckout}
              disabled={checkoutLoading}
              className="h-9 px-5 bg-[#B4531C] hover:bg-[#9A4213] text-white text-xs font-medium rounded-xl transition-all duration-150 disabled:opacity-50 inline-flex items-center justify-center whitespace-nowrap"
            >
              {checkoutBtnLabel}
            </button>
          </div>
          {checkoutError && (
            <p className="text-xs text-[#B71C1C] mt-2 font-medium">
              {checkoutError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
