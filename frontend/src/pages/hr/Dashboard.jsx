import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { apiFetch } from '../../api';
import { useAuth } from '../../AuthContext';
import {
  formatINR,
  formatDate,
  formatTime,
  getNiceTicks,
  formatCompactINR,
} from '../../utils/formatters';
import StatusChip from '../../components/StatusChip';
import CustomSelect from '../../components/CustomSelect';
import ConcentricLeaveGauge from '../../components/ConcentricLeaveGauge';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Animated counter that counts up smoothly on first load and updates statically on poll
 */
function AnimatedCounter({ value, duration = 650 }) {
  const [displayValue, setDisplayValue] = useState(0);
  const isFirstMount = useRef(true);

  useEffect(() => {
    const end = Number(value) || 0;
    if (!isFirstMount.current) {
      setDisplayValue(end);
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)')?.matches;

    if (prefersReducedMotion || end === 0) {
      setDisplayValue(end);
      isFirstMount.current = false;
      return;
    }

    let start = 0;
    const startTime = performance.now();
    const step = (currentTime) => {
      const progress = Math.min((currentTime - startTime) / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setDisplayValue(Math.round(start + (end - start) * ease));
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        isFirstMount.current = false;
      }
    };
    requestAnimationFrame(step);
  }, [value, duration]);

  return <span>{displayValue}</span>;
}

