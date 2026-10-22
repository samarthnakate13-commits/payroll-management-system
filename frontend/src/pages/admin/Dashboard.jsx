import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { getDashboard } from './adminApi';
import { formatCompactINR, formatINR } from '../../utils/formatters';
import Button from '../../components/admin/ui/Button';
import Chip from '../../components/admin/ui/Chip';
import Card from '../../components/admin/ui/Card';
import ApprovalsPanel from '../../components/admin/ApprovalsPanel';

export default function AdminDashboard() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [isApprovalsOpen, setIsApprovalsOpen] = useState(false);

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getDashboard();
      if (res && res.data) {
        setData(res.data);
      }
    } catch (err) {
      console.error('Failed to load dashboard:', err);
      setError('Could not load dashboard data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleApprovalsDecided = () => {
    // Refresh dashboard to sync counts
    fetchDashboard();
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 animate-pulse" />
        <div className="h-12 bg-[#FFF1C2]/60 border border-[#B7791F]/30 rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-72 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
        <div className="h-64 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-xs">
        <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
        <Button onClick={fetchDashboard} variant="primary">
          Retry
        </Button>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const { greeting, payrollDue, kpis, attendanceOverview, employeesByDepartment, budgetUsed, payrollCost6m, approvalsCard, projects } = data;

  // Semicircle calculations for Attendance
  // Radius = 60, circumference of semicircle = PI * 60 = 188.5
  const semiCircumference = Math.PI * 60;
  const attPct = Math.min(Math.max(attendanceOverview.presentPercentage, 0), 100);
  const attOffset = semiCircumference - (attPct / 100) * semiCircumference;

  // Semicircle calculations for Budget
  const budgetPct = Math.min(Math.max(budgetUsed.percentage, 0), 100);
  const budgetOffset = semiCircumference - (budgetPct / 100) * semiCircumference;

  // Attendance counts total for progress bar calculations
  const totalAtt = attendanceOverview.totalEmployees;
  const presCount = attendanceOverview.breakdown.present;
  const lateCount = attendanceOverview.breakdown.late;
  const halfCount = attendanceOverview.breakdown.leaveHalf;
  const absCount = attendanceOverview.breakdown.absent;

  // Department max count for scaling horizontal bars
  let maxDeptCount = 1;
  let i = 0;
  while (i < employeesByDepartment.length) {
    if (employeesByDepartment[i].count > maxDeptCount) {
      maxDeptCount = employeesByDepartment[i].count;
    }
    i += 1;
  }

  // 6 months payroll max cost
  let maxCost6m = 1;
  let j = 0;
  while (j < payrollCost6m.length) {
    if (payrollCost6m[j].cost > maxCost6m) {
      maxCost6m = payrollCost6m[j].cost;
    }
    j += 1;
  }

  let latestPayrollCostStr = '₹0';
  if (payrollCost6m.length > 0) {
    latestPayrollCostStr = formatINR(payrollCost6m[payrollCost6m.length - 1].cost);
  }

  return (
    <div className="space-y-6">
      {/* 1. GREETING CARD */}
      <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#1F2933]">
              Welcome back, {greeting.bossName}
            </h1>
            <Chip variant="admin">Admin</Chip>
          </div>
          <p className="text-xs text-[#5B6470] mt-1">{greeting.dateStr}</p>
          <div className="mt-2 text-sm text-[#1F2933] flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setIsApprovalsOpen(true)}
              className="font-semibold text-[#B4531C] hover:underline cursor-pointer"
            >
              {greeting.pendingApprovalsCount} approvals
            </button>
            <span>and</span>
            <Link
              to="/admin/anomalies"
              className="font-semibold text-[#B4531C] hover:underline cursor-pointer"
            >
              {greeting.pendingAnomaliesCount} anomaly
            </Link>
            <span>waiting</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="md"
            variant="outline"
            onClick={() => navigate('/admin/anomalies')}
          >
            Review anomalies
          </Button>
          <Button
            size="md"
            variant="primary"
            onClick={() => navigate('/admin/payroll')}
          >
            Go to Payroll
          </Button>
        </div>
      </div>

      {/* 2. PAYROLL DUE BANNER (amber) */}
      <div className="bg-[#FFF1C2] border border-[#B7791F]/30 rounded-2xl p-4 flex items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#B7791F]/20 text-[#B7791F] flex items-center justify-center flex-shrink-0">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#1F2933]">
              {payrollDue.monthName} {payrollDue.year} Payroll Processing Ready
            </h4>
            <p className="text-xs text-[#5B6470]">
              Attendance and salary structures finalized. Run pre-flight checks before releasing payments.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => navigate('/admin/payroll')}
          className="border-[#B7791F] text-[#B7791F] hover:bg-[#FFFDF8]"
        >
          Open Payroll
        </Button>
      </div>

      {/* 3. 4 KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active employees */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px]">
          <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
            Active Employees
          </span>
          <div className="text-3xl font-bold text-[#1F2933] mt-2">
            {kpis.activeEmployees}
          </div>
          <span className="text-xs text-[#5B6470] mt-1">Across all departments</span>
        </div>

        {/* Pending approvals (clickable) */}
        <div
          onClick={() => setIsApprovalsOpen(true)}
          className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px] cursor-pointer hover:border-[#B4531C] transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5B6470] group-hover:text-[#B4531C] uppercase tracking-wider transition-colors">
              Pending Approvals
            </span>
            <Chip variant="amber" className="h-5 text-[10px]">Action needed</Chip>
          </div>
          <div className="text-3xl font-bold text-[#B4531C] mt-2">
            {kpis.pendingApprovals}
          </div>
          <span className="text-xs text-[#B4531C] font-medium mt-1 flex items-center gap-1">
            Click to review requests
            <svg className="w-3.5 h-3.5 transform group-hover:translate-x-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </span>
        </div>

        {/* Anomalies on hold */}
        <div
          onClick={() => navigate('/admin/anomalies')}
          className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px] cursor-pointer hover:border-[#B4531C] transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5B6470] group-hover:text-[#B4531C] uppercase tracking-wider transition-colors">
              Anomalies On Hold
            </span>
            <Chip variant="red" className="h-5 text-[10px]">Held</Chip>
          </div>
          <div className="text-3xl font-bold text-[#C62828] mt-2">
            {kpis.anomaliesOnHold}
          </div>
          <span className="text-xs text-[#5B6470] mt-1">Requires admin sign-off</span>
        </div>

        {/* Awaiting payment */}
        <div
          onClick={() => navigate('/admin/payroll')}
          className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px] cursor-pointer hover:border-[#B4531C] transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5B6470] group-hover:text-[#B4531C] uppercase tracking-wider transition-colors">
              Awaiting Payment
            </span>
            <Chip variant="peach" className="h-5 text-[10px]">Released</Chip>
          </div>
          <div className="text-3xl font-bold text-[#1F2933] mt-2">
            {kpis.awaitingPayment}
          </div>
          {kpis.awaitingPaymentNetTotal !== undefined && kpis.awaitingPaymentNetTotal !== null && (
            <span className="text-xs text-[#B4531C] font-semibold mt-0.5 block">
              {formatINR(kpis.awaitingPaymentNetTotal)}
            </span>
          )}
          <span className="text-xs text-[#5B6470] mt-1">Excludes held anomalies</span>
        </div>
      </div>

      {/* 4. ROW: ATTENDANCE GAUGE + EMPLOYEES BY DEPT + BUDGET GAUGE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {/* Attendance overview semicircle gauge */}
        <Card title="Attendance Overview" subtitle="Today's organization presence" className="h-full">
          <div className="flex flex-col items-center justify-center pt-2">
            <div className="relative w-44 h-24 flex items-end justify-center">
              <svg className="w-44 h-24 overflow-visible" viewBox="0 0 160 90">
                {/* Track */}
                <path
                  d="M 20 80 A 60 60 0 0 1 140 80"
                  fill="none"
                  stroke="#FBEADB"
                  strokeWidth="14"
                  strokeLinecap="round"
                />
                {/* Gauge fill */}
                <path
                  d="M 20 80 A 60 60 0 0 1 140 80"
                  fill="none"
                  stroke="#B4531C"
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={semiCircumference}
                  strokeDashoffset={attOffset}
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <div className="absolute bottom-0 text-center">
                <span className="text-2xl font-bold text-[#1F2933]">{attPct}%</span>
                <span className="block text-[10px] text-[#5B6470]">Present</span>
              </div>
            </div>

            {/* Attendance breakdown bars */}
            <div className="w-full space-y-2 mt-4 pt-3 border-t border-[#E8DCC4]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5B6470] flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#B4531C]" />
                  Present
                </span>
                <span className="font-semibold text-[#1F2933]">{presCount} / {totalAtt}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5B6470] flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#B7791F]" />
                  Awaiting confirmation
                </span>
                <span className="font-semibold text-[#1F2933]">{lateCount}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5B6470] flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F0C7A5]" />
                  Half Day / Leave
                </span>
                <span className="font-semibold text-[#1F2933]">{halfCount}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5B6470] flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C62828]" />
                  Absent
                </span>
                <span className="font-semibold text-[#1F2933]">{absCount}</span>
              </div>
            </div>
          </div>
        </Card>

        {/* Employees by department bars */}
        <Card title="Employees by Department" subtitle="Team distribution" className="h-full">
          <div className="space-y-3 mt-1">
            {employeesByDepartment.map((item) => {
              const widthPct = Math.round((item.count / maxDeptCount) * 100);
              return (
                <div key={item.department} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#1F2933]">{item.department}</span>
                    <span className="font-bold text-[#5B6470]">{item.count}</span>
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
        </Card>

        {/* Budget used semicircle gauge */}
        <Card title="Budget Used" subtitle="Total operational expenditure" className="h-full">
          <div className="flex flex-col items-center justify-center pt-2">
            <div className="relative w-44 h-24 flex items-end justify-center">
              <svg className="w-44 h-24 overflow-visible" viewBox="0 0 160 90">
                <path
                  d="M 20 80 A 60 60 0 0 1 140 80"
                  fill="none"
                  stroke="#FBEADB"
                  strokeWidth="14"
                  strokeLinecap="round"
                />
                <path
                  d="M 20 80 A 60 60 0 0 1 140 80"
                  fill="none"
                  stroke="#B4531C"
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={semiCircumference}
                  strokeDashoffset={budgetOffset}
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <div className="absolute bottom-0 text-center">
                <span className="text-2xl font-bold text-[#1F2933]">{budgetPct}%</span>
                <span className="block text-[10px] text-[#5B6470]">Utilized</span>
              </div>
            </div>

            {/* Dark strip */}
            <div className="w-full mt-5 bg-[#2F3A45] text-white p-3 rounded-xl text-center shadow-xs">
              <span className="text-xs text-[#CBD5E1] block uppercase tracking-wider font-medium">
                Allocated vs Utilized
              </span>
              <span className="text-base font-bold text-[#FFFDF8] tracking-wide mt-0.5 block">
                ₹{budgetUsed.usedLakhs}L / ₹{budgetUsed.totalLakhs}L
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* 5. ROW: PAYROLL COST 6 MONTHS + APPROVALS CARD */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {/* Payroll cost last 6 months */}
        <div className="lg:col-span-2">
          <Card
            title="Payroll Cost (Last 6 Months)"
            subtitle="Actual historical disbursed amounts (no monthly budget)"
            className="h-full"
          >
            <div className="pt-4 pb-2">
              <div className="h-48 w-full flex items-end gap-3 sm:gap-6 justify-between px-2 border-b border-[#E8DCC4] border-dashed">
                {payrollCost6m.map((item) => {
                  const heightPct = Math.round((item.cost / maxCost6m) * 100);
                  return (
                    <div
                      key={item.month}
                      className="flex-1 flex flex-col items-center gap-1 group relative h-full justify-end"
                    >
                      {/* Tooltip on hover */}
                      <div className="absolute -top-7 opacity-0 group-hover:opacity-100 transition-opacity bg-[#2F3A45] text-white text-[10px] font-semibold py-0.5 px-1.5 rounded pointer-events-none whitespace-nowrap z-10">
                        {formatINR(item.cost)}
                      </div>
                      <div className="w-full max-w-[44px] bg-[#FBEADB] rounded-t-lg overflow-hidden flex flex-col justify-end h-full">
                        <div
                          className="w-full bg-[#B4531C] rounded-t-lg transition-all duration-500 group-hover:bg-[#974214]"
                          style={{ height: heightPct + '%' }}
                        />
                      </div>
                      <span className="text-[11px] font-medium text-[#5B6470] whitespace-nowrap mt-1">
                        {item.month.split(' ')[0]}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-xs text-[#5B6470] mt-3 px-1">
                <span>Monthly totals</span>
                <span className="font-semibold text-[#1F2933]">
                  Latest: {latestPayrollCostStr}
                </span>
              </div>
            </div>
          </Card>
        </div>

        {/* Approvals card */}
        <div>
          <Card
            title="Approvals Waiting"
            subtitle="Sign-offs requiring executive decision"
            className="h-full"
            interactive={true}
            onClick={() => setIsApprovalsOpen(true)}
          >
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <div className="w-16 h-16 rounded-2xl bg-[#FFF1C2] text-[#B7791F] flex items-center justify-center font-bold text-3xl mb-3 shadow-xs">
                {approvalsCard.count}
              </div>
              <h4 className="text-base font-bold text-[#1F2933]">
                {approvalsCard.count} Pending Requests
              </h4>
              <p className="text-xs text-[#5B6470] max-w-[200px] mt-1">
                Oldest request has been waiting for {approvalsCard.earliestDaysWaiting} days.
              </p>
              <div className="mt-5">
                <Button size="sm" variant="outline">
                  Open Approvals Panel
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* 6. PROJECTS TABLE */}
      <Card
        title="Active Projects"
        subtitle="Current initiative budgets and team count"
        actions={
          <Button
            size="sm"
            variant="ghost"
            onClick={() => navigate('/admin/organization')}
          >
            Manage in Org &rarr;
          </Button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E8DCC4] text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Teams</th>
                <th className="py-3 px-4">Budget Used</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC4]">
              {projects.map((proj) => {
                let barColor = 'bg-[#B4531C]';
                if (proj.usedPct >= 70) {
                  barColor = 'bg-[#C62828]';
                }

                let teamsText = proj.teams + ' teams';
                if (proj.teams === 1) {
                  teamsText = '1 team';
                }

                return (
                  <tr key={proj.id} className="hover:bg-[#FBF5E6]/50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-[#5B6470]">
                      #{proj.id}
                    </td>
                    <td className="py-3 px-4 font-bold text-[#1F2933]">
                      {proj.name}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-[#5B6470]">
                      {teamsText}
                    </td>
                    <td className="py-3 px-4">
                      <div className="w-36 space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-[#1F2933]">
                            {formatCompactINR(proj.used)}
                          </span>
                          <span className="text-[#5B6470]">
                            {proj.usedPct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-[#FBEADB] rounded-full overflow-hidden">
                          <div
                            className={'h-full rounded-full ' + barColor}
                            style={{ width: proj.usedPct + '%' }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Approvals slide-over panel */}
      <ApprovalsPanel
        isOpen={isApprovalsOpen}
        onClose={() => setIsApprovalsOpen(false)}
        onDecided={handleApprovalsDecided}
      />
    </div>
  );
}
