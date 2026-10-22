import React, { useState, useEffect, useRef } from 'react';
import { apiFetch } from '../../api';
import ConcentricLeaveGauge from '../../components/ConcentricLeaveGauge';
import { getNiceTicks } from '../../utils/formatters';

// In-memory 60-second client cache
let insightCache = {
  data: null,
  timestamp: 0,
};

export function _resetInsightCacheForTesting() {
  insightCache = { data: null, timestamp: 0 };
}

/**
 * Animated counter component for numeric values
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
      const ease = 1 - Math.pow(1 - progress, 3);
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

export default function HRInsight() {
  const [data, setData] = useState(insightCache.data);
  const [loading, setLoading] = useState(!insightCache.data);
  const [refreshing, setRefreshing] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showAllMissing, setShowAllMissing] = useState(false);
  const [showAllRepeatLate, setShowAllRepeatLate] = useState(false);

  // Tooltip hover state for weekly chart
  const [hoveredWeekDay, setHoveredWeekDay] = useState(null);

  const fetchAiInsights = async () => {
    try {
      setAiLoading(true);
      const aiRes = await apiFetch('/hr/attendance-insight/ai');
      if (aiRes?.data?.insights) {
        setData((prev) => {
          if (!prev) {
            return prev;
          }
          const updated = {
            ...prev,
            insights: aiRes.data.insights,
            insights_source: aiRes.data.insights_source,
          };
          insightCache = {
            data: updated,
            timestamp: Date.now(),
          };
          return updated;
        });
      }
    } catch (aiErr) {
      console.warn('Failed to load AI Attendance Insights, keeping rules:', aiErr);
    } finally {
      setAiLoading(false);
    }
  };

  const fetchInsight = async (forceRefresh = false) => {
    const now = Date.now();
    // Use client cache if within 60s and not forcing refresh
    if (!forceRefresh && insightCache.data && now - insightCache.timestamp < 60000) {
      setData(insightCache.data);
      setLoading(false);
      if (insightCache.data.insights_source === 'rules') {
        fetchAiInsights();
      }
      return;
    }

    try {
      if (forceRefresh) {
        setRefreshing(true);
      } else if (!insightCache.data) {
        setLoading(true);
      }
      setError(null);

      const res = await apiFetch('/hr/attendance-insight');
      if (res?.data) {
        insightCache = {
          data: res.data,
          timestamp: Date.now(),
        };
        setData(res.data);
        setLoading(false);
        fetchAiInsights();
      } else {
        throw new Error('No attendance insight data received');
      }
    } catch (err) {
      console.error('Failed to load AI Attendance Insight:', err);
      setError(err.message || 'Failed to load attendance insight. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchInsight(false);
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col gap-4 select-none pb-0">
        <div className="h-16 w-full bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
        <div className="h-40 bg-[#F6EEDB] border border-[#E8DCC4] rounded-[20px] animate-skeleton" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <div className="h-64 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
          <div className="h-64 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <div className="h-64 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
          <div className="h-64 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
        </div>
        <div className="h-44 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-xs">
        <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
        <button
          onClick={() => fetchInsight(true)}
          className="px-5 py-2.5 bg-[#B4531C] hover:bg-[#974214] text-white font-semibold rounded-xl active:scale-[0.98] transition-all duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  // 1. Cards
  const cards = data?.cards || {};
  const overallPct = Number(cards.overall_attendance_percent ?? 0);
  const lastOverallPct = Number(cards.last_month_overall_attendance_percent ?? 0);
  const diffOverall = overallPct - lastOverallPct;

  const presentToday = Number(cards.present_today ?? 0);
  const expectedToday = Number(cards.expected_today ?? 0);
  const presentPctOfExpected = expectedToday > 0 ? Math.round((presentToday / expectedToday) * 100) : 0;

  const onLeaveThisMonth = Number(cards.on_leave_this_month ?? 0);
  const onLeaveLastMonth = Number(cards.on_leave_last_month ?? 0);

  const lateTodayCount = Number(cards.late_today_count ?? 0);

  // 2. Weekly Pattern Chart Math
  const weeklyPattern = data?.weekly_pattern || [];
  const isWeeklyEmpty =
    weeklyPattern.length === 0 ||
    weeklyPattern.every(
      (d) => Number(d.present || 0) === 0 && Number(d.absent || 0) === 0 && Number(d.late || 0) === 0
    );
  const maxWeeklyVal = Math.max(
    ...weeklyPattern.map((d) => Math.max(Number(d.present || 0), Number(d.absent || 0), Number(d.late || 0))),
    10
  );
  const { niceMax: weeklyNiceMax, ticks: weeklyTicks } = getNiceTicks(maxWeeklyVal, 4);

  // 3. Irregularities
  const irregularities = data?.irregularities || {};
  const repeatLateList = irregularities.repeat_late || [];
  const missingCheckout = irregularities.missing_checkout || { count: 0, names: [] };
  const absenceClusters = irregularities.absence_cluster || [];
  const hasIrregularities =
    repeatLateList.length > 0 || (missingCheckout.count > 0 && missingCheckout.names?.length > 0) || absenceClusters.length > 0;

  let repeatLateLabel = '';
  if (repeatLateList.length === 1) {
    repeatLateLabel = '1 employee';
  } else {
    repeatLateLabel = `${repeatLateList.length} employees`;
  }

  let displayedRepeatLateList = [];
  let extraRepeatLateCount = 0;
  if (showAllRepeatLate) {
    displayedRepeatLateList = repeatLateList;
  } else {
    if (repeatLateList.length > 5) {
      displayedRepeatLateList = repeatLateList.slice(0, 5);
      extraRepeatLateCount = repeatLateList.length - 5;
    } else {
      displayedRepeatLateList = repeatLateList;
    }
  }

  let toggleRepeatLateLabel = 'Show less';
  if (!showAllRepeatLate) {
    toggleRepeatLateLabel = `+${extraRepeatLateCount} more`;
  }

  let missingCheckoutDateStr = '';
  if (missingCheckout.date) {
    const parts = String(missingCheckout.date).split('T')[0].split('-');
    if (parts.length === 3) {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mIdx = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const mName = months[mIdx] || '';
      missingCheckoutDateStr = ' on ' + day + ' ' + mName;
    }
  }

  const rawMissingNames = missingCheckout.names || [];
  const allMissingNames = rawMissingNames.map((item) => {
    if (typeof item === 'object' && item !== null) {
      const name = item.full_name || item.name || 'Employee';
      return item.team_name ? `${name} (${item.team_name})` : name;
    }
    return item;
  });
  let displayedMissingNames = [];
  let extraMissingCount = 0;
  if (showAllMissing) {
    displayedMissingNames = allMissingNames;
  } else {
    if (allMissingNames.length > 6) {
      displayedMissingNames = allMissingNames.slice(0, 6);
      extraMissingCount = allMissingNames.length - 6;
    } else {
      displayedMissingNames = allMissingNames;
    }
  }

  let missingNamesText = 'None';
  if (displayedMissingNames.length > 0) {
    missingNamesText = displayedMissingNames.join(', ');
    if (extraMissingCount > 0) {
      missingNamesText = missingNamesText + ' (+' + extraMissingCount + ' more)';
    }
  }

  let toggleMissingLabel = 'Show all';
  if (showAllMissing) {
    toggleMissingLabel = 'Show less';
  }

  // 4. Leave by Type
  const leaveByType = data?.leave_by_type || [];
  const totalLeaveDays = leaveByType.reduce((sum, d) => sum + Number(d.days || 0), 0);
  const largestLeaveType = [...leaveByType].sort((a, b) => b.days - a.days)[0];
  let leaveTakeaway = 'No leave recorded this month';
  if (totalLeaveDays > 0 && largestLeaveType) {
    leaveTakeaway = `${largestLeaveType.leave_type.charAt(0).toUpperCase() + largestLeaveType.leave_type.slice(1)} leave is ${Math.round(
      (largestLeaveType.days / totalLeaveDays) * 100
    )}% of this month's leave days`;
  }

  // 5. On-Time / Late by Team
  const teamPunctuality = data?.on_time_late_by_team || [];
  let bestTeam = null;
  let bestTeamPct = 0;
  teamPunctuality.forEach((t) => {
    if (t.team_id !== null && t.team_id !== undefined) {
      const tot = (Number(t.on_time) || 0) + (Number(t.late) || 0);
      let pct = 0;
      if (tot > 0) {
        pct = (Number(t.on_time) / tot) * 100;
      }
      if (pct >= bestTeamPct) {
        bestTeamPct = pct;
        bestTeam = t;
      }
    }
  });
  let punctualityTakeaway = 'No team punctuality records available';
  if (bestTeam && teamPunctuality.length > 0) {
    punctualityTakeaway = `${bestTeam.team_name} has the highest on-time rate at ${Math.round(bestTeamPct)}%`;
  }

  // 6. Insights
  const insightsList = data?.insights || [];
  const insightsSource = data?.insights_source || 'fallback';

  let badgeLabel = 'Deterministic Engine';
  if (aiLoading) {
    badgeLabel = 'Analyzing...';
  } else if (insightsSource === 'gemini') {
    badgeLabel = 'Gemini AI';
  }

  let footerText = 'Automatic summary from the numbers above.';
  if (aiLoading) {
    footerText = 'Generating deep insights with Gemini AI...';
  } else if (insightsSource === 'gemini') {
    footerText = 'Written by Gemini from the numbers above. It never judges a person.';
  }

  let insightCardsContent = null;
  if (aiLoading) {
    insightCardsContent = (
      <>
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="p-4 rounded-xl bg-white/70 border border-[#E8DCC4]/70 flex flex-col justify-between h-28 animate-pulse"
          >
            <div>
              <div className="h-3.5 bg-[#E8DCC4]/60 rounded w-2/3 mb-2.5" />
              <div className="h-2.5 bg-[#E8DCC4]/40 rounded w-full mb-1.5" />
              <div className="h-2.5 bg-[#E8DCC4]/40 rounded w-4/5" />
            </div>
            <div className="h-2 bg-[#E8DCC4]/30 rounded w-1/3 mt-3" />
          </div>
        ))}
      </>
    );
  } else {
    insightCardsContent = (
      <>
        {insightsList.map((ins, idx) => (
          <div
            key={idx}
            className="p-4 rounded-xl bg-white/70 border border-[#E8DCC4]/70 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h3 className="text-xs font-bold text-[#1F2933] truncate">
                  {ins.title}
                </h3>
                <span className="bg-[#F0C7A5]/30 text-[#B4531C] px-1.5 py-0.5 rounded text-[10px] font-bold flex-shrink-0">
                  Pattern
                </span>
              </div>
              <p className="text-xs text-[#5B6470] leading-relaxed">
                {ins.text}
              </p>
            </div>
          </div>
        ))}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4 select-none pb-0">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-1 border-b border-[#E8DCC4]/60">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2933]">
            AI Attendance Insight
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[#5B6470] mt-0.5">
            Automated attendance patterns and AI analysis
          </p>
        </div>

        <button
          onClick={() => fetchInsight(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-[#FFFBF1] border border-[#E8DCC4] text-[#1F2933] hover:border-[#B4531C] active:scale-[0.98] transition-all duration-150 shadow-xs cursor-pointer disabled:opacity-60"
        >
          <svg
            className={`w-4 h-4 text-[#B4531C] ${refreshing ? 'animate-spin' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth="2"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* Row 1: Bordered Overview Panel with 4 Stat Cards */}
      <div className="bg-[#F6EEDB] border border-[#E8DCC4] rounded-[20px] p-4 sm:p-5 shadow-xs">
        <div className="text-xs font-bold text-[#5B6470] uppercase tracking-wider mb-3">
          Overview
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {/* Card 1: Overall attendance */}
          <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                <span>Overall attendance</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    diffOverall >= 0 ? 'bg-[#DDF0DF] text-[#2E7D32]' : 'bg-[#FBE0DD] text-[#C62828]'
                  }`}
                >
                  {diffOverall >= 0 ? `+${diffOverall.toFixed(1)}%` : `${diffOverall.toFixed(1)}%`}
                </span>
              </div>
              <div className="text-[44px] leading-tight font-bold text-[#1F2933] my-1">
                <AnimatedCounter value={overallPct} />%
              </div>
            </div>
            <div className="mt-auto pt-2 text-xs text-[#5B6470]">
              vs {lastOverallPct}% last month
            </div>
          </div>

          {/* Card 2: Present today */}
          <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
            <div>
              <div className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                Present today
              </div>
              <div className="text-[44px] leading-tight font-bold text-[#1F2933] my-1">
                <AnimatedCounter value={presentToday} />
                <span className="text-2xl text-[#5B6470] font-normal"> / {expectedToday}</span>
              </div>
            </div>
            <div className="mt-auto pt-2 text-xs text-[#5B6470]">
              Confirmed present. Logged-in people waiting for confirmation are not counted.
            </div>
          </div>

          {/* Card 3: On leave */}
          <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
            <div>
              <div className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                On leave
              </div>
              <div className="text-[44px] leading-tight font-bold text-[#1F2933] my-1">
                <AnimatedCounter value={onLeaveThisMonth} />
                <span className="text-xl text-[#5B6470] font-normal"> days</span>
              </div>
            </div>
            <div className="mt-auto pt-2 text-xs text-[#5B6470]">
              vs {onLeaveLastMonth} days last month
            </div>
          </div>

          {/* Card 4: Late arrivals today */}
          <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
            <div>
              <div className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                Late arrivals today
              </div>
              <div className="text-[44px] leading-tight font-bold text-[#1F2933] my-1">
                <AnimatedCounter value={lateTodayCount} />
              </div>
            </div>
            <div className="mt-auto pt-2 text-xs text-[#5B6470]">
              Logged in after 10:00 AM
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Weekly attendance pattern & Detected irregularities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Card 1: Weekly attendance pattern */}
        <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-[#1F2933]">
                Weekly attendance pattern
              </h2>
              {/* Legend */}
              <div className="flex items-center gap-3 text-[11px] font-medium text-[#5B6470]">
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#2F3A45]" />
                  <span>Present</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#C62828]" />
                  <span>Absent</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-1 bg-[#B4531C]" />
                  <span>Late</span>
                </div>
              </div>
            </div>

            {/* SVG Grouped Bars + Late Line */}
            <div className="w-full flex justify-center my-2 relative">
              <svg
                width="100%"
                height="260"
                viewBox="0 0 420 260"
                preserveAspectRatio="xMidYMid meet"
                className="overflow-visible"
              >
                {/* Horizontal gridlines and Y-axis labels */}
                {weeklyTicks.map((tick) => {
                  const y = 220 - (tick / weeklyNiceMax) * 185;
                  return (
                    <g key={tick}>
                      <line
                        x1="35"
                        y1={y}
                        x2="410"
                        y2={y}
                        stroke="#E8DCC4"
                        strokeWidth="1"
                        strokeDasharray={tick === 0 ? 'none' : '2,2'}
                      />
                      <text
                        x="30"
                        y={y + 3.5}
                        textAnchor="end"
                        className="text-[10px] font-medium fill-[#5B6470]"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {/* Grouped Bars per Weekday */}
                {weeklyPattern.map((d, idx) => {
                  const totalDays = weeklyPattern.length || 5;
                  const plotWidth = 375; // 410 - 35
                  const slotWidth = plotWidth / totalDays;
                  const slotX = 35 + idx * slotWidth;
                  const barWidth = 14;
                  const baselineY = 220;

                  const presentH = Math.max(1, (Number(d.present || 0) / weeklyNiceMax) * 185);
                  let absentH = 0;
                  if (Number(d.absent || 0) > 0) {
                    absentH = Math.max(2, (Number(d.absent || 0) / weeklyNiceMax) * 185);
                  }

                  const presentX = slotX + (slotWidth - barWidth * 2 - 4) / 2;
                  const absentX = presentX + barWidth + 4;

                  return (
                    <g
                      key={d.weekday || idx}
                      onMouseEnter={() =>
                        setHoveredWeekDay({
                          ...d,
                          x: slotX + slotWidth / 2,
                          y: baselineY - presentH,
                        })
                      }
                      onMouseLeave={() => setHoveredWeekDay(null)}
                      className="cursor-pointer"
                    >
                      {/* Present Bar */}
                      <rect
                        x={presentX}
                        y={baselineY - presentH}
                        width={barWidth}
                        height={presentH}
                        rx="2"
                        fill="#2F3A45"
                        className="transition-all duration-300"
                      />
                      {/* Absent Bar */}
                      {absentH > 0 && (
                        <rect
                          x={absentX}
                          y={baselineY - absentH}
                          width={barWidth}
                          height={absentH}
                          rx="2"
                          fill="#C62828"
                          className="transition-all duration-300"
                        />
                      )}

                      {/* Weekday Label */}
                      <text
                        x={slotX + slotWidth / 2}
                        y={baselineY + 18}
                        textAnchor="middle"
                        className="text-[11px] font-medium fill-[#5B6470]"
                      >
                        {d.weekday?.slice(0, 3)}
                      </text>
                    </g>
                  );
                })}

                {/* Terracotta Late Line */}
                {weeklyPattern.length > 1 && (() => {
                  const totalDays = weeklyPattern.length;
                  const plotWidth = 375;
                  const slotWidth = plotWidth / totalDays;
                  const baselineY = 220;

                  const points = weeklyPattern.map((d, idx) => {
                    const cx = 35 + idx * slotWidth + slotWidth / 2;
                    const cy = baselineY - (Number(d.late || 0) / weeklyNiceMax) * 185;
                    return { cx, cy, late: Number(d.late || 0) };
                  });

                  const pathD = points.reduce((acc, p, i) => {
                    if (i === 0) {
                      return `${acc} M ${p.cx} ${p.cy}`;
                    }
                    return `${acc} L ${p.cx} ${p.cy}`;
                  }, '');

                  return (
                    <g>
                      <path
                        d={pathD}
                        fill="none"
                        stroke="#B4531C"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {points.map((p, i) => (
                        <circle
                          key={i}
                          cx={p.cx}
                          cy={p.cy}
                          r="3"
                          fill="#FFFBF1"
                          stroke="#B4531C"
                          strokeWidth="2"
                        />
                      ))}
                    </g>
                  );
                })()}

                {/* Tooltip */}
                {hoveredWeekDay && (
                  <g className="pointer-events-none transition-all duration-200">
                    <rect
                      x={Math.max(40, Math.min(260, hoveredWeekDay.x - 75))}
                      y={Math.max(2, hoveredWeekDay.y - 32)}
                      width="150"
                      height="26"
                      rx="4"
                      fill="#2F3A45"
                    />
                    <text
                      x={Math.max(40, Math.min(260, hoveredWeekDay.x - 75)) + 75}
                      y={Math.max(2, hoveredWeekDay.y - 32) + 16}
                      textAnchor="middle"
                      className="text-[10px] font-bold fill-white"
                    >
                      {hoveredWeekDay.weekday}: {hoveredWeekDay.present} P • {hoveredWeekDay.absent} A • {hoveredWeekDay.late} Late
                    </text>
                  </g>
                )}

                {/* Empty State Note for Weekly Chart */}
                {isWeeklyEmpty && (
                  <text
                    x="220"
                    y="130"
                    textAnchor="middle"
                    className="text-xs font-medium fill-[#5B6470]"
                  >
                    No attendance recorded in these weeks
                  </text>
                )}
              </svg>
            </div>
          </div>

          <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 text-xs text-[#5B6470] flex items-center justify-between">
            <span>Monday – Friday regular workweek</span>
            <span className="font-medium text-[#1F2933]">
              {isWeeklyEmpty ? 'No attendance recorded' : 'Peak: Wednesday'}
            </span>
          </div>
        </div>

        {/* Card 2: Detected irregularities */}
        <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-bold text-[#1F2933]">
                  Detected irregularities
                </h2>
                <p className="text-xs text-[#5B6470] mt-0.5">
                  Items HR should review: logins without check-out and repeated late arrivals.
                </p>
              </div>
              <span className="text-[10px] font-bold text-[#B4531C] bg-[#FDE8D7] px-2 py-0.5 rounded-md uppercase">
                Flags
              </span>
            </div>

            {!hasIrregularities ? (
              <div className="py-3 px-3 text-xs text-[#5B6470] bg-white/60 rounded-xl border border-[#E8DCC4]/60">
                <div className="font-semibold text-[#1F2933]">No irregularities this month</div>
                <div className="mt-1 text-[11px] text-[#5B6470]">
                  Repeat late = 3 or more late logins this month
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {/* 1. Missing Checkouts */}
                {missingCheckout.count > 0 && (
                  <div className="p-3 rounded-xl bg-white/70 border-l-4 border-l-[#B7791F] border border-[#E8DCC4]/60">
                    <div className="flex items-center justify-between text-xs font-bold text-[#1F2933]">
                      <span>Missing Check-outs{missingCheckoutDateStr}</span>
                      <span className="text-[#B7791F] font-mono">{missingCheckout.count} instances</span>
                    </div>
                    <div className="text-[11px] text-[#5B6470] mt-1 whitespace-normal break-words">
                      <span>Employees: {missingNamesText}</span>
                      {allMissingNames.length > 6 && (
                        <button
                          type="button"
                          onClick={() => setShowAllMissing(!showAllMissing)}
                          className="ml-2 font-semibold text-[#B4531C] hover:underline cursor-pointer"
                        >
                          {toggleMissingLabel}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* 2. Repeat Late */}
                {repeatLateList.length > 0 && (
                  <div className="p-3 rounded-xl bg-white/70 border-l-4 border-l-[#C62828] border border-[#E8DCC4]/60">
                    <div className="flex items-center justify-between text-xs font-bold text-[#1F2933]">
                      <span>Repeat Late Logins (3+ times)</span>
                      <span className="text-[#C62828] font-mono">{repeatLateLabel}</span>
                    </div>
                    <div className="text-[11px] text-[#5B6470] mt-1 space-y-0.5 max-h-[320px] overflow-y-auto pr-1">
                      {displayedRepeatLateList.map((item, idx) => {
                        let empName = item.full_name;
                        if (!empName) {
                          empName = item.name;
                        }
                        if (!empName) {
                          empName = item.employee_name;
                        }
                        if (!empName) {
                          empName = 'Employee';
                        }
                        return (
                          <div key={idx} className="flex justify-between">
                            <span>{empName}</span>
                            <span>{item.count} times</span>
                          </div>
                        );
                      })}
                    </div>
                    {repeatLateList.length > 5 && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (showAllRepeatLate) {
                              setShowAllRepeatLate(false);
                            } else {
                              setShowAllRepeatLate(true);
                            }
                          }}
                          className="text-[11px] font-semibold text-[#B4531C] hover:text-[#974214] hover:underline cursor-pointer"
                        >
                          {toggleRepeatLateLabel}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. Absence Cluster */}
                {absenceClusters.length > 0 && (
                  <div className="p-3 rounded-xl bg-white/70 border-l-4 border-l-[#2F3A45] border border-[#E8DCC4]/60">
                    <div className="flex items-center justify-between text-xs font-bold text-[#1F2933]">
                      <span>Absence Clusters</span>
                      <span className="text-[#2F3A45] font-mono">{absenceClusters.length} team(s)</span>
                    </div>
                    <div className="text-[11px] text-[#5B6470] mt-1">
                      {absenceClusters.map((c) => `${c.team_name} (${c.absent_count} on ${c.date})`).join(', ')}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 text-[11px] text-[#5B6470]">
            Repeat late = 3 or more late logins this month
          </div>
        </div>
      </div>

      {/* Row 3: Absenteeism by leave type & On-time and late by team */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Card 1: Absenteeism by leave type */}
        <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="text-sm font-bold text-[#1F2933]">
                  Absenteeism by leave type
                </h2>
                <p className="text-xs text-[#5B6470] mt-0.5">
                  Approved leave days this month, split by type.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#5B6470]">
                {totalLeaveDays} total days
              </span>
            </div>

            <ConcentricLeaveGauge
              data={leaveByType}
              width={240}
              takeaway={leaveTakeaway}
              className="my-auto py-2"
            />
          </div>

          <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 text-xs text-[#5B6470] flex items-center justify-between">
            <span>Quota standard: 12 d / year</span>
            <span className="font-medium text-[#1F2933]">{totalLeaveDays > 0 ? leaveTakeaway : 'Standard allowance'}</span>
          </div>
        </div>

        {/* Card 2: On-time and late by team */}
        <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-[#1F2933]">
                On-time and late by team
              </h2>
              {/* Legend */}
              <div className="flex items-center gap-3 text-[11px] font-medium text-[#5B6470]">
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#2F3A45]" />
                  <span>On-time</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#E39A6B]" />
                  <span>Late</span>
                </div>
              </div>
            </div>

            {teamPunctuality.length === 0 ? (
              <div className="py-3 px-3 text-xs text-[#5B6470] bg-white/60 rounded-xl border border-[#E8DCC4]/60">
                No team punctuality data recorded this month
              </div>
            ) : (
              <div className="space-y-3 my-2">
                {teamPunctuality.map((team) => {
                  const onTime = Number(team.on_time || 0);
                  const late = Number(team.late || 0);
                  const tot = onTime + late;
                  const onTimePct = tot > 0 ? Math.round((onTime / tot) * 100) : 0;
                  const latePct = 100 - onTimePct;

                  return (
                    <div key={team.team_id || team.team_name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#1F2933]">
                          {(() => {
                            if (team.team_id) {
                              return team.team_name;
                            }
                            return 'HR (no team)';
                          })()}
                        </span>
                        <span className="text-[11px] text-[#5B6470]">
                          {onTime} on-time ({onTimePct}%) • {late} late ({latePct}%)
                        </span>
                      </div>

                      {/* Stacked Horizontal Bar */}
                      <div className="h-3 w-full bg-[#E8DCC4]/40 rounded-full overflow-hidden flex">
                        {onTimePct > 0 && (
                          <div
                            style={{ width: `${onTimePct}%` }}
                            className="h-full bg-[#2F3A45] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                            title={`On-time: ${onTime}`}
                          />
                        )}
                        {latePct > 0 && (
                          <div
                            style={{ width: `${latePct}%` }}
                            className="h-full bg-[#E39A6B] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                            title={`Late: ${late}`}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-auto pt-3 border-t border-[#E8DCC4]/50 text-xs text-[#5B6470] flex items-center justify-between">
            <span>Benchmark target: 95% on-time</span>
            <span className="font-medium text-[#1F2933]">{punctualityTakeaway}</span>
          </div>
        </div>
      </div>

      {/* Row 4: Full-width Insights Card */}
      <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:-translate-y-0.5 hover:border-[#B4531C]/60 transition-all duration-150">
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#1F2933]">
              AI Insights & Attendance Signals
            </h2>
            <span className="text-[10px] font-bold text-[#B4531C] bg-[#FDE8D7] px-2 py-0.5 rounded uppercase">
              {badgeLabel}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {insightCardsContent}
          </div>
        </div>

        {/* Footer line with insight source explanation (No confidence percentage) */}
        <div className="mt-4 pt-3 border-t border-[#E8DCC4]/50 text-xs text-[#5B6470] flex items-center justify-between">
          <span>{footerText}</span>
          <span className="text-[11px] text-[#5B6470]">
            Refreshes automatically with attendance updates
          </span>
        </div>
      </div>
    </div>
  );
}