export default function HRDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [me, setMe] = useState(null);
  const [summary, setSummary] = useState(null);
  const [pendingCorrections, setPendingCorrections] = useState([]);
  const [anomaliesHeld, setAnomaliesHeld] = useState([]);
  const [teams, setTeams] = useState([]);

  // Drawers
  const [showHeldDrawer, setShowHeldDrawer] = useState(false);
  const [showAddUserDrawer, setShowAddUserDrawer] = useState(false);

  const [departments, setDepartments] = useState([]);

  // Add User Form State
  const [newUserData, setNewUserData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'employee',
    team_id: '',
    department_id: '',
  });
  const [addUserLoading, setAddUserLoading] = useState(false);
  const [addUserError, setAddUserError] = useState(null);
  const [addUserSuccess, setAddUserSuccess] = useState(null);

  // Interactive hover states for charts
  const [hoveredStack, setHoveredStack] = useState(null);
  const [hoveredDonutSlice, setHoveredDonutSlice] = useState(null);

  const fetchDashboardData = async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      setError(null);

      const [summaryRes, meRes, correctionsRes, anomaliesRes, teamsRes, deptsRes] = await Promise.all([
        apiFetch('/hr/summary'),
        apiFetch('/employees/me').catch(() => ({ data: null })),
        apiFetch('/attendance/corrections?status=pending').catch(() => ({ data: [] })),
        apiFetch('/anomalies').catch(() => ({ data: [] })),
        apiFetch('/teams').catch(() => ({ data: [] })),
        apiFetch('/departments').catch(() => ({ data: [] })),
      ]);

      setSummary(summaryRes?.data || null);
      setMe(meRes?.data || null);
      setPendingCorrections(correctionsRes?.data || []);
      setTeams(teamsRes?.data || []);
      let deptList = [];
      if (deptsRes && Array.isArray(deptsRes.data)) {
        deptList = deptsRes.data;
      }
      setDepartments(deptList);

      // Extract held payments from anomalies
      const held = (anomaliesRes?.data || []).filter(
        (a) => a.payroll_status === 'on-hold' || a.status === 'on-hold' || a.held === true
      );
      setAnomaliesHeld(held);
    } catch (err) {
      console.error('Failed to load HR dashboard:', err);
      if (isInitial) {
        setError(err.message || 'Failed to load dashboard data. Please try again.');
      }
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData(true);

    // 60-second polling for live summary data
    const interval = setInterval(() => {
      fetchDashboardData(false);
    }, 60000);

    return () => clearInterval(interval);
  }, []);

  const handleAddUserSubmit = async (e) => {
    e.preventDefault();
    setAddUserError(null);
    setAddUserSuccess(null);

    if (newUserData.role === 'leader' && !newUserData.team_id) {
      setAddUserError('Team is required for Team Leader role');
      return;
    }

    try {
      setAddUserLoading(true);
      const payload = {
        name: newUserData.name.trim(),
        email: newUserData.email.trim(),
        password: newUserData.password,
        role: newUserData.role,
      };

      if (newUserData.team_id) {
        payload.team_id = Number(newUserData.team_id);
      }

      if (newUserData.department_id) {
        payload.department_id = Number(newUserData.department_id);
      }

      await apiFetch('/users', {
        method: 'POST',
        body: payload,
      });

      setAddUserSuccess(`User ${newUserData.name} created successfully!`);
      setNewUserData({
        name: '',
        email: '',
        password: '',
        role: 'employee',
        team_id: '',
        department_id: '',
      });

      // Refetch dashboard data
      fetchDashboardData(false);

      setTimeout(() => {
        setShowAddUserDrawer(false);
        setAddUserSuccess(null);
      }, 1500);
    } catch (err) {
      console.error('Add user error:', err);
      setAddUserError(err.message || 'Failed to create user');
    } finally {
      setAddUserLoading(false);
    }
  };

  // Today in IST
  const todayFormatted = (() => {
    const now = new Date();
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    const istDate = new Date(utc + 5.5 * 3600000);
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return `${days[istDate.getDay()]}, ${istDate.getDate()} ${months[istDate.getMonth()]} ${istDate.getFullYear()}`;
  })();

  const greetingName = me?.full_name || user?.name || 'HR Manager';

  if (loading) {
    return (
      <div className="flex flex-col gap-4 select-none">
        <div className="h-16 w-full bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="h-40 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
            <div className="h-44 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
          </div>
          <div className="lg:col-span-7 bg-[#F6EEDB] border border-[#E8DCC4] rounded-[20px] p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 [grid-template-rows:1fr_1fr] h-full">
              <div className="h-32 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
              <div className="h-32 bg-[#2F3A45] rounded-2xl animate-skeleton" />
              <div className="h-32 bg-[#2F3A45] rounded-2xl animate-skeleton" />
              <div className="h-32 bg-[#B4531C] rounded-2xl animate-skeleton" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <div className="h-64 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
          <div className="h-64 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12">
        <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
        <button
          onClick={() => fetchDashboardData(true)}
          className="px-5 py-2.5 bg-[#B4531C] hover:bg-[#9A4213] text-white font-medium rounded-xl transition-colors duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  // Derived values from summary
  const employees = summary?.employees || { total: 0, active: 0, inactive: 0, on_leave: 0 };
  const totalEmployees = employees.total || 0;
  const activeCount = employees.active || 0;
  const onLeaveCount = employees.on_leave || 0;
  const inactiveCount = employees.inactive || 0;

  // Segmented Bar widths
  const activePct = totalEmployees > 0 ? (activeCount / totalEmployees) * 100 : 0;
  const leavePct = totalEmployees > 0 ? (onLeaveCount / totalEmployees) * 100 : 0;
  const inactivePct = totalEmployees > 0 ? (inactiveCount / totalEmployees) * 100 : 0;

  // Leave by type this month
  const leaveByType = summary?.leave_by_type_this_month || [];

  // Attendance Today Donut
  const att = summary?.attendance_today || { present: 0, absent: 0, half_day: 0, leave: 0, logged_in: 0 };
  const attTotal = att.present + att.absent + att.half_day + att.leave + att.logged_in;
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius; // ~289

  const attCategories = [
    { label: 'Present', count: att.present, color: '#2E7D32' },
    { label: 'Absent', count: att.absent, color: '#C62828' },
    { label: 'Half-day', count: att.half_day, color: '#B7791F' },
    { label: 'Leave', count: att.leave, color: '#B4531C' },
    { label: 'Logged in', count: att.logged_in, color: '#2F3A45' },
  ];

  // Payroll by Team 6M Data Processing
  const rawPayroll = summary?.payroll_by_team_6m || [];
  const monthMap = new Map();
  rawPayroll.forEach((row) => {
    const key = `${row.year}-${row.month}`;
    if (!monthMap.has(key)) {
      monthMap.set(key, {
        year: row.year,
        month: row.month,
        monthLabel: MONTH_SHORT[row.month - 1] || `M${row.month}`,
        teams: {},
        total: 0,
      });
    }
    const entry = monthMap.get(key);
    const amount = Number(row.gross_total || 0);
    entry.teams[row.team_name || `Team ${row.team_id}`] = amount;
    entry.total += amount;
  });

  const payrollMonths = Array.from(monthMap.values()).slice(-6);
  const teamNames = Array.from(
    new Set(rawPayroll.map((r) => r.team_name || `Team ${r.team_id}`))
  );
  const teamPalette = ['#B4531C', '#2F3A45', '#E39A6B', '#F0C7A5', '#718096'];

  const maxPayrollMonth = Math.max(...payrollMonths.map((m) => m.total), 50000);
  const { niceMax: payrollNiceMax, ticks: payrollTicks } = getNiceTicks(maxPayrollMonth, 4);

  const teamCount = summary?.headcount_by_team?.length || 0;
  const lateTodayList = summary?.late_today || [];
  const attendanceConcernsList = summary?.attendance_concerns || [];
  const highLeaveUsageList = summary?.high_leave_usage || [];
  const recentActivityList = summary?.recent_activity || [];

  return (
    <div className="flex flex-col gap-4 select-none pb-0">
      {/* 1. Greeting Row and Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-1 border-b border-[#E8DCC4]/60">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2933]">
            Welcome back, {greetingName}
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[#5B6470] mt-0.5">
            {todayFormatted} (IST)
          </p>
        </div>

        {/* Quick Actions Row */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => setShowAddUserDrawer(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-[#B4531C] text-white hover:bg-[#974214] active:scale-[0.98] transition-all duration-150 shadow-xs cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            <span>Add User</span>
          </button>

          <Link
            to="/hr/salary"
            viewTransition
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-[#FFFBF1] border border-[#E8DCC4] text-[#1F2933] hover:border-[#B4531C] active:scale-[0.98] transition-all duration-150 shadow-xs cursor-pointer"
          >
            <span>Set salary</span>
          </Link>

          <Link
            to="/hr/corrections"
            viewTransition
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-[#FFFBF1] border border-[#E8DCC4] text-[#1F2933] hover:border-[#B4531C] active:scale-[0.98] transition-all duration-150 shadow-xs cursor-pointer"
          >
            <span>Correction requests</span>
          </Link>
        </div>
      </div>

      {/* 2. Top Area: Left Column (Status + Leave) and Right Column (Bordered Overview Panel) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* LEFT column (col-span-5): Two stacked cards stretching evenly */}
        <div className="lg:col-span-5 flex flex-col gap-4 items-stretch">
          {/* Card (a): Employee status */}
          <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between flex-1 hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-bold text-[#5B6470] uppercase tracking-wider">
                  Employee status
                </h2>
                <span className="text-xs font-semibold text-[#1F2933]">
                  {totalEmployees} total
                </span>
              </div>

              {/* Segmented bar */}
              <div className="h-3 w-full bg-[#E8DCC4]/50 rounded-full overflow-hidden flex">
                {activePct > 0 && (
                  <div
                    style={{ width: `${activePct}%` }}
                    className="h-full bg-[#2E7D32] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    title={`Active: ${activeCount}`}
                  />
                )}
                {leavePct > 0 && (
                  <div
                    style={{ width: `${leavePct}%` }}
                    className="h-full bg-[#B4531C] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    title={`On leave: ${onLeaveCount}`}
                  />
                )}
                {inactivePct > 0 && (
                  <div
                    style={{ width: `${inactivePct}%` }}
                    className="h-full bg-[#C62828] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    title={`Inactive: ${inactiveCount}`}
                  />
                )}
              </div>

              {/* Counts under segmented bar */}
              <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                <div className="p-2 rounded-xl bg-white/60 border border-[#E8DCC4]/60">
                  <div className="text-lg font-bold text-[#2E7D32]">
                    <AnimatedCounter value={activeCount} />
                  </div>
                  <div className="text-[11px] font-medium text-[#5B6470]">Active</div>
                </div>

                <div className="p-2 rounded-xl bg-white/60 border border-[#E8DCC4]/60">
                  <div className="text-lg font-bold text-[#B4531C]">
                    <AnimatedCounter value={onLeaveCount} />
                  </div>
                  <div className="text-[11px] font-medium text-[#5B6470]">On leave</div>
                </div>

                <div className="p-2 rounded-xl bg-white/60 border border-[#E8DCC4]/60">
                  <div className="text-lg font-bold text-[#C62828]">
                    <AnimatedCounter value={inactiveCount} />
                  </div>
                  <div className="text-[11px] font-medium text-[#5B6470]">Inactive</div>
                </div>
              </div>
            </div>

            <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 text-[11px] text-[#5B6470] flex items-center justify-between">
              <span>Roster health</span>
              <span className="font-semibold text-[#1F2933]">
                {totalEmployees > 0 ? Math.round((activeCount / totalEmployees) * 100) : 0}% Active
              </span>
            </div>
          </div>

          {/* Card (b): Leave by type, this month (Concentric Semicircle Gauge) */}
          <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between flex-1 hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
            <div>
              <h2 className="text-xs font-bold text-[#5B6470] uppercase tracking-wider mb-2">
                Leave by type, this month
              </h2>

              <ConcentricLeaveGauge
                data={leaveByType}
                width={240}
                className="my-auto py-1"
              />
            </div>

            <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 text-[11px] text-[#5B6470] flex items-center justify-between">
              <span>Company policy</span>
              <span>12 days standard annual quota</span>
            </div>
          </div>
        </div>

        {/* RIGHT column (col-span-7): Bordered Overview Panel with 2x2 grid */}
        <div className="lg:col-span-7 flex flex-col items-stretch">
          <div className="bg-[#F6EEDB] border border-[#E8DCC4] rounded-[20px] p-4 sm:p-5 flex flex-col h-full shadow-xs">
            <div className="text-xs font-bold text-[#5B6470] uppercase tracking-wider mb-3">
              Overview
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 [grid-template-rows:1fr_1fr]">
              {/* 1. Total employees (light card) */}
              <div
                onClick={() => navigate('/hr/employees')}
                className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs cursor-pointer hover:border-[#B4531C] hover:-translate-y-0.5 transition-all duration-150 group flex flex-col justify-between"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && navigate('/hr/employees')}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                  <span>Total employees</span>
                  <svg className="w-4 h-4 text-[#5B6470] group-hover:text-[#B4531C] group-hover:translate-x-1 transition-all" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </div>
                <div className="text-[44px] leading-tight font-bold text-[#1F2933] my-1">
                  <AnimatedCounter value={totalEmployees} />
                </div>
                <div className="mt-auto text-xs text-[#5B6470]">
                  across {teamCount} team{teamCount === 1 ? '' : 's'}
                </div>
              </div>

              {/* 2. Open chat queries (charcoal card) */}
              <div
                onClick={() => navigate('/hr/chat')}
                className="bg-[#2F3A45] border border-[#2F3A45] rounded-2xl p-5 text-white shadow-xs cursor-pointer hover:bg-[#252E37] hover:-translate-y-0.5 transition-all duration-150 group flex flex-col justify-between"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && navigate('/hr/chat')}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[#CBD5E1] uppercase tracking-wider">
                  <span>Open chat queries</span>
                  <svg className="w-4 h-4 text-[#CBD5E1] group-hover:translate-x-1 transition-all" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </div>
                <div className="text-[44px] leading-tight font-bold text-white my-1">
                  <AnimatedCounter value={summary?.open_escalated_chats || 0} />
                </div>
                <div className="mt-auto text-xs text-[#9AA5B1]">
                  Escalated bot queries waiting
                </div>
              </div>

              {/* 3. Pending corrections (charcoal card) */}
              <div
                onClick={() => navigate('/hr/corrections')}
                className="bg-[#2F3A45] border border-[#2F3A45] rounded-2xl p-5 text-white shadow-xs cursor-pointer hover:bg-[#252E37] hover:-translate-y-0.5 transition-all duration-150 group flex flex-col justify-between"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && navigate('/hr/corrections')}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[#CBD5E1] uppercase tracking-wider">
                  <span>Pending corrections</span>
                  <svg className="w-4 h-4 text-[#CBD5E1] group-hover:translate-x-1 transition-all" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </div>
                <div className="text-[44px] leading-tight font-bold text-white my-1">
                  <AnimatedCounter value={summary?.pending_corrections || 0} />
                </div>
                <div className="mt-auto text-xs text-[#9AA5B1]">
                  Attendance requests to review
                </div>
              </div>

              {/* 4. Payments on hold (terracotta card) */}
              <div
                onClick={() => setShowHeldDrawer(true)}
                className="bg-[#B4531C] border border-[#B4531C] rounded-2xl p-5 text-white shadow-xs cursor-pointer hover:bg-[#974214] hover:-translate-y-0.5 transition-all duration-150 group flex flex-col justify-between"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && setShowHeldDrawer(true)}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-white/90 uppercase tracking-wider">
                  <span>Payments on hold</span>
                  <svg className="w-4 h-4 text-white group-hover:translate-x-1 transition-all" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </div>
                <div className="text-[44px] leading-tight font-bold text-white my-1">
                  <AnimatedCounter value={summary?.held_payments || 0} />
                </div>
                <div className="mt-auto text-xs text-white/80">
                  Click to view held payroll flags
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Middle Row: Attendance today & Payroll by team, last 6 months */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Card 1: Attendance today */}
        <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-[#1F2933]">Attendance today</h2>
              <span className="text-xs font-medium text-[#5B6470]">
                {attTotal} recorded
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-6 my-auto py-2">
              {/* Donut Chart SVG with Hover Highlight and Dynamic Center Label */}
              <div className="w-[140px] h-[140px] flex-shrink-0 flex items-center justify-center relative">
                <svg width="140" height="140" viewBox="0 0 140 140" className="transform -rotate-90">
                  {/* Background circle */}
                  <circle
                    cx="70"
                    cy="70"
                    r={donutRadius}
                    fill="none"
                    stroke="#E8DCC4"
                    strokeWidth="14"
                  />

                  {attTotal > 0 &&
                    (() => {
                      let accumulated = 0;
                      return attCategories.map((cat) => {
                        if (cat.count <= 0) return null;
                        const fraction = cat.count / attTotal;
                        const segLen = fraction * donutCircumference;
                        const isHovered = hoveredDonutSlice?.label === cat.label;
                        const seg = (
                          <circle
                            key={cat.label}
                            cx="70"
                            cy="70"
                            r={donutRadius}
                            fill="none"
                            stroke={cat.color}
                            strokeWidth={isHovered ? 17 : 14}
                            strokeDasharray={`${segLen} ${donutCircumference}`}
                            strokeDashoffset={-accumulated}
                            opacity={hoveredDonutSlice ? (isHovered ? 1 : 0.55) : 1}
                            className="cursor-pointer transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                            onMouseEnter={() => setHoveredDonutSlice(cat)}
                            onMouseLeave={() => setHoveredDonutSlice(null)}
                          />
                        );
                        accumulated += segLen;
                        return seg;
                      });
                    })()}
                </svg>

                {/* Center label showing hovered slice or default present count */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-2xl font-bold text-[#1F2933]">
                    {hoveredDonutSlice ? hoveredDonutSlice.count : att.present}
                  </span>
                  <span className="text-[10px] font-semibold text-[#5B6470] uppercase tracking-wider">
                    {hoveredDonutSlice ? hoveredDonutSlice.label : 'Present'}
                  </span>
                </div>
              </div>

              {/* Legend & Counts */}
              <div className="flex-1 w-full space-y-2">
                {attCategories.map((cat) => (
                  <div
                    key={cat.label}
                    onMouseEnter={() => setHoveredDonutSlice(cat)}
                    onMouseLeave={() => setHoveredDonutSlice(null)}
                    className={`flex items-center justify-between text-xs py-1 border-b border-[#E8DCC4]/40 last:border-0 cursor-pointer rounded-sm px-1 transition-colors ${
                      hoveredDonutSlice?.label === cat.label ? 'bg-white/70' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="font-semibold text-[#1F2933]">{cat.label}</span>
                    </div>
                    <span className="font-bold text-[#1F2933]">{cat.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 text-xs text-[#5B6470] flex items-center justify-between">
            <span>
              {attTotal > 0
                ? `${Math.round((att.present / attTotal) * 100)}% present rate today`
                : 'No attendance records logged today yet'}
            </span>
            <span className="font-medium text-[#1F2933]">
              Active Roster: {totalEmployees}
            </span>
          </div>
        </div>

        {/* Card 2: Payroll by team, last 6 months */}
        <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-bold text-[#1F2933]">Payroll by team, last 6 months</h2>
              {/* Team Legend */}
              <div className="flex items-center gap-3 flex-wrap">
                {teamNames.map((tName, idx) => (
                  <div key={tName} className="flex items-center gap-1.5 text-[11px] font-medium text-[#5B6470]">
                    <span
                      className="w-2 h-2 rounded-xs"
                      style={{ backgroundColor: teamPalette[idx % teamPalette.length] }}
                    />
                    <span>{tName}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* SVG Stacked Bar Chart with Rounded Top Corners on Top Segment & Faint Gridlines */}
            <div className="w-full flex justify-center my-2 relative">
              <svg
                width="100%"
                height="160"
                viewBox="0 0 380 160"
                preserveAspectRatio="xMidYMid meet"
                className="overflow-visible"
              >
                {/* Horizontal faint gridlines and Y-axis labels */}
                {payrollTicks.map((tick) => {
                  const y = 135 - (tick / payrollNiceMax) * 115;
                  return (
                    <g key={tick}>
                      <line
                        x1="45"
                        y1={y}
                        x2="370"
                        y2={y}
                        stroke="#E8DCC4"
                        strokeWidth="1"
                        strokeDasharray={tick === 0 ? 'none' : '2,2'}
                      />
                      <text
                        x="40"
                        y={y + 3.5}
                        textAnchor="end"
                        className="text-[10px] font-medium fill-[#5B6470]"
                      >
                        {formatCompactINR(tick)}
                      </text>
                    </g>
                  );
                })}

                {/* Stacked Bars per Month */}
                {payrollMonths.map((mObj, mIdx) => {
                  const totalMonths = payrollMonths.length;
                  const plotWidth = 325; // 370 - 45
                  const slotWidth = plotWidth / totalMonths;
                  const barWidth = 24;
                  const barX = 45 + mIdx * slotWidth + (slotWidth - barWidth) / 2;
                  const baselineY = 135;
                  const isCurrentMonth = mIdx === totalMonths - 1;

                  // Find valid teams for rounded corner detection on the topmost segment
                  const activeTeams = teamNames.filter((t) => (mObj.teams[t] || 0) > 0);
                  const topmostTeam = activeTeams[activeTeams.length - 1];

                  let currentStackY = baselineY;

                  return (
                    <g key={`${mObj.year}-${mObj.month}`}>
                      {/* Current Month Emphasis Bar Halo */}
                      {isCurrentMonth && (
                        <rect
                          x={barX - 2}
                          y={baselineY - (mObj.total / payrollNiceMax) * 115 - 2}
                          width={barWidth + 4}
                          height={(mObj.total / payrollNiceMax) * 115 + 2}
                          rx="4"
                          fill="none"
                          stroke="#B4531C"
                          strokeWidth="1"
                          strokeDasharray="2,2"
                          opacity="0.6"
                        />
                      )}

                      {teamNames.map((tName, tIdx) => {
                        const amount = mObj.teams[tName] || 0;
                        if (amount <= 0) return null;
                        const segmentHeight = Math.max(2, (amount / payrollNiceMax) * 115);
                        const segmentY = currentStackY - segmentHeight;
                        currentStackY = segmentY;

                        const isTopSegment = tName === topmostTeam;
                        const isHovered =
                          hoveredStack?.monthIdx === mIdx && hoveredStack?.teamName === tName;

                        return (
                          <rect
                            key={tName}
                            x={barX}
                            y={segmentY}
                            width={barWidth}
                            height={segmentHeight}
                            rx={isTopSegment ? 3 : 0}
                            ry={isTopSegment ? 3 : 0}
                            fill={teamPalette[tIdx % teamPalette.length]}
                            opacity={isHovered ? 0.85 : 1}
                            className="cursor-pointer transition-opacity duration-150 focus:outline-none"
                            onMouseEnter={() =>
                              setHoveredStack({
                                monthIdx: mIdx,
                                monthLabel: mObj.monthLabel,
                                year: mObj.year,
                                teamName: tName,
                                amount,
                                monthTotal: mObj.total,
                                teamsBreakdown: mObj.teams,
                                x: barX + barWidth / 2,
                                y: segmentY,
                              })
                            }
                            onMouseLeave={() => setHoveredStack(null)}
                            tabIndex={0}
                            role="img"
                            aria-label={`${mObj.monthLabel} ${mObj.year} ${tName}: ${formatINR(amount)}`}
                          />
                        );
                      })}

                      {/* X axis month label */}
                      <text
                        x={barX + barWidth / 2}
                        y={baselineY + 16}
                        textAnchor="middle"
                        className={`text-[11px] ${isCurrentMonth ? 'font-bold fill-[#B4531C]' : 'font-medium fill-[#5B6470]'}`}
                      >
                        {mObj.monthLabel}
                      </text>
                    </g>
                  );
                })}

                {/* Interactive Tooltip with month, breakdown and total */}
                {hoveredStack && (
                  <g className="pointer-events-none transition-all duration-200">
                    <rect
                      x={Math.max(50, Math.min(210, hoveredStack.x - 85))}
                      y={Math.max(2, hoveredStack.y - 36)}
                      width="170"
                      height="32"
                      rx="6"
                      fill="#2F3A45"
                    />
                    <text
                      x={Math.max(50, Math.min(210, hoveredStack.x - 85)) + 85}
                      y={Math.max(2, hoveredStack.y - 36) + 14}
                      textAnchor="middle"
                      className="text-[10px] font-bold fill-white"
                    >
                      {hoveredStack.monthLabel} {hoveredStack.year} • {hoveredStack.teamName}: {formatINR(hoveredStack.amount)}
                    </text>
                    <text
                      x={Math.max(50, Math.min(210, hoveredStack.x - 85)) + 85}
                      y={Math.max(2, hoveredStack.y - 36) + 26}
                      textAnchor="middle"
                      className="text-[9px] font-medium fill-[#CBD5E1]"
                    >
                      Month Gross: {formatINR(hoveredStack.monthTotal)}
                    </text>
                  </g>
                )}
              </svg>
            </div>
          </div>

          <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 text-xs text-[#5B6470] flex items-center justify-between">
            <span>Amount in INR (₹)</span>
            <span className="font-semibold text-[#1F2933]">
              Current Month:{' '}
              {payrollMonths[payrollMonths.length - 1]
                ? formatINR(payrollMonths[payrollMonths.length - 1].total)
                : '₹ 0'}
            </span>
          </div>
        </div>
      </div>

      {/* 4. Bottom Row of Four Cards: Equal Height, Pinned Footers, Useful Empty States */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        {/* Card 1: Correction requests */}
        <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold text-[#5B6470] uppercase tracking-wider">
                Correction requests
              </h2>
              {pendingCorrections.length > 5 && (
                <Link
                  to="/hr/corrections"
                  viewTransition
                  className="text-xs font-semibold text-[#B4531C] hover:underline"
                >
                  View all
                </Link>
              )}
            </div>

            {pendingCorrections.length === 0 ? (
              <div className="py-2.5 px-3 text-xs text-[#5B6470] bg-white/60 rounded-xl border border-[#E8DCC4]/60">
                <div>No requests waiting</div>
                <div className="mt-1 font-semibold text-[#1F2933]">
                  Decided in the last 7 days: {summary?.corrections_last_7_days || 0}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingCorrections.slice(0, 5).map((req) => (
                  <div
                    key={req.request_id}
                    className="p-2.5 rounded-xl bg-white/60 border border-[#E8DCC4]/60 flex items-center justify-between gap-2"
                  >
                    <div className="truncate">
                      <div className="text-xs font-bold text-[#1F2933] truncate">
                        {req.employee_name}
                      </div>
                      <div className="text-[11px] text-[#5B6470] flex items-center gap-1.5 mt-0.5">
                        <span>{formatDate(req.date)}</span>
                        <span>•</span>
                        <span className="capitalize">{req.requested_status}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => navigate('/hr/corrections')}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-[#B4531C] text-white hover:bg-[#974214] active:scale-[0.98] transition-all flex-shrink-0 cursor-pointer"
                    >
                      Review
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 text-[11px] text-[#5B6470] flex items-center justify-between">
            <span>Decided last 7 days</span>
            <span className="font-semibold text-[#1F2933]">
              {summary?.corrections_last_7_days || 0}
            </span>
          </div>
        </div>

        {/* Card 2: Attendance concerns */}
        <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold text-[#5B6470] uppercase tracking-wider">
                Attendance concerns
              </h2>
              <span className="text-[10px] font-semibold text-[#C62828] bg-[#FBE0DD] px-1.5 py-0.5 rounded-md">
                Alerts
              </span>
            </div>

            {attendanceConcernsList.length === 0 ? (
              <div className="py-2.5 px-3 text-xs text-[#5B6470] bg-white/60 rounded-xl border border-[#E8DCC4]/60">
                <div>No attendance concerns this month</div>
                <div className="mt-1 text-[11px] text-[#5B6470]">
                  Rule: 25%+ unexcused absence, 5+ working days
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {attendanceConcernsList.slice(0, 5).map((item) => (
                  <div
                    key={item.employee_id}
                    className="p-2 rounded-xl bg-white/60 border border-[#E8DCC4]/60 flex items-center justify-between"
                  >
                    <div className="truncate pr-2">
                      <div className="text-xs font-bold text-[#1F2933] truncate">
                        {item.full_name}
                      </div>
                      <div className="text-[11px] text-[#5B6470]">
                        {item.team_name} • {item.absent_days}/{item.working_days} days
                      </div>
                    </div>
                    <StatusChip status="absent" label={`${item.percent}%`} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 space-y-1">
            <div className="text-[11px] text-[#5B6470]">
              Rule: 25%+ unexcused absence, 5+ working days
            </div>
            {highLeaveUsageList.length > 0 && (
              <div className="text-[11px] text-[#B4531C] font-medium whitespace-normal break-words">
                FYI: High leave usage:{' '}
                {highLeaveUsageList.length <= 2
                  ? highLeaveUsageList.map((h) => `${h.full_name} (${h.used}/${h.total})`).join(', ')
                  : `${highLeaveUsageList.slice(0, 2).map((h) => `${h.full_name} (${h.used}/${h.total})`).join(', ')} +${highLeaveUsageList.length - 2} more`}
              </div>
            )}
          </div>
        </div>

        {/* Card 3: Late logins today */}
        <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold text-[#5B6470] uppercase tracking-wider">
                Late logins today
              </h2>
              <span className="text-xs font-bold text-[#1F2933]">
                {lateTodayList.length}
              </span>
            </div>

            {lateTodayList.length === 0 ? (
              <div className="py-2.5 px-3 text-xs text-[#5B6470] bg-white/60 rounded-xl border border-[#E8DCC4]/60">
                <div>No late logins recorded today</div>
                <div className="mt-1 font-semibold text-[#1F2933]">
                  {summary?.attendance_today?.present || 0} present today
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {lateTodayList.slice(0, 5).map((item) => (
                  <div
                    key={item.employee_id}
                    className="p-2 rounded-xl bg-white/60 border border-[#E8DCC4]/60 flex items-center justify-between"
                  >
                    <div className="truncate pr-2">
                      <div className="text-xs font-bold text-[#1F2933] truncate">
                        {item.full_name}
                      </div>
                      <div className="text-[11px] text-[#5B6470]">
                        {formatTime(item.logged_in_at)}
                      </div>
                    </div>
                    <StatusChip status="absent" label={`+${item.minutes_late} Min`} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 text-[11px] text-[#5B6470] flex items-center justify-between">
            <span>Office starts 10:00</span>
            <span className="font-semibold text-[#1F2933]">
              {summary?.attendance_today?.present || 0} present today
            </span>
          </div>
        </div>

        {/* Card 4: Recent HR activity */}
        <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold text-[#5B6470] uppercase tracking-wider">
                Recent HR activity
              </h2>
            </div>

            {recentActivityList.length === 0 ? (
              <div className="py-2.5 px-3 text-xs text-[#5B6470] bg-white/60 rounded-xl border border-[#E8DCC4]/60">
                <div>Nothing logged yet</div>
                <div className="mt-1 text-[11px] text-[#5B6470]">
                  Audit logs from employee and user changes
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {recentActivityList.slice(0, 5).map((act, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded-xl bg-white/60 border border-[#E8DCC4]/60"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#5B6470]">
                      <span className="font-bold text-[#1F2933] truncate">
                        {act.actor_name || 'System'}
                      </span>
                      <span>{formatTime(act.at)}</span>
                    </div>
                    <div className="text-xs text-[#1F2933] mt-1 font-medium leading-snug">
                      {act.summary}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 text-[11px] text-[#5B6470] flex items-center justify-between">
            <span>Audit log</span>
            <span className="font-semibold text-[#1F2933]">
              Live updates
            </span>
          </div>
        </div>
      </div>

      {/* 5. Warning / notification line for employees without salary structure */}
      {Number(summary?.employees_without_salary || 0) > 0 && (
        <div className="p-3 w-full bg-[#FFFBF1] border border-[#E8DCC4] rounded-xl flex items-center justify-between text-xs text-[#B4531C] font-semibold shadow-xs">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>
              {summary.employees_without_salary} employee{summary.employees_without_salary === 1 ? '' : 's'} have no salary structure
            </span>
          </div>
          <Link
            to="/hr/salary"
            viewTransition
            className="underline hover:text-[#974214] font-bold"
          >
            Review & set salary
          </Link>
        </div>
      )}

      {/* Right Drawer: Payments on Hold */}
      {showHeldDrawer && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/40 transition-opacity"
            onClick={() => setShowHeldDrawer(false)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-[#FFFBF1] border-l border-[#E8DCC4] shadow-xl flex flex-col justify-between p-6 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[#E8DCC4]">
                  <div>
                    <h3 className="text-lg font-bold text-[#1F2933]">
                      Payments on Hold
                    </h3>
                    <p className="text-xs text-[#5B6470] mt-0.5">
                      Payroll anomalies marked on hold
                    </p>
                  </div>
                  <button
                    onClick={() => setShowHeldDrawer(false)}
                    className="p-1.5 rounded-lg text-[#5B6470] hover:bg-[#E8DCC4]/40 transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <div className="mt-5 space-y-3 max-h-[calc(100vh-220px)] overflow-y-auto pr-1">
                  {anomaliesHeld.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#5B6470] bg-white/60 rounded-xl border border-[#E8DCC4]">
                      No payments currently on hold.
                    </div>
                  ) : (
                    anomaliesHeld.map((item) => (
                      <div
                        key={item.flag_id}
                        className="p-4 rounded-xl bg-white/70 border border-[#E8DCC4] space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-[#1F2933]">
                            {item.employee_name}
                          </span>
                          <StatusChip status="held" label="On hold" />
                        </div>
                        <div className="text-xs text-[#5B6470] space-y-0.5">
                          <div>Team: {item.team_name}</div>
                          <div>
                            Period: {MONTH_SHORT[item.month - 1] || item.month} {item.year}
                          </div>
                          <div>
                            Gross Pay: {formatINR(item.gross_pay)}
                          </div>
                          <div className="text-[#C62828] font-semibold">
                            Deviation: {item.deviation_percent > 0 ? `+${item.deviation_percent}%` : `${item.deviation_percent}%`}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E8DCC4] text-center text-xs text-[#5B6470] font-medium">
                Admin resolves held payments
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Right Drawer: Add User */}
      {showAddUserDrawer && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/40 transition-opacity"
            onClick={() => setShowAddUserDrawer(false)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-[#FFFBF1] border-l border-[#E8DCC4] shadow-xl flex flex-col justify-between p-6 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[#E8DCC4]">
                  <div>
                    <h3 className="text-lg font-bold text-[#1F2933]">
                      Add New User
                    </h3>
                    <p className="text-xs text-[#5B6470] mt-0.5">
                      HR may create employee or leader accounts
                    </p>
                  </div>
                  <button
                    onClick={() => setShowAddUserDrawer(false)}
                    className="p-1.5 rounded-lg text-[#5B6470] hover:bg-[#E8DCC4]/40 transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <form onSubmit={handleAddUserSubmit} className="mt-5 space-y-4">
                  {addUserError && (
                    <div className="p-3 bg-[#FBE0DD] border border-[#C62828]/40 rounded-xl text-xs text-[#C62828] font-medium">
                      {addUserError}
                    </div>
                  )}

                  {addUserSuccess && (
                    <div className="p-3 bg-[#DDF0DF] border border-[#2E7D32]/40 rounded-xl text-xs text-[#2E7D32] font-medium">
                      {addUserSuccess}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-[#5B6470] uppercase mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={newUserData.name}
                      onChange={(e) =>
                        setNewUserData({ ...newUserData, name: e.target.value })
                      }
                      placeholder="e.g. Anand Sharma"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E8DCC4] rounded-xl focus:outline-none focus:border-[#B4531C] text-[#1F2933]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#5B6470] uppercase mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={newUserData.email}
                      onChange={(e) =>
                        setNewUserData({ ...newUserData, email: e.target.value })
                      }
                      placeholder="e.g. anand@payroll.com"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E8DCC4] rounded-xl focus:outline-none focus:border-[#B4531C] text-[#1F2933]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#5B6470] uppercase mb-1">
                      Initial Password *
                    </label>
                    <input
                      type="password"
                      required
                      value={newUserData.password}
                      onChange={(e) =>
                        setNewUserData({ ...newUserData, password: e.target.value })
                      }
                      placeholder="At least 6 characters"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E8DCC4] rounded-xl focus:outline-none focus:border-[#B4531C] text-[#1F2933]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#5B6470] uppercase mb-1">
                      Role *
                    </label>
                    <CustomSelect
                      value={newUserData.role}
                      onChange={(val) =>
                        setNewUserData({ ...newUserData, role: val })
                      }
                      options={[
                        { value: 'employee', label: 'Employee' },
                        { value: 'leader', label: 'Team Leader' },
                      ]}
                    />
                    <p className="text-[11px] text-[#5B6470] mt-1">
                      HR may only create employee or leader accounts.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#5B6470] uppercase mb-1">
                      Team {newUserData.role === 'leader' ? '*' : '(Optional)'}
                    </label>
                    <CustomSelect
                      value={newUserData.team_id}
                      onChange={(val) =>
                        setNewUserData({ ...newUserData, team_id: val })
                      }
                      options={[
                        { value: '', label: '-- Select Team --' },
                        ...teams.map((t) => ({
                          value: String(t.team_id),
                          label: t.team_name,
                        })),
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#5B6470] uppercase mb-1">
                      Department (Optional)
                    </label>
                    <CustomSelect
                      value={newUserData.department_id}
                      onChange={(e) => {
                        let val = e;
                        if (e && e.target && e.target.value !== undefined) {
                          val = e.target.value;
                        }
                        setNewUserData({ ...newUserData, department_id: val });
                      }}
                      options={[
                        { value: '', label: '-- Select Department --' },
                        ...departments.map((d) => ({
                          value: String(d.department_id),
                          label: d.department_name,
                        })),
                      ]}
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={addUserLoading}
                      className="w-full py-2.5 px-4 bg-[#B4531C] hover:bg-[#974214] text-white font-semibold rounded-xl transition-colors duration-150 shadow-xs disabled:opacity-60 cursor-pointer"
                    >
                      {addUserLoading ? 'Creating User...' : 'Create Account'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="pt-4 border-t border-[#E8DCC4] text-center text-xs text-[#5B6470]">
                A profile row in Employee will be initialized automatically.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
