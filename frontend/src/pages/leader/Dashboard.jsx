import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../../api';
import { formatINR, formatDate, formatTime, formatDateRange, getNiceTicks, formatCompactINR } from '../../utils/formatters';

function getInitials(name) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function Dashboard() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [me, setMe] = useState(null);
  const [summary, setSummary] = useState(null);
  const [roster, setRoster] = useState([]);
  const [pendingLeaves, setPendingLeaves] = useState([]);

  // Confirm state for leave action: { leave_id, action }
  const [confirmLeave, setConfirmLeave] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Chart hover/focus states for tooltips
  const [hoveredBar, setHoveredBar] = useState(null);
  const [hoveredPoint, setHoveredPoint] = useState(null);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [meRes, summaryRes, rosterRes, leaveRes] = await Promise.all([
        apiFetch('/employees/me'),
        apiFetch('/projects/team-summary'),
        apiFetch('/attendance/roster'),
        apiFetch('/leave?status=pending'),
      ]);

      setMe(meRes?.data || null);
      setSummary(summaryRes?.data || null);
      setRoster(Array.isArray(rosterRes?.data) ? rosterRes.data : []);

      const rawLeaves = Array.isArray(leaveRes?.data) ? leaveRes.data : [];
      // Exclude leader's own leave requests
      const myEmployeeId = meRes?.data?.employee_id;
      const teamLeaves = rawLeaves.filter(
        (l) => l.employee_id !== myEmployeeId && l.status === 'pending'
      );
      setPendingLeaves(teamLeaves);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
      setError(err.message || 'Could not load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleLeaveDecision = async (leaveId, status) => {
    try {
      setActionLoading(true);
      setActionError(null);
      await apiFetch(`/leaves/${leaveId}`, {
        method: 'PATCH',
        body: { status },
      });
      // Remove decided leave from list
      setPendingLeaves((prev) => prev.filter((l) => l.leave_id !== leaveId));
      setConfirmLeave(null);
    } catch (err) {
      console.error('Failed to update leave:', err);
      setActionError(err.message || `Failed to ${status} leave`);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-20 w-80 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
        <div className="h-24 w-full bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="h-64 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
          <div className="h-64 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
          <div className="h-64 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
          <div className="h-64 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12">
        <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
        <button
          onClick={fetchDashboardData}
          className="px-5 py-2.5 bg-[#B4531C] hover:bg-[#974214] text-white font-medium rounded-xl transition-colors duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  // Derived Greeting Info
  const firstName = me?.full_name ? me.full_name.split(' ')[0] : 'Leader';
  const todayObj = new Date();
  const todayIso = todayObj.toISOString().split('T')[0];
  const todayFormatted = formatDate(todayIso, 'full');
  const teamDept = `${me?.team_name || 'Team'} - ${me?.department_name || 'Department'}`;

  const waitingCount = roster.filter((r) => r.status === 'logged_in').length;
  const markedTodayCount = roster.filter((r) =>
    ['present', 'absent', 'half-day', 'leave'].includes(r.status)
  ).length;

  const waitingEmployees = roster.filter((r) => r.status === 'logged_in');

  // Chart data preparation
  const monthlyReversed = summary?.monthly ? [...summary.monthly].reverse() : [];
  const assignedBudget = Number(summary?.assigned_budget || 0);
  const usedAmount = Number(summary?.used || 0);
  const leftAmount = Math.max(0, assignedBudget - usedAmount);
  const usedPct = assignedBudget > 0 ? Math.min(100, Math.round((usedAmount / assignedBudget) * 100)) : 0;

  // Donut chart calculations
  const donutR = 48;
  const donutCirc = 2 * Math.PI * donutR;
  const donutFilled = (usedPct / 100) * donutCirc;

  // Layout constants for charts
  const plotLeft = 48;
  const plotWidth = 260;
  const plotHeight = 110;
  const baselineY = 132;

  // Bar chart calculations
  const maxGross = Math.max(...monthlyReversed.map((m) => Number(m.gross_total || 0)), 0);
  const grossTicksObj = getNiceTicks(maxGross, 4);

  // Area chart calculations
  const maxNet = Math.max(...monthlyReversed.map((m) => Number(m.net_total || 0)), 0);
  const netTicksObj = getNiceTicks(maxNet, 4);

  const areaChartPoints =
    monthlyReversed.length === 0
      ? []
      : monthlyReversed.length === 1
      ? [
          {
            x: plotLeft + plotWidth / 2,
            y:
              baselineY -
              (Number(monthlyReversed[0].net_total || 0) / (netTicksObj.niceMax || 1)) * plotHeight,
            monthName: MONTH_SHORT[(monthlyReversed[0].month || 1) - 1],
            year: monthlyReversed[0].year,
            amount: monthlyReversed[0].net_total,
          },
        ]
      : monthlyReversed.map((m, idx) => {
          const stepX = plotWidth / (monthlyReversed.length - 1);
          const x = plotLeft + idx * stepX;
          const val = Number(m.net_total || 0);
          const y = baselineY - (val / (netTicksObj.niceMax || 1)) * plotHeight;
          return {
            x,
            y,
            monthName: MONTH_SHORT[(m.month || 1) - 1],
            year: m.year,
            amount: m.net_total,
          };
        });

  const latestMonthObj = summary?.latest_month;
  const latestMonthName = latestMonthObj?.month ? MONTH_FULL[latestMonthObj.month - 1] : 'Current Month';
  const latestYear = latestMonthObj?.year || todayObj.getFullYear();

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Greeting Row */}
      <div>
        <span className="text-xs font-medium text-[#5B6470] tracking-wide block">
          {todayFormatted} · {teamDept}
        </span>
        <h1 className="text-3xl font-bold text-[#1F2933] tracking-tight mt-1">
          Good morning, {firstName}
        </h1>
        <p className="text-sm text-[#5B6470] mt-1 font-normal">
          You are the team leader. {waitingCount} waiting for your confirmation, {markedTodayCount} marked today.
        </p>
      </div>

      {/* 2. Project Row */}
      <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs">
        <span className="text-xs font-medium text-[#5B6470] block">
          Project assigned by admin
        </span>
        {summary?.project_id ? (
          <h2 className="text-xl font-bold text-[#1F2933] mt-0.5">
            {summary.project_name}
          </h2>
        ) : (
          <div className="mt-2 text-sm text-[#5B6470]">
            No project assigned yet. Your admin will assign one.
          </div>
        )}
      </div>

      {/* 3. Three Metrics Cards */}
      {summary?.project_id ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Assigned budget */}
          <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider block">
                Assigned budget
              </span>
              <div className="text-2xl font-bold text-[#1F2933] mt-1">
                {formatINR(assignedBudget)}
              </div>
            </div>

            {/* Donut chart */}
            <div className="my-3 flex justify-center">
              <svg width="128" height="128" viewBox="0 0 120 120" className="overflow-visible">
                {/* Remainder circle (Peach flat fill) */}
                <circle
                  cx="60"
                  cy="60"
                  r={donutR}
                  fill="none"
                  stroke="#F0C7A5"
                  strokeWidth="14"
                />
                {/* Active circle (Terracotta) */}
                <circle
                  cx="60"
                  cy="60"
                  r={donutR}
                  fill="none"
                  stroke="#B4531C"
                  strokeWidth="14"
                  strokeDasharray={`${donutFilled} ${donutCirc}`}
                  strokeDashoffset="0"
                  transform="rotate(-90 60 60)"
                  strokeLinecap="round"
                  className="transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                />
                <text
                  x="60"
                  y="66"
                  textAnchor="middle"
                  className="text-lg font-bold fill-[#1F2933]"
                >
                  {usedPct}%
                </text>
              </svg>
            </div>

            <div className="text-xs text-[#5B6470] text-center pt-2 border-t border-[#E8DCC4]/50">
              Used {formatINR(usedAmount)} · Left {formatINR(leftAmount)}
            </div>
          </div>

          {/* Card 2: Payroll spent on this project */}
          <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider block">
                Payroll spent on this project
              </span>
              <div className="text-2xl font-bold text-[#1F2933] mt-1">
                {formatINR(usedAmount)}
              </div>
            </div>

            {/* Bar chart with Y-Axis */}
            <div className="my-2 w-full flex justify-center">
              <svg
                width="100%"
                height="150"
                viewBox="0 0 320 160"
                preserveAspectRatio="xMidYMid meet"
                className="overflow-visible max-w-[340px]"
              >
                {/* Axis caption */}
                <text x={plotLeft} y="13" className="text-[10px] font-medium fill-[#5B6470]">
                  Amount in Rs
                </text>

                {/* Horizontal gridlines & Y-axis labels */}
                <g className="transition-opacity duration-300">
                  {grossTicksObj.ticks.map((tickVal) => {
                    const yPos = baselineY - (tickVal / (grossTicksObj.niceMax || 1)) * plotHeight;
                    return (
                      <g key={tickVal}>
                        <line
                          x1={plotLeft}
                          y1={yPos}
                          x2={plotLeft + plotWidth}
                          y2={yPos}
                          stroke="#E8DCC4"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                          opacity="0.8"
                        />
                        <text
                          x={plotLeft - 6}
                          y={yPos + 3.5}
                          textAnchor="end"
                          className="text-[11px] font-medium fill-[#5B6470]"
                        >
                          {formatCompactINR(tickVal)}
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* Bars */}
                {monthlyReversed.map((m, idx) => {
                  const n = monthlyReversed.length || 1;
                  const stepX = plotWidth / n;
                  const barWidth = Math.min(22, stepX * 0.55);
                  const centerX = plotLeft + idx * stepX + stepX / 2;
                  const barX = centerX - barWidth / 2;
                  const val = Number(m.gross_total || 0);
                  const barH = grossTicksObj.niceMax > 0 ? (val / grossTicksObj.niceMax) * plotHeight : 0;
                  const barY = baselineY - barH;
                  const mLabel = MONTH_SHORT[(m.month || 1) - 1];
                  const isHovered = hoveredBar?.idx === idx;

                  return (
                    <g key={`${m.year}-${m.month}`}>
                      <rect
                        x={barX}
                        y={barY}
                        width={barWidth}
                        height={Math.max(2, barH)}
                        rx="3"
                        fill={isHovered ? '#9A4213' : '#B4531C'}
                        tabIndex="0"
                        role="img"
                        aria-label={`${mLabel} ${m.year}: Rs ${Number(m.gross_total || 0).toLocaleString('en-IN')}`}
                        onMouseEnter={() =>
                          setHoveredBar({
                            idx,
                            x: centerX,
                            y: barY,
                            monthName: mLabel,
                            year: m.year,
                            amount: m.gross_total,
                          })
                        }
                        onMouseLeave={() => setHoveredBar(null)}
                        onFocus={() =>
                          setHoveredBar({
                            idx,
                            x: centerX,
                            y: barY,
                            monthName: mLabel,
                            year: m.year,
                            amount: m.gross_total,
                          })
                        }
                        onBlur={() => setHoveredBar(null)}
                        className="cursor-pointer transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus:outline-none"
                      />
                      <text
                        x={centerX}
                        y={baselineY + 16}
                        textAnchor="middle"
                        className="text-[11px] font-medium fill-[#5B6470]"
                      >
                        {mLabel}
                      </text>
                    </g>
                  );
                })}

                {/* Tooltip on bar hover/focus */}
                {hoveredBar && (
                  <g className="transition-opacity duration-200 pointer-events-none">
                    <rect
                      x={Math.max(plotLeft, Math.min(320 - 12 - 150, hoveredBar.x - 75))}
                      y={Math.max(2, hoveredBar.y - 24)}
                      width="150"
                      height="20"
                      rx="4"
                      fill="#2F3A45"
                    />
                    <text
                      x={Math.max(plotLeft, Math.min(320 - 12 - 150, hoveredBar.x - 75)) + 75}
                      y={Math.max(2, hoveredBar.y - 24) + 14}
                      textAnchor="middle"
                      className="text-[10px] font-medium fill-white"
                    >
                      {hoveredBar.monthName} {hoveredBar.year}: Rs {Number(hoveredBar.amount || 0).toLocaleString('en-IN')}
                    </text>
                  </g>
                )}
              </svg>
            </div>

            <div className="text-xs text-[#5B6470] pt-2 border-t border-[#E8DCC4]/50">
              Gross pay per month, last 6 months
            </div>
          </div>

          {/* Card 3: Team net pay */}
          <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider block">
                Team net pay
              </span>
              <div className="text-2xl font-bold text-[#1F2933] mt-1">
                {formatINR(latestMonthObj?.net_pay_total || 0)}
              </div>
            </div>

            {/* Area & Line chart with Y-Axis */}
            <div className="my-2 w-full flex justify-center">
              <svg
                width="100%"
                height="150"
                viewBox="0 0 320 160"
                preserveAspectRatio="xMidYMid meet"
                className="overflow-visible max-w-[340px]"
              >
                {/* Axis caption */}
                <text x={plotLeft} y="13" className="text-[10px] font-medium fill-[#5B6470]">
                  Amount in Rs
                </text>

                {/* Horizontal gridlines & Y-axis labels */}
                <g className="transition-opacity duration-300">
                  {netTicksObj.ticks.map((tickVal) => {
                    const yPos = baselineY - (tickVal / (netTicksObj.niceMax || 1)) * plotHeight;
                    return (
                      <g key={tickVal}>
                        <line
                          x1={plotLeft}
                          y1={yPos}
                          x2={plotLeft + plotWidth}
                          y2={yPos}
                          stroke="#E8DCC4"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                          opacity="0.8"
                        />
                        <text
                          x={plotLeft - 6}
                          y={yPos + 3.5}
                          textAnchor="end"
                          className="text-[11px] font-medium fill-[#5B6470]"
                        >
                          {formatCompactINR(tickVal)}
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* Area & Line */}
                {areaChartPoints.length > 0 && (
                  <>
                    {/* Flat peach fill under line (No gradient) */}
                    {areaChartPoints.length > 1 ? (
                      <path
                        d={`M ${areaChartPoints[0].x} ${baselineY} L ${areaChartPoints
                          .map((p) => `${p.x} ${p.y}`)
                          .join(' ')} L ${areaChartPoints[areaChartPoints.length - 1].x} ${baselineY} Z`}
                        fill="#F0C7A5"
                        opacity="0.9"
                        className="transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      />
                    ) : null}

                    {/* Terracotta line */}
                    {areaChartPoints.length > 1 ? (
                      <path
                        d={`M ${areaChartPoints[0].x} ${areaChartPoints[0].y} ${areaChartPoints
                          .slice(1)
                          .map((p) => `L ${p.x} ${p.y}`)
                          .join(' ')}`}
                        fill="none"
                        stroke="#B4531C"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      />
                    ) : null}

                    {/* Data point dots & Month labels */}
                    {areaChartPoints.map((p, idx) => {
                      const isHovered = hoveredPoint?.idx === idx;
                      return (
                        <g key={idx}>
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={isHovered ? 5.5 : 4}
                            fill="#FFFDF8"
                            stroke="#B4531C"
                            strokeWidth={isHovered ? 3 : 2}
                            tabIndex="0"
                            role="img"
                            aria-label={`${p.monthName} ${p.year}: Rs ${Number(p.amount || 0).toLocaleString('en-IN')}`}
                            onMouseEnter={() =>
                              setHoveredPoint({
                                idx,
                                x: p.x,
                                y: p.y,
                                monthName: p.monthName,
                                year: p.year,
                                amount: p.amount,
                              })
                            }
                            onMouseLeave={() => setHoveredPoint(null)}
                            onFocus={() =>
                              setHoveredPoint({
                                idx,
                                x: p.x,
                                y: p.y,
                                monthName: p.monthName,
                                year: p.year,
                                amount: p.amount,
                              })
                            }
                            onBlur={() => setHoveredPoint(null)}
                            className="cursor-pointer transition-all duration-200 outline-none"
                          />
                          <text
                            x={p.x}
                            y={baselineY + 16}
                            textAnchor="middle"
                            className="text-[11px] font-medium fill-[#5B6470]"
                          >
                            {p.monthName}
                          </text>
                        </g>
                      );
                    })}

                    {/* Tooltip on point hover/focus */}
                    {hoveredPoint && (
                      <g className="transition-opacity duration-200 pointer-events-none">
                        <rect
                          x={Math.max(plotLeft, Math.min(320 - 12 - 150, hoveredPoint.x - 75))}
                          y={Math.max(2, hoveredPoint.y - 24)}
                          width="150"
                          height="20"
                          rx="4"
                          fill="#2F3A45"
                        />
                        <text
                          x={Math.max(plotLeft, Math.min(320 - 12 - 150, hoveredPoint.x - 75)) + 75}
                          y={Math.max(2, hoveredPoint.y - 24) + 14}
                          textAnchor="middle"
                          className="text-[10px] font-medium fill-white"
                        >
                          {hoveredPoint.monthName} {hoveredPoint.year}: Rs {Number(hoveredPoint.amount || 0).toLocaleString('en-IN')}
                        </text>
                      </g>
                    )}
                  </>
                )}
              </svg>
            </div>

            <div className="text-xs text-[#5B6470] pt-2 border-t border-[#E8DCC4]/50">
              {latestMonthName} {latestYear}, net pay per month
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-10 text-center text-[#5B6470] shadow-xs">
          No project assigned yet. Your admin will assign one.
        </div>
      )}

      {/* 4. Bottom Row: Exactly Two Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Card: Waiting for confirmation */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#E8DCC4]">
              <h3 className="text-base font-bold text-[#1F2933]">
                Waiting for confirmation
              </h3>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#FFF9F5] border border-dashed border-[#B4531C] text-[#B4531C]">
                {waitingEmployees.length} pending
              </span>
            </div>

            {waitingEmployees.length === 0 ? (
              <p className="text-xs text-[#5B6470] py-8 text-center">
                No employees currently waiting for attendance confirmation.
              </p>
            ) : (
              <div className="divide-y divide-[#E8DCC4]/60">
                {waitingEmployees.map((emp) => (
                  <div
                    key={emp.employee_id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-[#FBEADB] text-[#B4531C] font-semibold text-xs flex items-center justify-center flex-shrink-0">
                        {getInitials(emp.full_name)}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[#1F2933]">
                          {emp.full_name}
                        </div>
                        <div className="text-xs text-[#5B6470]">
                          Checked in {emp.logged_in_at ? formatTime(emp.logged_in_at) : '—'}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => navigate('/leader/presentee')}
                      className="px-4 py-1.5 bg-[#B4531C] hover:bg-[#974214] text-white text-xs font-semibold rounded-lg transition-colors duration-150"
                    >
                      Mark
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Card: Pending leave requests */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#E8DCC4]">
              <h3 className="text-base font-bold text-[#1F2933]">
                Pending leave requests
              </h3>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#FBEADB] text-[#B4531C]">
                {pendingLeaves.length} pending
              </span>
            </div>

            {actionError && (
              <div className="text-xs text-[#C62828] font-medium p-2 bg-[#FBE0DD]/50 rounded-lg mt-2">
                {actionError}
              </div>
            )}

            {pendingLeaves.length === 0 ? (
              <p className="text-xs text-[#5B6470] py-8 text-center">
                No pending leave requests from your team.
              </p>
            ) : (
              <div className="divide-y divide-[#E8DCC4]/60">
                {pendingLeaves.map((leave) => {
                  const isConfirming = confirmLeave?.leave_id === leave.leave_id;
                  const dayTypeLabel = leave.day_type === 'half' ? '0.5 day' : '1 day';
                  return (
                    <div
                      key={leave.leave_id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-[#DDF0DF] text-[#2E7D32] font-semibold text-xs flex items-center justify-center flex-shrink-0">
                          {getInitials(leave.employee_name)}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-[#1F2933]">
                            {leave.employee_name}
                          </div>
                          <div className="text-xs text-[#5B6470]">
                            <span className="capitalize">{leave.leave_type}</span> ({dayTypeLabel}) : {formatDateRange(leave.start_date, leave.end_date)}
                          </div>
                        </div>
                      </div>

                      {/* Decision buttons with inline confirm */}
                      <div>
                        {isConfirming ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-[#1F2933]">
                              {confirmLeave.action === 'approved' ? 'Approve?' : 'Reject?'}
                            </span>
                            <button
                              disabled={actionLoading}
                              onClick={() => handleLeaveDecision(leave.leave_id, confirmLeave.action)}
                              className="px-2.5 py-1 bg-[#B4531C] text-white text-xs font-semibold rounded hover:bg-[#974214] transition-colors"
                            >
                              Yes
                            </button>
                            <button
                              disabled={actionLoading}
                              onClick={() => {
                                setConfirmLeave(null);
                                setActionError(null);
                              }}
                              className="px-2.5 py-1 border border-[#E8DCC4] text-[#5B6470] text-xs font-medium rounded hover:bg-black/5 transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                setConfirmLeave({ leave_id: leave.leave_id, action: 'approved' });
                                setActionError(null);
                              }}
                              className="px-3 py-1 bg-[#B4531C] hover:bg-[#974214] text-white text-xs font-semibold rounded-lg transition-colors duration-150"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => {
                                setConfirmLeave({ leave_id: leave.leave_id, action: 'rejected' });
                                setActionError(null);
                              }}
                              className="px-3 py-1 border border-[#B4531C] text-[#B4531C] hover:bg-[#FFF9F5] text-xs font-semibold rounded-lg transition-colors duration-150"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
