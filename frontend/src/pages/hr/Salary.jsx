import React, { useState, useEffect, useMemo } from 'react';
import { apiFetch } from '../../api';
import { formatINR, formatDate } from '../../utils/formatters';
import StatusChip from '../../components/StatusChip';
import CustomSelect from '../../components/CustomSelect';

export default function HRSalary() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [salaryList, setSalaryList] = useState([]);
  const [teams, setTeams] = useState([]);

  // Filters
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('all');

  // Set Salary Drawer
  const [setSalaryEmployee, setSetSalaryEmployee] = useState(null);
  const [salaryForm, setSalaryForm] = useState({
    basic_pay: '',
    hra: '',
    da: '',
    other_allowances: '',
    effective_from: '',
  });
  const [setSalaryLoading, setSetSalaryLoading] = useState(false);
  const [setSalaryError, setSetSalaryError] = useState(null);
  const [setSalarySuccess, setSetSalarySuccess] = useState(null);

  // History Drawer
  const [historyEmployee, setHistoryEmployee] = useState(null);
  const [historyList, setHistoryList] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);

  const fetchSalaryData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [salRes, teamsRes] = await Promise.all([
        apiFetch('/salary'),
        apiFetch('/teams').catch(() => ({ data: [] })),
      ]);
      setSalaryList(Array.isArray(salRes?.data) ? salRes.data : []);
      setTeams(Array.isArray(teamsRes?.data) ? teamsRes.data : []);
    } catch (err) {
      console.error('Failed to load salary structures:', err);
      setError(err.message || 'Could not load salary data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSalaryData();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (setSalaryEmployee) {
          setSetSalaryEmployee(null);
        } else if (historyEmployee) {
          setHistoryEmployee(null);
        }
      }
    };
    if (setSalaryEmployee || historyEmployee) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [setSalaryEmployee, historyEmployee]);


  // Filtered rows
  const filteredList = useMemo(() => {
    return salaryList.filter((item) => {
      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        (item.full_name && item.full_name.toLowerCase().includes(q)) ||
        (item.team_name && item.team_name.toLowerCase().includes(q));

      const matchTeam =
        teamFilter === 'all' || String(item.team_id) === String(teamFilter);

      return matchSearch && matchTeam;
    });
  }, [salaryList, search, teamFilter]);

  // Open Set Salary Drawer
  const openSetSalary = (item) => {
    setSetSalaryEmployee(item);
    setSalaryForm({
      basic_pay: item.basic_pay !== null && item.basic_pay !== undefined ? String(item.basic_pay) : '',
      hra: item.hra !== null && item.hra !== undefined ? String(item.hra) : '',
      da: item.da !== null && item.da !== undefined ? String(item.da) : '',
      other_allowances: item.other_allowances !== null && item.other_allowances !== undefined ? String(item.other_allowances) : '',
      effective_from: new Date().toISOString().split('T')[0],
    });
    setSetSalaryError(null);
    setSetSalarySuccess(null);
  };

  // Live Total
  const liveTotal = useMemo(() => {
    const b = parseFloat(salaryForm.basic_pay) || 0;
    const h = parseFloat(salaryForm.hra) || 0;
    const d = parseFloat(salaryForm.da) || 0;
    const o = parseFloat(salaryForm.other_allowances) || 0;
    return b + h + d + o;
  }, [salaryForm]);

  // Handle Set Salary Submit
  const handleSetSalarySubmit = async (e) => {
    e.preventDefault();
    if (!setSalaryEmployee) return;
    setSetSalaryError(null);
    setSetSalarySuccess(null);

    const basic = parseFloat(salaryForm.basic_pay);
    const hra = parseFloat(salaryForm.hra) || 0;
    const da = parseFloat(salaryForm.da) || 0;
    const other = parseFloat(salaryForm.other_allowances) || 0;

    if (isNaN(basic) || basic <= 0) {
      setSetSalaryError('Basic pay is required and must be greater than zero');
      return;
    }
    if (!salaryForm.effective_from) {
      setSetSalaryError('Effective date is required');
      return;
    }

    try {
      setSetSalaryLoading(true);
      await apiFetch('/salary', {
        method: 'POST',
        body: {
          employee_id: setSalaryEmployee.employee_id,
          basic_pay: basic,
          hra,
          da,
          other_allowances: other,
          effective_from: salaryForm.effective_from,
        },
      });

      setSetSalarySuccess('Salary structure saved successfully!');
      fetchSalaryData();
      setTimeout(() => {
        setSetSalaryEmployee(null);
      }, 1200);
    } catch (err) {
      console.error('Save salary error:', err);
      // Surface backend validation or conflict 400/409 errors directly
      setSetSalaryError(err.message || 'Failed to save salary structure');
    } finally {
      setSetSalaryLoading(false);
    }
  };

  // Open History Drawer
  const openHistory = async (item) => {
    setHistoryEmployee(item);
    setHistoryLoading(true);
    setHistoryError(null);
    setHistoryList([]);
    try {
      const res = await apiFetch(`/salary/${item.employee_id}/history`);
      setHistoryList(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      console.error('Load salary history error:', err);
      setHistoryError(err.message || 'Failed to load salary history');
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2933]">Salary Structures</h1>
          <p className="text-xs text-[#5B6470] mt-0.5">
            Manage compensation baselines, revisions, and historical audit trail
          </p>
        </div>
      </div>

      {/* Filters Card */}
      <div className="p-4 rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by employee or team..."
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-xs text-[#1F2933] placeholder-[#5B6470] focus:outline-none focus:border-[#B4531C]"
          />
          <svg
            className="w-4 h-4 absolute left-3 top-2.5 text-[#5B6470]"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </div>

        {/* Team Filter */}
        <div className="w-full sm:w-48">
          <CustomSelect
            variant="filter"
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Teams' },
              ...teams.map((t) => ({ value: String(t.team_id), label: t.team_name })),
            ]}
          />
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="p-6 rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] space-y-3">
          <div className="h-6 w-48 bg-[#E8DCC4]/40 rounded-lg animate-pulse" />
          <div className="h-10 bg-[#E8DCC4]/20 rounded-xl animate-pulse" />
          <div className="h-10 bg-[#E8DCC4]/20 rounded-xl animate-pulse" />
          <div className="h-10 bg-[#E8DCC4]/20 rounded-xl animate-pulse" />
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="p-6 rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] text-center space-y-3">
          <p className="text-sm font-semibold text-[#C62828]">{error}</p>
          <button
            onClick={fetchSalaryData}
            className="px-4 py-2 rounded-xl bg-[#B4531C] text-white text-xs font-semibold hover:bg-[#974214] transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Salary Structures Table */}
      {!loading && !error && (
        <div className="rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#1F2933]">
              <thead>
                <tr className="border-b border-[#E8DCC4] bg-[#F7F0DF]/60 text-[11px] font-semibold text-[#5B6470] uppercase tracking-wider">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Team</th>
                  <th className="py-3 px-4">Basic Pay</th>
                  <th className="py-3 px-4">HRA</th>
                  <th className="py-3 px-4">DA</th>
                  <th className="py-3 px-4">Allowances</th>
                  <th className="py-3 px-4">Total / Month</th>
                  <th className="py-3 px-4">Effective Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCC4]/60">
                {filteredList.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-xs text-[#5B6470]">
                      No salary records found matching current criteria
                    </td>
                  </tr>
                ) : (
                  filteredList.map((item) => {
                    const hasStructure = item.salary_structure_id !== null && item.salary_structure_id !== undefined;
                    return (
                      <tr key={item.employee_id} className="hover:bg-[#FFFDF8] transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-[#1F2933]">
                          {item.full_name}
                        </td>
                        <td className="py-3.5 px-4 text-[#5B6470]">
                          {item.team_name || '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono">
                          {hasStructure ? formatINR(item.basic_pay) : '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[#5B6470]">
                          {hasStructure ? formatINR(item.hra) : '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[#5B6470]">
                          {hasStructure ? formatINR(item.da) : '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[#5B6470]">
                          {hasStructure ? formatINR(item.other_allowances) : '—'}
                        </td>
                        <td className="py-3.5 px-4">
                          {hasStructure ? (
                            <span className="font-bold text-[#1F2933] font-mono">
                              {formatINR(item.total_salary)}
                            </span>
                          ) : (
                            <StatusChip status="rejected" label="No structure" />
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-[#5B6470]">
                          {hasStructure ? formatDate(item.effective_from) : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => openSetSalary(item)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#B4531C] text-white text-[11px] font-semibold hover:bg-[#974214] transition-colors cursor-pointer"
                            >
                              Set salary
                            </button>
                            {hasStructure && (
                              <button
                                onClick={() => openHistory(item)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] text-[11px] font-semibold hover:bg-[#E8DCC4]/30 transition-colors cursor-pointer"
                              >
                                History
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Set Salary Drawer */}
      {setSalaryEmployee && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="fixed inset-0 bg-black/40 transition-opacity"
            onClick={() => setSetSalaryEmployee(null)}
          />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-[#FFFBF1] border-l border-[#E8DCC4] shadow-xl flex flex-col justify-between p-6 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-y-auto">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[#E8DCC4]">
                  <div>
                    <h3 className="text-lg font-bold text-[#1F2933]">
                      Set Salary Structure
                    </h3>
                    <p className="text-xs text-[#5B6470] mt-0.5">
                      {setSalaryEmployee.full_name} ({setSalaryEmployee.team_name || 'No team'})
                    </p>
                  </div>
                  <button
                    onClick={() => setSetSalaryEmployee(null)}
                    className="p-1.5 rounded-lg text-[#5B6470] hover:bg-[#E8DCC4]/40 transition-colors cursor-pointer"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {setSalaryError && (
                  <div className="mt-4 p-3 rounded-xl bg-[#FBE0DD] border border-[#C62828] text-xs font-semibold text-[#C62828]">
                    {setSalaryError}
                  </div>
                )}

                {setSalarySuccess && (
                  <div className="mt-4 p-3 rounded-xl bg-[#DDF0DF] border border-[#2E7D32] text-xs font-semibold text-[#2E7D32]">
                    {setSalarySuccess}
                  </div>
                )}

                <form onSubmit={handleSetSalarySubmit} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Basic Pay (₹) *
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="1"
                      value={salaryForm.basic_pay}
                      onChange={(e) => setSalaryForm({ ...salaryForm, basic_pay: e.target.value })}
                      placeholder="e.g. 50000"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      HRA (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={salaryForm.hra}
                      onChange={(e) => setSalaryForm({ ...salaryForm, hra: e.target.value })}
                      placeholder="e.g. 20000"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      DA (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={salaryForm.da}
                      onChange={(e) => setSalaryForm({ ...salaryForm, da: e.target.value })}
                      placeholder="e.g. 5000"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Other Allowances (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={salaryForm.other_allowances}
                      onChange={(e) => setSalaryForm({ ...salaryForm, other_allowances: e.target.value })}
                      placeholder="e.g. 3000"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  {/* Live Total Display */}
                  <div className="p-3.5 rounded-xl bg-[#F7F0DF] border border-[#E8DCC4] flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#5B6470]">Calculated Total:</span>
                    <span className="font-bold text-sm text-[#B4531C] font-mono">
                      {formatINR(liveTotal)} / month
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Effective From *
                    </label>
                    <input
                      type="date"
                      required
                      value={salaryForm.effective_from}
                      onChange={(e) => setSalaryForm({ ...salaryForm, effective_from: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  <p className="text-[11px] text-[#5B6470]">
                    Setting salary adds a new revision, history is never overwritten.
                  </p>
                  <p className="text-[11px] text-[#5B6470]">
                    The salary applies from this date. Payroll uses the newest structure starting on or before the month end. Past payslips are not recalculated.
                  </p>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={setSalaryLoading}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#B4531C] text-white font-semibold text-sm hover:bg-[#974214] transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
                    >
                      {setSalaryLoading ? 'Saving structure...' : 'Save Salary Structure'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Salary History Drawer */}
      {historyEmployee && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="fixed inset-0 bg-black/40 transition-opacity"
            onClick={() => setHistoryEmployee(null)}
          />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-lg bg-[#FFFBF1] border-l border-[#E8DCC4] shadow-xl flex flex-col justify-between p-6 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-y-auto">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[#E8DCC4]">
                  <div>
                    <h3 className="text-lg font-bold text-[#1F2933]">
                      Salary Revision History
                    </h3>
                    <p className="text-xs text-[#5B6470] mt-0.5">
                      {historyEmployee.full_name} ({historyEmployee.team_name || 'No team'})
                    </p>
                  </div>
                  <button
                    onClick={() => setHistoryEmployee(null)}
                    className="p-1.5 rounded-lg text-[#5B6470] hover:bg-[#E8DCC4]/40 transition-colors cursor-pointer"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <div className="mt-4 p-3 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[11px] text-[#5B6470]">
                  Adds a new revision, history is never overwritten.
                </div>

                {historyLoading && (
                  <div className="mt-4 space-y-3">
                    <div className="h-20 bg-[#E8DCC4]/30 rounded-xl animate-pulse" />
                    <div className="h-20 bg-[#E8DCC4]/30 rounded-xl animate-pulse" />
                  </div>
                )}

                {historyError && !historyLoading && (
                  <div className="mt-4 p-4 rounded-xl bg-[#FBE0DD] border border-[#C62828] text-xs text-[#C62828] font-semibold">
                    {historyError}
                  </div>
                )}

                {!historyLoading && !historyError && (
                  <div className="mt-4 space-y-3">
                    {historyList.length === 0 ? (
                      <div className="p-4 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-xs text-[#5B6470] text-center">
                        No previous salary revisions recorded
                      </div>
                    ) : (
                      historyList.map((rev, idx) => (
                        <div
                          key={rev.salary_structure_id || idx}
                          className="p-4 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm text-[#1F2933] font-mono">
                              {formatINR(rev.total_salary)} / mo
                            </span>
                            <span className="text-xs text-[#B4531C] font-semibold">
                              Effective: {formatDate(rev.effective_from)}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs text-[#5B6470]">
                            <div>Basic: <span className="font-mono text-[#1F2933]">{formatINR(rev.basic_pay)}</span></div>
                            <div>HRA: <span className="font-mono text-[#1F2933]">{formatINR(rev.hra)}</span></div>
                            <div>DA: <span className="font-mono text-[#1F2933]">{formatINR(rev.da)}</span></div>
                            <div>Allowances: <span className="font-mono text-[#1F2933]">{formatINR(rev.other_allowances)}</span></div>
                          </div>

                          <div className="pt-2 border-t border-[#E8DCC4]/50 flex items-center justify-between text-[11px] text-[#5B6470]">
                            <span>
                              Set by: {rev.created_by_name || rev.created_by_email || 'Initial setup'}
                            </span>
                            <span>
                              {formatDate(rev.created_at?.split('T')[0])}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
