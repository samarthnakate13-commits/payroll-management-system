import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../../api';
import { formatINR, formatDate, formatDateRange, formatTime } from '../../utils/formatters';
import TodayAttendanceCard from '../../components/shared/TodayAttendanceCard';

export default function Dashboard() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [profile, setProfile] = useState(null);
  const [todayAttendance, setTodayAttendance] = useState(null);
  const [latestPayslip, setLatestPayslip] = useState(null);
  const [recentPayrolls, setRecentPayrolls] = useState([]);
  const [leaves, setLeaves] = useState([]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch /api/employees/me
      const meRes = await apiFetch('/employees/me');
      setProfile(meRes.data);

      // Fetch /api/attendance/today
      const attRes = await apiFetch('/attendance/today');
      setTodayAttendance(attRes.data);

      // Fetch /api/payroll (own records)
      const payRes = await apiFetch('/payroll');
      let payrollList = [];
      if (payRes) {
        if (Array.isArray(payRes.data)) {
          payrollList = payRes.data;
        }
      }
      setRecentPayrolls(payrollList);
      if (payrollList.length > 0) {
        setLatestPayslip(payrollList[0]);
      }

      // Fetch /api/leaves
      const leaveRes = await apiFetch('/leaves');
      let leaveList = [];
      if (leaveRes) {
        if (Array.isArray(leaveRes.data)) {
          leaveList = leaveRes.data;
        }
      }
      setLeaves(leaveList);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      let errMsg = 'Could not load dashboard data';
      if (err) {
        if (err.message) {
          errMsg = err.message;
        }
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-14 w-1/3 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-48 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
          <div className="h-48 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
        </div>
        <div className="h-64 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
        <div className="h-72 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-sm">
        <p className="text-base text-[#B71C1C] font-medium mb-4">{error}</p>
        <button
          onClick={loadData}
          className="px-5 py-2.5 bg-[#B4531C] hover:bg-[#9A4213] text-white font-medium rounded-xl transition-colors duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  // Greeting date
  const now = new Date();
  const yearStr = String(now.getFullYear());
  const monthStr = String(now.getMonth() + 1).padStart(2, '0');
  const dateStr = String(now.getDate()).padStart(2, '0');
  const todayStr = `${yearStr}-${monthStr}-${dateStr}`;
  const formattedToday = formatDate(todayStr, 'full');
  const firstName = profile?.full_name?.split(' ')[0] || 'there';

  // Leave stats
  const pendingLeaves = leaves.filter((l) => l.status === 'pending');
  const displayLeaves = leaves.slice(0, 3);

  // Month chart data (up to last 6 months in chronological order)
  const chartPayrolls = [...recentPayrolls].slice(0, 6).reverse();
  const maxNetPay = Math.max(...chartPayrolls.map((p) => Number(p.net_pay) || 0), 60000);
  // Round up max to nice step (e.g. 60k, 75k, etc)
  const chartMax = Math.ceil(maxNetPay / 15000) * 15000 || 60000;
  const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return (
    <div className="space-y-7 pb-10">
      {/* Header Greeting */}
      <div>
        <h1 className="text-3xl font-bold text-[#1F2933] tracking-tight">
          Welcome back, {firstName}
        </h1>
        <p className="text-sm text-[#5B6470] mt-1.5 font-normal">
          {profile?.team_name || 'Team A'} · {profile?.department_name || 'Engineering'} · {formattedToday}
        </p>
      </div>

      {/* Row 1: Attendance card & Latest Payslip card */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Attendance State Machine Card */}
        <TodayAttendanceCard
          attendance={todayAttendance}
          onAttendanceChange={setTodayAttendance}
        />

        {/* Latest Payslip Card */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 flex flex-col justify-between min-h-[190px] shadow-sm">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5B6470]">
                Latest payslip · {latestPayslip ? `${monthLabels[latestPayslip.month - 1]} ${latestPayslip.year}` : 'None'}
              </span>
              {latestPayslip?.payment_status === 'held' && (
                <span className="bg-[#FFF1C2] text-[#744210] border border-[#B7791F]/30 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                  Payment on hold
                </span>
              )}
            </div>

            <div className="text-[34px] font-bold text-[#1F2933] tracking-tight mt-3">
              {latestPayslip ? formatINR(latestPayslip.net_pay) : '₹ 0'}
            </div>
            <p className="text-xs text-[#5B6470] mt-1 font-normal">
              Net pay · Status: {latestPayslip?.status || 'none'}
            </p>
          </div>

          <div className="mt-4">
            <button
              onClick={() => navigate('/employee/payslips', { viewTransition: true })}
              className="px-4 py-2 bg-[#FFFDF8] hover:bg-[#FBF5E6] text-[#1F2933] text-xs font-medium border border-[#E8DCC4] rounded-xl transition-all duration-150"
            >
              View Payslip
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Leave requests (full width) */}
      <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-[#1F2933]">Leave requests</h2>
            <span className="text-xs font-medium text-[#5B6470]">
              {pendingLeaves.length} pending
            </span>
          </div>
          <button
            onClick={() => navigate('/employee/leave?apply=true', { viewTransition: true })}
            className="px-4 py-2 bg-[#B4531C] hover:bg-[#9A4213] text-white text-xs font-medium rounded-xl transition-all duration-150"
          >
            Apply Leave
          </button>
        </div>

        {displayLeaves.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#5B6470]">
            No leave requests recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E8DCC4] text-xs text-[#5B6470]">
                  <th className="py-2.5 font-medium">Type</th>
                  <th className="py-2.5 font-medium">Dates</th>
                  <th className="py-2.5 font-medium text-right sm:text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCC4]/60">
                {displayLeaves.map((l) => (
                  <tr key={l.leave_id} className="hover:bg-[#FBF5E6] transition-colors duration-150">
                    <td className="py-3 text-[#1F2933] font-medium capitalize">
                      {l.leave_type}
                    </td>
                    <td className="py-3 text-[#5B6470]">
                      {formatDateRange(l.start_date, l.end_date)}
                    </td>
                    <td className="py-3 text-right sm:text-left">
                      <span
                        className={`inline-block px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                          l.status === 'pending'
                            ? 'bg-[#FDE8D7] text-[#7C2D12] border border-[#B4531C]/40'
                            : l.status === 'approved'
                            ? 'bg-[#DDF0DF] text-[#1B5E20] border border-[#2E7D32]/30'
                            : 'bg-[#FBE0DD] text-[#B71C1C] border border-[#C62828]/30'
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Row 3: "Net pay, last 6 months" chart built by hand with HTML/CSS */}
      <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-[#1F2933]">
            Net pay, last 6 months
          </h2>
          <span className="text-xs text-[#5B6470]">
            Amount in rupees (₹) by month
          </span>
        </div>

        {chartPayrolls.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#5B6470]">
            No payroll records available for chart.
          </div>
        ) : (
          <div className="pt-4">
            {/* Chart Area */}
            <div className="relative h-56 flex">
              {/* Y-axis labels */}
              <div className="w-14 flex flex-col justify-between text-right pr-3 text-xs text-[#5B6470] select-none py-1">
                <span>₹{chartMax / 1000}k</span>
                <span>₹{(chartMax * 0.75) / 1000}k</span>
                <span>₹{(chartMax * 0.5) / 1000}k</span>
                <span>₹{(chartMax * 0.25) / 1000}k</span>
                <span>₹0</span>
              </div>

              {/* Gridlines & Bars container */}
              <div className="relative flex-1 h-full">
                {/* 5 Light gridlines */}
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                  <div className="w-full border-b border-[#E8DCC4]/80" />
                  <div className="w-full border-b border-[#E8DCC4]/80" />
                  <div className="w-full border-b border-[#E8DCC4]/80" />
                  <div className="w-full border-b border-[#E8DCC4]/80" />
                  <div className="w-full border-b border-[#E8DCC4]" />
                </div>

                {/* Bars */}
                <div className="relative h-full flex items-end justify-around px-2 sm:px-6">
                  {chartPayrolls.map((p, idx) => {
                    const isLatest = idx === chartPayrolls.length - 1;
                    const heightPercent = Math.min(
                      Math.max((Number(p.net_pay) / chartMax) * 100, 4),
                      100
                    );

                    return (
                      <div
                        key={p.payroll_id}
                        className="group relative flex flex-col items-center h-full justify-end w-12 sm:w-16"
                      >
                        {/* Hover Tooltip */}
                        <div className="absolute -top-8 hidden group-hover:flex flex-col items-center pointer-events-none z-10 transition-opacity">
                          <span className="bg-[#2F3A45] text-[#FFFDF8] text-[11px] font-medium py-1 px-2 rounded-lg shadow-sm whitespace-nowrap">
                            {formatINR(p.net_pay)}
                          </span>
                        </div>

                        {/* Bar */}
                        <div
                          style={{
                            height: `${heightPercent}%`,
                            animationDelay: `${idx * 80}ms`
                          }}
                          className={`w-9 sm:w-12 rounded-t-lg transition-all duration-300 animate-grow-up ${
                            isLatest
                              ? 'bg-[#B4531C] hover:bg-[#9A4213]'
                              : 'bg-[#E8DCC4] hover:bg-[#d9cbb0]'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* X-axis Month Labels */}
            <div className="flex ml-14 justify-around px-2 sm:px-6 mt-3 text-xs text-[#5B6470] font-medium">
              {chartPayrolls.map((p) => (
                <div key={p.payroll_id} className="w-12 sm:w-16 text-center">
                  {monthLabels[p.month - 1]}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
