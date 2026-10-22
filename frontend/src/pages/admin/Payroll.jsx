import React, { useState, useEffect, useCallback } from 'react';
import { getPayrollData, runPayroll, markMonthPaid } from './adminApi';
import { formatINR, formatCompactINR, getNiceTicks } from '../../utils/formatters';
import Button from '../../components/admin/ui/Button';
import Chip from '../../components/admin/ui/Chip';
import Card from '../../components/admin/ui/Card';
import PageHeader from '../../components/admin/ui/PageHeader';
import Toast from '../../components/admin/ui/Toast';
import Modal from '../../components/admin/ui/Modal';
import PayslipsDirectory from '../../components/admin/PayslipsDirectory';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function AdminPayroll() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  const [selectedMonth, setSelectedMonth] = useState(10);
  const [selectedYear, setSelectedYear] = useState(2026);
  const [breakdownMode, setBreakdownMode] = useState('team'); // 'team' or 'department'
  const [toastMessage, setToastMessage] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Run payroll modal states
  const now = new Date();
  const currentCalendarYear = now.getFullYear();
  const currentCalendarMonth = now.getMonth() + 1;
  let initialRunMonth = 1;
  let initialRunYear = currentCalendarYear;
  if (currentCalendarMonth === 1) {
    initialRunMonth = 12;
    initialRunYear = currentCalendarYear - 1;
  } else {
    initialRunMonth = currentCalendarMonth - 1;
    initialRunYear = currentCalendarYear;
  }

  const [runModalOpen, setRunModalOpen] = useState(false);
  const [runConfirmOpen, setRunConfirmOpen] = useState(false);
  const [runMonth, setRunMonth] = useState(initialRunMonth);
  const [runYear, setRunYear] = useState(initialRunYear);

  // Mark month paid modal state
  const [markPaidModalOpen, setMarkPaidModalOpen] = useState(false);

  const fetchPayroll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getPayrollData(selectedMonth, selectedYear);
      if (res && res.data) {
        setData(res.data);
      }
    } catch (err) {
      console.error('Failed to load payroll data:', err);
      setError('Could not load payroll information');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, selectedYear]);

  useEffect(() => {
    fetchPayroll();
  }, [fetchPayroll]);

  // Execute run payroll
  const executeRunPayroll = async (confirmCurrentMonth) => {
    try {
      setActionLoading(true);
      const res = await runPayroll(runMonth, runYear, confirmCurrentMonth);
      if (res && res.success) {
        let created = 0;
        let existing = 0;
        let skipped = 0;
        let anomalyRan = false;
        if (res.data) {
          if (res.data.created !== undefined) {
            created = res.data.created;
          }
          if (res.data.already_existing !== undefined) {
            existing = res.data.already_existing;
          }
          if (res.data.skipped_no_salary !== undefined) {
            skipped = res.data.skipped_no_salary;
          }
          if (res.data.anomaly_detection) {
            anomalyRan = true;
          }
        }

        let anomalyText = 'skipped';
        if (anomalyRan) {
          anomalyText = 'ran';
        }

        setToastMessage(
          'Payroll run complete: created ' + created +
          ', already existing ' + existing +
          ', skipped ' + skipped +
          '. Anomaly detection: ' + anomalyText + '.'
        );

        setRunModalOpen(false);
        setRunConfirmOpen(false);
        setSelectedMonth(runMonth);
        setSelectedYear(runYear);
        fetchPayroll();
      }
    } catch (err) {
      if (err.code === 'CONFIRM_CURRENT_MONTH') {
        setRunConfirmOpen(true);
      } else {
        let errMsg = 'Failed to execute payroll';
        if (err.message) {
          errMsg = err.message;
        }
        setToastMessage(errMsg);
      }
    } finally {
      setActionLoading(false);
    }
  };

  // Execute mark month paid
  const executeMarkPaid = async () => {
    try {
      setActionLoading(true);
      const res = await markMonthPaid(selectedMonth, selectedYear);
      if (res && res.success) {
        let markedPaid = 0;
        let skippedHeld = 0;
        let alreadyPaid = 0;
        if (res.data) {
          if (res.data.marked_paid !== undefined) {
            markedPaid = res.data.marked_paid;
          }
          if (res.data.skipped_held !== undefined) {
            skippedHeld = res.data.skipped_held;
          }
          if (res.data.already_paid !== undefined) {
            alreadyPaid = res.data.already_paid;
          }
        }

        setToastMessage(
          'Salaries marked as paid. Marked: ' + markedPaid +
          ', skipped (held): ' + skippedHeld +
          ', already paid: ' + alreadyPaid + '.'
        );

        setMarkPaidModalOpen(false);
        fetchPayroll();
      }
    } catch (err) {
      console.error('Failed to mark month paid:', err);
      let errMsg = 'Failed to mark month as paid';
      if (err.message) {
        errMsg = err.message;
      }
      setToastMessage(errMsg);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-14 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        <div className="h-44 bg-[#2F3A45] rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="h-64 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-64 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-64 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
        <div className="h-96 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-xs">
        <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
        <Button onClick={fetchPayroll} variant="primary">
          Retry
        </Button>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const {
    months,
    selected,
    overview,
    salaryRanges,
    companyPayroll6m,
    payrollByTeam,
    payrollByDepartment,
    lossOfPay,
    nextMonthForecast,
    preflightChecks,
  } = data;

  let selectedExists = false;
  if (selected && selected.exists) {
    selectedExists = true;
  }

  let calculatedBadgeText = 'Not run';
  if (selectedExists) {
    calculatedBadgeText = 'Calculated';
  }

  let selectedMonthLabel = 'Month ' + selectedMonth + ' ' + selectedYear;
  if (selectedMonth >= 1 && selectedMonth <= 12) {
    selectedMonthLabel = MONTH_NAMES[selectedMonth - 1] + ' ' + selectedYear;
  }

  // Max count for salary ranges histogram
  let maxRangeCount = 1;
  let i = 0;
  while (i < salaryRanges.length) {
    if (salaryRanges[i].count > maxRangeCount) {
      maxRangeCount = salaryRanges[i].count;
    }
    i += 1;
  }

  // Max gross for 6 months chart
  let max6mGross = 0;
  let j = 0;
  while (j < companyPayroll6m.length) {
    if (companyPayroll6m[j].gross > max6mGross) {
      max6mGross = companyPayroll6m[j].gross;
    }
    j += 1;
  }

  const { niceMax: chart6mNiceMax, ticks: chart6mTicks } = getNiceTicks(max6mGross, 4);

  let activeBreakdown = payrollByTeam;
  let teamBtnClass = 'bg-[#B4531C] text-white shadow-xs';
  let deptBtnClass = 'text-[#5B6470] hover:text-[#1F2933]';
  if (breakdownMode === 'department') {
    activeBreakdown = payrollByDepartment;
    teamBtnClass = 'text-[#5B6470] hover:text-[#1F2933]';
    deptBtnClass = 'bg-[#B4531C] text-white shadow-xs';
  }

  // Build selectable run periods list (past months and current month, 24 months back, future months excluded)
  const selectableRunPeriods = [];
  let sY = currentCalendarYear;
  let sM = currentCalendarMonth;
  let sCount = 0;
  while (sCount < 24) {
    let lbl = 'Month ' + sM + ' ' + sY;
    if (MONTH_NAMES[sM - 1]) {
      lbl = MONTH_NAMES[sM - 1] + ' ' + sY;
    }
    selectableRunPeriods.push({
      month: sM,
      year: sY,
      label: lbl,
    });
    sM -= 1;
    if (sM < 1) {
      sM = 12;
      sY -= 1;
    }
    sCount += 1;
  }

  // Ensure current selectedMonth/Year is selectable in the header dropdown even if not in months array
  const headerMonths = [...months];
  let foundInHeader = false;
  let hmi = 0;
  while (hmi < headerMonths.length) {
    if (headerMonths[hmi].month === selectedMonth && headerMonths[hmi].year === selectedYear) {
      foundInHeader = true;
    }
    hmi += 1;
  }
  if (!foundInHeader) {
    headerMonths.unshift({
      month: selectedMonth,
      year: selectedYear,
      label: selectedMonthLabel,
    });
  }

  // Forecast card content
  let forecastCardBody = null;
  if (nextMonthForecast && nextMonthForecast.available) {
    let diffNode = null;
    if (nextMonthForecast.diffPercent !== null && nextMonthForecast.diffPercent !== undefined) {
      let diffSign = '';
      if (nextMonthForecast.diffPercent > 0) {
        diffSign = '+';
      }
      diffNode = (
        <Chip variant="amber" className="h-5 text-[10px]">
          {diffSign}{nextMonthForecast.diffPercent}% vs current
        </Chip>
      );
    }

    forecastCardBody = (
      <>
        <div className="p-4 rounded-xl bg-[#FBF5E6] border border-[#E8DCC4] min-h-[108px] flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider block">
              Estimated Gross
            </span>
            <span className="text-2xl font-bold text-[#1F2933] mt-1 block">
              {formatINR(nextMonthForecast.estimatedGross)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 mt-1">
            {diffNode}
            <span className="text-[11px] text-[#5B6470]">
              Net: {formatINR(nextMonthForecast.estimatedNet)}
            </span>
          </div>
        </div>
        <p className="text-xs text-[#5B6470] leading-relaxed mt-3">
          Average of the last 3 months&apos; gross pay.
        </p>
      </>
    );
  } else {
    forecastCardBody = (
      <>
        <div className="p-4 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4] min-h-[108px] flex flex-col justify-center items-center text-center">
          <span className="text-sm font-semibold text-[#5B6470]">
            Not enough history yet
          </span>
          <span className="text-xs text-[#5B6470] mt-1">
            Requires at least 2 processed months
          </span>
        </div>
        <p className="text-xs text-[#5B6470] leading-relaxed mt-3">
          Forecast calculates when historical data is available.
        </p>
      </>
    );
  }

  // Preflight items display in run modal
  let preflightModalSummaryNode = null;
  if (preflightChecks && preflightChecks.length > 0) {
    preflightModalSummaryNode = (
      <div className="space-y-2 mb-4">
        <h4 className="text-xs font-bold text-[#1F2933] uppercase tracking-wider">
          Pre-flight Verification Summary
        </h4>
        <div className="divide-y divide-[#E8DCC4] border border-[#E8DCC4] rounded-xl bg-[#FBF5E6]/40 p-2.5 text-xs max-h-48 overflow-y-auto">
          {preflightChecks.map((chk) => {
            let chipVariant = 'green';
            let chipText = 'OK';
            if (chk.status === 'warn' || chk.status === 'Warn') {
              chipVariant = 'amber';
              chipText = 'Warn';
            } else if (chk.status === 'block' || chk.status === 'Blocked' || chk.status === 'blocked') {
              chipVariant = 'red';
              chipText = 'Block';
            }

            return (
              <div key={chk.item} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[#1F2933] font-semibold block">{chk.item}</span>
                  <span className="text-[#5B6470] text-[11px] block">{chk.note}</span>
                </div>
                <Chip variant={chipVariant} className="h-5 text-[10px]">
                  {chipText}
                </Chip>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll Overview"
        subtitle="Executive salary disbursement, forecasting and validation"
        actions={
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
              Period:
            </span>
            <select
              value={selectedMonth + '-' + selectedYear}
              onChange={(e) => {
                const parts = e.target.value.split('-');
                setSelectedMonth(parseInt(parts[0], 10));
                setSelectedYear(parseInt(parts[1], 10));
              }}
              className="app-select h-9 px-3 text-sm font-semibold rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] cursor-pointer"
            >
              {headerMonths.map((m) => (
                <option key={m.label} value={m.month + '-' + m.year}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {/* 1. OVERVIEW DARK CARD */}
      <div className="bg-[#2F3A45] text-white rounded-2xl p-6 shadow-md border border-[#2F3A45]">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#5B6470]/50">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#B4531C]" />
            <h3 className="text-base font-bold text-white tracking-wide">
              Company Payroll Summary ({selectedMonthLabel})
            </h3>
          </div>
          <span className="text-xs text-[#CBD5E1] bg-white/10 px-2.5 py-1 rounded-full">
            {calculatedBadgeText}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-3 bg-white/5 rounded-xl border border-white/10">
            <span className="text-xs text-[#CBD5E1] uppercase tracking-wider font-semibold">
              Total Gross Pay
            </span>
            <div className="text-3xl font-bold text-white mt-1 font-mono">
              {formatINR(overview.totalGross)}
            </div>
            <span className="text-xs text-[#CBD5E1] mt-1 block">
              Pre-deduction earnings
            </span>
          </div>

          <div className="p-3 bg-white/5 rounded-xl border border-white/10">
            <span className="text-xs text-[#CBD5E1] uppercase tracking-wider font-semibold">
              Net Payable
            </span>
            <div className="text-3xl font-bold text-[#F0C7A5] mt-1 font-mono">
              {formatINR(overview.netPayable)}
            </div>
            <span className="text-xs text-[#CBD5E1] mt-1 block">
              Actual cash outflow
            </span>
          </div>

          <div className="p-3 bg-white/5 rounded-xl border border-white/10">
            <span className="text-xs text-[#CBD5E1] uppercase tracking-wider font-semibold">
              Total Deductions
            </span>
            <div className="text-3xl font-bold text-white mt-1 font-mono">
              {formatINR(overview.totalDeductions)}
            </div>
            <span className="text-xs text-[#CBD5E1] mt-1 block">
              TDS, PF, and Loss of Pay
            </span>
          </div>
        </div>
      </div>

      {/* 2. ROW: SALARY RANGE DISTRIBUTION + COMPANY PAYROLL 6M (GROSS VS NET) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Salary range distribution */}
        <Card
          title="Salary Range Distribution"
          subtitle="Employee base bracket count"
          className="h-full"
        >
          <div className="space-y-3 pt-2">
            {salaryRanges.map((range) => {
              const widthPct = Math.round((range.count / maxRangeCount) * 100);
              return (
                <div key={range.range} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1F2933]">
                      {range.range}
                    </span>
                    <span className="font-bold text-[#5B6470]">
                      {range.count} employees
                    </span>
                  </div>
                  <div className="h-3 w-full bg-[#FBEADB] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#B4531C] rounded-full transition-all duration-500"
                      style={{ width: widthPct + '%' }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Company payroll 6 months (gross vs net bars) */}
        <Card
          title="Company Payroll (Last 6 Months)"
          subtitle="Gross earnings vs Net disbursed"
          actions={
            <div className="flex items-center gap-3 text-[11px] text-[#5B6470]">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-[#B4531C]" /> Gross
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-[#F0C7A5]" /> Net
              </span>
            </div>
          }
          className="h-full"
        >
          <div className="pt-2">
            <div className="text-[10px] font-medium text-[#5B6470] mb-2">
              Amount in ₹
            </div>
            <div className="flex pt-3">
              {/* Left Y-axis with money labels */}
              <div className="relative h-44 w-12 sm:w-14 flex-shrink-0">
                {chart6mTicks.map((tick) => {
                  let bottomPct = 0;
                  if (chart6mNiceMax > 0) {
                    bottomPct = (tick / chart6mNiceMax) * 100;
                  }
                  let compactVal = formatCompactINR(tick);
                  let formattedTick = '₹' + compactVal.replace(/\s+/g, '');
                  return (
                    <span
                      key={tick}
                      className="absolute right-2 text-[10px] font-medium text-[#5B6470] whitespace-nowrap transform -translate-y-1/2"
                      style={{ bottom: bottomPct + '%' }}
                    >
                      {formattedTick}
                    </span>
                  );
                })}
              </div>

              {/* Chart plotting area */}
              <div className="relative h-44 flex-1">
                {/* Dashed horizontal gridlines */}
                {chart6mTicks.map((tick) => {
                  let bottomPct = 0;
                  if (chart6mNiceMax > 0) {
                    bottomPct = (tick / chart6mNiceMax) * 100;
                  }
                  return (
                    <div
                      key={tick}
                      className="absolute left-0 right-0 border-b border-[#E8DCC4] border-dashed pointer-events-none"
                      style={{ bottom: bottomPct + '%' }}
                    />
                  );
                })}

                {/* Bars */}
                <div className="absolute inset-0 flex items-end justify-between gap-2 sm:gap-4 px-2 sm:px-4">
                  {companyPayroll6m.map((item) => {
                    let grossHeight = 0;
                    let netHeight = 0;
                    if (chart6mNiceMax > 0) {
                      grossHeight = Math.round((item.gross / chart6mNiceMax) * 100);
                      netHeight = Math.round((item.net / chart6mNiceMax) * 100);
                    }
                    return (
                      <div
                        key={item.month}
                        className="flex-1 flex flex-col items-center h-full justify-end group relative"
                      >
                        <div className="w-full flex items-end justify-center gap-1 sm:gap-1.5 h-full z-10">
                          {/* Gross bar */}
                          <div
                            className="w-1/2 max-w-[18px] bg-[#B4531C] rounded-t-sm transition-all duration-500 hover:brightness-110 cursor-pointer"
                            style={{ height: grossHeight + '%' }}
                            title={'Gross: ' + formatINR(item.gross)}
                            tabIndex={0}
                            aria-label={'Gross: ' + formatINR(item.gross)}
                          />
                          {/* Net bar */}
                          <div
                            className="w-1/2 max-w-[18px] bg-[#F0C7A5] rounded-t-sm transition-all duration-500 hover:brightness-110 cursor-pointer"
                            style={{ height: netHeight + '%' }}
                            title={'Net: ' + formatINR(item.net)}
                            tabIndex={0}
                            aria-label={'Net: ' + formatINR(item.net)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* X-axis month labels */}
            <div className="flex mt-2">
              <div className="w-12 sm:w-14 flex-shrink-0" />
              <div className="flex-1 flex justify-between gap-2 sm:gap-4 px-2 sm:px-4">
                {companyPayroll6m.map((item) => (
                  <div key={item.month} className="flex-1 text-center">
                    <span className="text-[11px] font-medium text-[#5B6470] whitespace-nowrap block">
                      {item.month}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* 3. ROW: PAYROLL BY TEAM/DEPT + LOP CARD + NEXT MONTH FORECAST */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {/* Payroll by team with Team/Department toggle */}
        <Card
          title="Payroll Breakdown"
          subtitle="Expenditure by organizational unit"
          actions={
            <div className="inline-flex rounded-xl bg-[#FBEADB] p-0.5 border border-[#E8DCC4]">
              <button
                type="button"
                onClick={() => setBreakdownMode('team')}
                className={'px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ' + teamBtnClass}
              >
                Team
              </button>
              <button
                type="button"
                onClick={() => setBreakdownMode('department')}
                className={'px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ' + deptBtnClass}
              >
                Department
              </button>
            </div>
          }
          className="h-full flex flex-col"
        >
          <div className="space-y-3 mt-1 flex-1 flex flex-col">
            {activeBreakdown.map((item) => (
              <div
                key={item.name}
                className="p-3 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4] flex items-center justify-between"
              >
                <div>
                  <h4 className="text-xs font-bold text-[#1F2933]">{item.name}</h4>
                  <span className="text-[11px] text-[#5B6470]">
                    {item.members} members
                  </span>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold text-[#1F2933] font-mono">
                    {formatINR(item.gross)}
                  </div>
                  <span className="text-[10px] text-[#5B6470] font-mono">
                    Net: {formatINR(item.net)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Loss of pay this month card */}
        <Card
          title="Loss of Pay (LOP)"
          subtitle="Absence and leave deductions"
          className="h-full flex flex-col"
        >
          <div className="flex-1 flex flex-col">
            <div className="p-4 rounded-xl bg-[#FBE0DD]/50 border border-[#C62828]/20 min-h-[108px] flex flex-col justify-between">
              <div>
                <span className="text-xs font-semibold text-[#C62828] uppercase tracking-wider block">
                  Total Deductions
                </span>
                <span className="text-2xl font-bold text-[#C62828] mt-1 block font-mono">
                  {formatINR(lossOfPay.totalDeducted)}
                </span>
              </div>
              <span className="text-xs text-[#5B6470] mt-1 block">
                {lossOfPay.count} employees impacted
              </span>
            </div>
            <p className="text-xs text-[#5B6470] leading-relaxed mt-3">
              {lossOfPay.note}
            </p>
          </div>
        </Card>

        {/* Next month forecast card */}
        <Card
          title="Next Month Forecast"
          subtitle="Estimated run for next cycle"
          className="h-full flex flex-col"
        >
          <div className="flex-1 flex flex-col">
            {forecastCardBody}
            <div className="mt-auto pt-3 border-t border-[#E8DCC4] flex items-center justify-between text-xs text-[#5B6470]">
              <span>Method</span>
              <span className="font-semibold text-[#1F2933] text-right">3-month moving average</span>
            </div>
          </div>
        </Card>
      </div>

      {/* 4. PRE-FLIGHT CHECK CARD */}
      <Card
        title="Payroll Pre-Flight Verification"
        subtitle="Mandatory sanity tests before marking salaries as paid"
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={actionLoading}
              onClick={() => {
                setRunMonth(initialRunMonth);
                setRunYear(initialRunYear);
                setRunModalOpen(true);
              }}
            >
              Run payroll
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={actionLoading}
              onClick={() => setMarkPaidModalOpen(true)}
            >
              Mark month as paid
            </Button>
          </div>
        }
      >
        <div className="divide-y divide-[#E8DCC4]">
          {preflightChecks.map((chk) => {
            let chipVariant = 'green';
            let chipText = 'OK';
            if (chk.status === 'warn' || chk.status === 'Warn') {
              chipVariant = 'amber';
              chipText = 'Warn';
            } else if (chk.status === 'block' || chk.status === 'Blocked' || chk.status === 'blocked') {
              chipVariant = 'red';
              chipText = 'Block';
            }

            return (
              <div
                key={chk.item}
                className="py-3 flex items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-0.5">
                  <span className="font-semibold text-[#1F2933] block">
                    {chk.item}
                  </span>
                  <span className="text-[#5B6470] block">
                    {chk.note}
                  </span>
                </div>
                <Chip variant={chipVariant}>{chipText}</Chip>
              </div>
            );
          })}
        </div>
      </Card>

      {/* 5. PAYSLIPS DIRECTORY */}
      <PayslipsDirectory
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        onPayrollUpdated={fetchPayroll}
      />

      {/* Run Payroll Period & Preflight Modal */}
      <Modal
        isOpen={runModalOpen}
        onClose={() => {
          if (!actionLoading) {
            setRunModalOpen(false);
          }
        }}
        title="Run Payroll"
        subtitle="Calculate earnings, deductions, and execute preflight checks"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#1F2933] mb-1.5 uppercase tracking-wider">
              Payroll Period
            </label>
            <select
              value={runMonth + '-' + runYear}
              onChange={(e) => {
                const parts = e.target.value.split('-');
                setRunMonth(parseInt(parts[0], 10));
                setRunYear(parseInt(parts[1], 10));
              }}
              className="app-select w-full h-9 px-3 text-sm font-semibold rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] cursor-pointer"
            >
              {selectableRunPeriods.map((p) => (
                <option key={p.label} value={p.month + '-' + p.year}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {preflightModalSummaryNode}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E8DCC4]">
            <Button
              variant="outline"
              disabled={actionLoading}
              onClick={() => setRunModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={actionLoading}
              onClick={() => executeRunPayroll(false)}
            >
              Run payroll
            </Button>
          </div>
        </div>
      </Modal>

      {/* Secondary Confirm Modal for Current Month 409 */}
      <Modal
        isOpen={runConfirmOpen}
        onClose={() => {
          if (!actionLoading) {
            setRunConfirmOpen(false);
          }
        }}
        title="Confirm Current Month Run"
        subtitle="This month has not ended yet. Run payroll anyway?"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#5B6470] leading-relaxed">
            Running payroll before month-end will calculate earnings and loss of pay up to today. Are you sure you want to proceed?
          </p>
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E8DCC4]">
            <Button
              variant="outline"
              disabled={actionLoading}
              onClick={() => setRunConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={actionLoading}
              onClick={() => executeRunPayroll(true)}
            >
              Confirm &amp; Run
            </Button>
          </div>
        </div>
      </Modal>

      {/* Mark Month Paid Confirm Modal */}
      <Modal
        isOpen={markPaidModalOpen}
        onClose={() => {
          if (!actionLoading) {
            setMarkPaidModalOpen(false);
          }
        }}
        title="Mark Month as Paid"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#5B6470] leading-relaxed">
            Confirm you have sent salaries for {selectedMonthLabel} through your bank. Yori only records it; it does not move money.
          </p>
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E8DCC4]">
            <Button
              variant="outline"
              disabled={actionLoading}
              onClick={() => setMarkPaidModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={actionLoading}
              onClick={executeMarkPaid}
            >
              Confirm mark paid
            </Button>
          </div>
        </div>
      </Modal>

      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
    </div>
  );
}
