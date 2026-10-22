import React, { useState, useEffect, useCallback } from 'react';
import { getAnalyticsData } from './adminApi';
import { formatINR, formatCompactINR } from '../../utils/formatters';
import Button from '../../components/admin/ui/Button';
import Chip from '../../components/admin/ui/Chip';
import Card from '../../components/admin/ui/Card';
import PageHeader from '../../components/admin/ui/PageHeader';

function EmptyCardState() {
  return (
    <div className="py-8 text-center text-xs text-[#5B6470] italic">
      No data yet
    </div>
  );
}

export default function AdminAnalytics() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  // What-if simulator state
  const [selectedTeamId, setSelectedTeamId] = useState('all');
  const [raisePercent, setRaisePercent] = useState(10);

  const fetchAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getAnalyticsData();
      if (res && res.data) {
        setData(res.data);
      } else {
        let errMsg = 'Could not load company analytics';
        if (res && res.message) {
          errMsg = res.message;
        }
        setError(errMsg);
      }
    } catch (err) {
      console.error('Failed to load analytics:', err);
      let errMsg = 'Could not load company analytics';
      if (err && err.message) {
        errMsg = err.message;
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-14 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-80 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-xs">
        <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
        <Button onClick={fetchAnalytics} variant="primary">
          Retry
        </Button>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const movingAverageForecast = data.movingAverageForecast || [];
  const budgetRunway = data.budgetRunway || [];
  const whatIfTeams = data.whatIfTeams || [];
  const attendanceTrend = data.attendanceTrend || [];
  const costByDepartment = data.costByDepartment || [];
  const leaveByType = data.leaveByType || [];
  const costByProjectVsBudget = data.costByProjectVsBudget || [];
  const attendanceByTeam = data.attendanceByTeam || [];
  const nextMonthName = data.nextMonthName || 'Next';
  const projectedGross = data.projectedGross || 0;

  // 1. Moving average max calculation
  let maxMA = 1;
  let i = 0;
  while (i < movingAverageForecast.length) {
    const item = movingAverageForecast[i];
    let val = Number(item.ma || 0);
    if (item.actual !== null && item.actual !== undefined && item.actual > val) {
      val = item.actual;
    }
    if (item.forecast !== null && item.forecast !== undefined && item.forecast > val) {
      val = item.forecast;
    }
    if (val > maxMA) {
      maxMA = val;
    }
    i += 1;
  }

  // 2. What-if simulator calculations
  let allTeamsTotal = 0;
  let ti = 0;
  while (ti < whatIfTeams.length) {
    allTeamsTotal += Number(whatIfTeams[ti].baseMonthly || 0);
    ti += 1;
  }

  let baseMonthly = allTeamsTotal;
  if (selectedTeamId !== 'all') {
    let k = 0;
    while (k < whatIfTeams.length) {
      if (String(whatIfTeams[k].id) === String(selectedTeamId)) {
        baseMonthly = Number(whatIfTeams[k].baseMonthly || 0);
      }
      k += 1;
    }
  }

  const simulatedIncrease = Math.round((baseMonthly * raisePercent) / 100);
  const newMonthly = baseMonthly + simulatedIncrease;
  const annualImpact = simulatedIncrease * 12;

  // 3. Max leave days calculation
  let maxLeave = 1;
  let l = 0;
  while (l < leaveByType.length) {
    if (leaveByType[l].days > maxLeave) {
      maxLeave = leaveByType[l].days;
    }
    l += 1;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Analytics"
        subtitle="Forecasting models, burn rate analysis, and team performance health"
      />

      {/* ROW 1: FORECAST (wide, 2 cols) + BUDGET RUNWAY (1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Forecast with moving-average bars & markers */}
        <div className="lg:col-span-2 h-full flex flex-col">
          <Card
            title="Payroll Forecast & Moving Average"
            subtitle="Trailing historical disbursements vs next month projected cashflow"
            actions={
              <div className="flex items-center gap-3 text-[11px] text-[#5B6470]">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-[#B4531C]" /> Actual
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded border border-dashed border-[#B4531C] bg-[#F0C7A5]" /> Forecast
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-[#2F3A45] rounded-full" /> 3M Avg
                </span>
              </div>
            }
            className="h-full flex flex-col justify-between"
          >
            {movingAverageForecast.length === 0 && <EmptyCardState />}

            {movingAverageForecast.length > 0 && (
              <div className="pt-3 flex flex-col justify-between h-full">
                <div className="h-56 flex items-end justify-between gap-2 sm:gap-4 px-2 border-b border-[#E8DCC4] border-dashed">
                  {movingAverageForecast.map((item) => {
                    let isForecast = false;
                    let val = item.actual;
                    if (item.forecast !== null && item.forecast !== undefined) {
                      isForecast = true;
                      val = item.forecast;
                    }

                    const barHeightPct = Math.round((val / maxMA) * 100);
                    const maBottomPct = Math.min(Math.round(((item.ma || 0) / maxMA) * 100), 100);

                    let barClasses = 'w-full max-w-[36px] bg-[#B4531C] rounded-t-sm transition-all duration-500';
                    if (isForecast) {
                      barClasses = 'w-full max-w-[36px] bg-[#F0C7A5] border-2 border-dashed border-[#B4531C] rounded-t-sm transition-all duration-500';
                    }

                    return (
                      <div
                        key={item.month}
                        className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group relative"
                      >
                        {/* Hover tooltip */}
                        <div className="absolute -top-7 opacity-0 group-hover:opacity-100 transition-opacity bg-[#2F3A45] text-white text-[10px] font-semibold py-0.5 px-1.5 rounded pointer-events-none whitespace-nowrap z-20">
                          {formatINR(val)} (MA: {formatINR(item.ma)})
                        </div>

                        {/* Bar and MA line marker */}
                        <div className="w-full flex items-end justify-center h-full relative">
                          {/* Moving average marker */}
                          {item.ma > 0 && (
                            <div
                              className="absolute w-7 h-1 bg-[#2F3A45] rounded-full z-10 pointer-events-none transition-all duration-500"
                              style={{ bottom: maBottomPct + '%' }}
                              title={'3M Moving Avg: ' + formatINR(item.ma)}
                            />
                          )}

                          <div
                            className={barClasses}
                            style={{ height: barHeightPct + '%' }}
                          />
                        </div>

                        <span className="text-[11px] font-medium text-[#5B6470] whitespace-nowrap truncate max-w-[65px] text-center">
                          {item.month}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-end text-xs text-[#5B6470] mt-3">
                  <span className="font-semibold text-[#1F2933]">
                    Projected {nextMonthName}: {formatINR(projectedGross)}
                  </span>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Budget runway card */}
        <div className="h-full flex flex-col">
          <Card
            title="Budget Runway"
            subtitle="Project burn rates and exhaustion risk"
            className="h-full flex flex-col"
          >
            {budgetRunway.length === 0 && <EmptyCardState />}

            {budgetRunway.length > 0 && (
              <div className="space-y-3 mt-1 max-h-80 overflow-y-auto pr-1">
                {budgetRunway.map((item) => {
                  let riskVariant = 'gray';
                  if (item.risk === 'High') {
                    riskVariant = 'red';
                  } else if (item.risk === 'Medium') {
                    riskVariant = 'amber';
                  } else if (item.risk === 'Low') {
                    riskVariant = 'green';
                  }

                  let runwayText = '—';
                  if (item.runwayMonths !== null && item.runwayMonths !== undefined) {
                    runwayText = item.runwayMonths + ' mos';
                  }

                  return (
                    <div
                      key={item.project}
                      className="p-3 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-[#1F2933] truncate">
                          {item.project}
                        </h4>
                        <p className="text-[11px] text-[#5B6470] mt-0.5 truncate">
                          Burn: ₹ {formatCompactINR(item.burnRate)}/mo · Rem: ₹ {formatCompactINR(item.remaining)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-[#1F2933]">
                          {runwayText}
                        </div>
                        <div className="mt-1">
                          <Chip variant={riskVariant} className="h-5 text-[10px]">
                            {item.risk}
                          </Chip>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* ROW 2: WHAT-IF + ATTENDANCE TREND + COST BY DEPT (3 equal cols) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
        {/* What-if simulator */}
        <div className="h-full flex flex-col">
          <Card
            title="What-If Compensation Simulator"
            subtitle="Model salary increments in real-time"
            actions={
              <span className="text-[10px] font-semibold text-[#5B6470] uppercase bg-[#FBEADB] px-2 py-0.5 rounded-md">
                Sandbox
              </span>
            }
            className="h-full flex flex-col justify-between"
          >
            <div className="flex flex-col justify-between h-full space-y-4 pt-1">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6470] uppercase tracking-wider mb-1">
                    Target Team
                  </label>
                  <select
                    value={selectedTeamId}
                    onChange={(e) => setSelectedTeamId(e.target.value)}
                    className="app-select w-full h-9 px-3 text-xs font-semibold rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933]"
                  >
                    <option value="all">
                      All Teams (Total: {formatINR(allTeamsTotal)}/mo)
                    </option>
                    {whatIfTeams.map((tm) => (
                      <option key={tm.id} value={String(tm.id)}>
                        {tm.name} (Current: {formatINR(tm.baseMonthly)}/mo)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[#1F2933]">
                      Simulated Raise
                    </span>
                    <span className="font-bold text-[#B4531C] text-sm">
                      +{raisePercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="30"
                    step="1"
                    value={raisePercent}
                    onChange={(e) => setRaisePercent(parseInt(e.target.value, 10))}
                    className="w-full accent-[#B4531C] cursor-pointer"
                  />
                </div>

                <div className="p-3 rounded-xl bg-[#FBF5E6] border border-[#E8DCC4] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#5B6470]">Base Monthly Cost:</span>
                    <span className="font-semibold text-[#1F2933]">{formatINR(baseMonthly)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#5B6470]">New Monthly Cost:</span>
                    <span className="font-bold text-[#1F2933]">{formatINR(newMonthly)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#5B6470]">Monthly Delta:</span>
                    <span className="font-bold text-[#B4531C]">+{formatINR(simulatedIncrease)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-[#E8DCC4]">
                    <span className="text-[#5B6470]">Annualized Impact:</span>
                    <span className="font-bold text-[#1F2933]">+{formatINR(annualImpact)}</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 text-center text-xs text-[#5B6470] italic">
                Nothing is saved. Simulation only.
              </div>
            </div>
          </Card>
        </div>

        {/* Attendance trend bars */}
        <div className="h-full flex flex-col">
          <Card
            title="Attendance Trend"
            subtitle="Weekly organization check-in rates"
            className="h-full flex flex-col"
          >
            {attendanceTrend.length === 0 && <EmptyCardState />}

            {attendanceTrend.length > 0 && (
              <div className="space-y-3 pt-1 max-h-80 overflow-y-auto pr-1">
                {attendanceTrend.map((item) => {
                  let pctText = 'No data';
                  let barWidth = 0;
                  if (item.presentPct !== null && item.presentPct !== undefined) {
                    pctText = item.presentPct + '% Present';
                    barWidth = item.presentPct;
                  }

                  return (
                    <div key={item.week} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#1F2933]">{item.week}</span>
                        <span className="font-bold text-[#5B6470]">{pctText}</span>
                      </div>
                      <div className="h-2.5 w-full bg-[#FBEADB] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#B4531C] rounded-full transition-all duration-500"
                          style={{ width: barWidth + '%' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Cost by department */}
        <div className="h-full flex flex-col">
          <Card
            title="Cost by Department"
            subtitle="Ranked monthly spend with variance"
            className="h-full flex flex-col"
          >
            {costByDepartment.length === 0 && <EmptyCardState />}

            {costByDepartment.length > 0 && (
              <div className="space-y-2.5 pt-1 max-h-80 overflow-y-auto pr-1">
                {costByDepartment.map((item) => {
                  let varChip = null;
                  if (item.changePct !== null && item.changePct !== undefined) {
                    let chipText = '';
                    let chipVariant = 'green';
                    if (item.changePct > 0) {
                      chipText = '+' + item.changePct + '%';
                      chipVariant = 'amber';
                    } else if (item.changePct < 0) {
                      chipText = item.changePct + '%';
                      chipVariant = 'green';
                    } else {
                      chipText = '0.0%';
                      chipVariant = 'gray';
                    }
                    varChip = (
                      <Chip variant={chipVariant} className="h-5 text-[10px]">
                        {chipText}
                      </Chip>
                    );
                  }

                  return (
                    <div
                      key={item.department}
                      className="p-2.5 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4] flex items-center justify-between"
                    >
                      <div>
                        <span className="text-xs font-bold text-[#1F2933] block">
                          {item.department}
                        </span>
                        <span className="text-xs text-[#5B6470]">
                          {formatINR(item.cost)}
                        </span>
                      </div>
                      <div>{varChip}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* ROW 3: LEAVE BY TYPE + COST VS BUDGET + ATTENDANCE BY TEAM (3 equal cols) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
        {/* Leave by type bars */}
        <div className="h-full flex flex-col">
          <Card
            title="Leave by Type"
            subtitle="Total days claimed"
            className="h-full flex flex-col"
          >
            {leaveByType.length === 0 && <EmptyCardState />}

            {leaveByType.length > 0 && (
              <div className="space-y-2.5 pt-1 max-h-80 overflow-y-auto pr-1">
                {leaveByType.map((item) => {
                  const widthPct = Math.round((item.days / maxLeave) * 100);
                  let reqsLabel = '';
                  if (item.requests > 0) {
                    reqsLabel = ' (' + item.requests + ' reqs)';
                  }

                  let typeLabel = '';
                  if (item.type) {
                    typeLabel = item.type.charAt(0).toUpperCase() + item.type.slice(1);
                  }

                  return (
                    <div key={item.type} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#1F2933] capitalize">{typeLabel}</span>
                        <span className="font-bold text-[#5B6470]">{item.days} days{reqsLabel}</span>
                      </div>
                      <div className="h-2 w-full bg-[#FBEADB] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#B4531C] rounded-full transition-all duration-500"
                          style={{ width: widthPct + '%' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Cost by project vs budget */}
        <div className="h-full flex flex-col">
          <Card
            title="Cost vs Budget"
            subtitle="Project capital absorption"
            className="h-full flex flex-col"
          >
            {costByProjectVsBudget.length === 0 && <EmptyCardState />}

            {costByProjectVsBudget.length > 0 && (
              <div className="space-y-3 pt-1 max-h-80 overflow-y-auto pr-1">
                {costByProjectVsBudget.map((item) => {
                  const pct = item.used_percent;
                  let barColor = 'bg-[#B4531C]';
                  if (pct >= 70) {
                    barColor = 'bg-[#C62828]';
                  }

                  return (
                    <div key={item.project} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#1F2933] truncate max-w-[140px]">
                          {item.project}
                        </span>
                        <span className="font-bold text-[#5B6470]">{pct}%</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#5B6470]">
                        <span>Used: {formatCompactINR(item.used)}</span>
                        <span>Budget: {formatCompactINR(item.budget)}</span>
                      </div>
                      <div className="h-2 w-full bg-[#FBEADB] rounded-full overflow-hidden">
                        <div
                          className={'h-full rounded-full transition-all duration-500 ' + barColor}
                          style={{ width: Math.min(pct, 100) + '%' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Attendance by team */}
        <div className="h-full flex flex-col">
          <Card
            title="Attendance by Team"
            subtitle="Presence rate, last 30 days"
            className="h-full flex flex-col"
          >
            {attendanceByTeam.length === 0 && <EmptyCardState />}

            {attendanceByTeam.length > 0 && (
              <div className="space-y-3 pt-1 max-h-80 overflow-y-auto pr-1">
                {attendanceByTeam.map((item) => {
                  let rateText = 'No data';
                  let barWidth = 0;
                  if (item.rate !== null && item.rate !== undefined) {
                    rateText = item.rate + '%';
                    barWidth = item.rate;
                  }

                  return (
                    <div key={item.team} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#1F2933]">{item.team}</span>
                        <span className="font-bold text-[#5B6470]">{rateText}</span>
                      </div>
                      <div className="h-2 w-full bg-[#FBEADB] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#B4531C] rounded-full transition-all duration-500"
                          style={{ width: barWidth + '%' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
