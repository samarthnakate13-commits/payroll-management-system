import React, { useState, useEffect, useRef, useCallback } from 'react';
import { getPayslipDirectory, getEmployeePayrollHistory, getTeams, markPayrollPaid } from '../../pages/admin/adminApi';
import { formatINR } from '../../utils/formatters';
import Card from './ui/Card';
import Button from './ui/Button';
import Chip from './ui/Chip';
import SlideOver from './ui/SlideOver';
import Modal from './ui/Modal';
import Toast from './ui/Toast';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * Determines Payment chip label and color variant.
 * Strict rules:
 * - held: amber
 * - paid: green
 * - awaiting payment (processed + released): peach
 * - pending: neutral (gray)
 * - RED is NEVER used for payment state.
 * - Zero ternary operators.
 */
export function getPaymentState(row) {
  if (!row) {
    return { label: 'Pending', variant: 'gray' };
  }
  if (row.payment_status === 'held' || row.paymentStatus === 'held') {
    return { label: 'Held', variant: 'amber' };
  }
  if (row.status === 'paid') {
    return { label: 'Paid', variant: 'green' };
  }
  if (row.status === 'processed') {
    return { label: 'Awaiting payment', variant: 'peach' };
  }
  return { label: 'Pending', variant: 'gray' };
}

export default function PayslipsDirectory({ selectedMonth, selectedYear, onPayrollUpdated }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);

  // Single payslip mark-paid modal state
  const [markModalOpen, setMarkModalOpen] = useState(false);
  const [rowToMark, setRowToMark] = useState(null);
  const [rowMarkLoading, setRowMarkLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Filters
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [page, setPage] = useState(1);
  const limit = 20;

  // External data
  const [teams, setTeams] = useState([]);
  const [departments, setDepartments] = useState([]);

  // Expandable rows map: { [payrollId]: boolean }
  const [expandedRows, setExpandedRows] = useState({});

  // Employee history panel
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEmployee, setHistoryEmployee] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  const [historyRecords, setHistoryRecords] = useState([]);
  const [historyExpanded, setHistoryExpanded] = useState({});

  // Stale request guard ref
  const reqIdRef = useRef(0);

  // 1. Debounce search input by 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // 2. Fetch teams list once on mount
  useEffect(() => {
    let isMounted = true;
    async function loadTeams() {
      try {
        const res = await getTeams();
        if (isMounted) {
          if (res && res.data) {
            setTeams(res.data);
          }
        }
      } catch (err) {
        console.error('Failed to load teams:', err);
      }
    }
    loadTeams();
    return () => {
      isMounted = false;
    };
  }, []);

  // 3. Reset to page 1 whenever month, year, search, team, department, or payment changes
  useEffect(() => {
    setPage(1);
  }, [selectedMonth, selectedYear, debouncedSearch, teamFilter, departmentFilter, paymentFilter]);

  // 4. Fetch directory data with stale response cancellation
  const fetchDirectory = useCallback(async () => {
    const currentReqId = reqIdRef.current + 1;
    reqIdRef.current = currentReqId;

    setLoading(true);
    setError(null);

    try {
      const params = {
        month: selectedMonth,
        year: selectedYear,
        page: page,
        limit: limit
      };

      if (debouncedSearch.trim() !== '') {
        params.search = debouncedSearch.trim();
      }
      if (teamFilter !== '') {
        params.team_id = teamFilter;
      }
      if (paymentFilter !== '') {
        params.payment_state = paymentFilter;
      }

      const res = await getPayslipDirectory(params);

      // Discard if a newer request was dispatched
      if (currentReqId !== reqIdRef.current) {
        return;
      }

      if (res && res.success) {
        let loadedRows = [];
        if (res.data) {
          loadedRows = res.data;
        }
        setRows(loadedRows);

        let totalCount = 0;
        if (typeof res.total === 'number') {
          totalCount = res.total;
        }
        setTotal(totalCount);

        // Collect distinct departments
        setDepartments((prevDepts) => {
          const deptSet = new Set(prevDepts);
          for (const r of loadedRows) {
            if (r.department_name) {
              deptSet.add(r.department_name);
            }
          }
          return Array.from(deptSet).sort();
        });
      } else {
        setRows([]);
        setTotal(0);
      }
    } catch (err) {
      if (currentReqId === reqIdRef.current) {
        console.error('Failed to fetch payslips directory:', err);
        setError('Could not load payslips directory');
      }
    } finally {
      if (currentReqId === reqIdRef.current) {
        setLoading(false);
      }
    }
  }, [selectedMonth, selectedYear, page, limit, debouncedSearch, teamFilter, paymentFilter]);

  useEffect(() => {
    fetchDirectory();
  }, [fetchDirectory]);

  // 5. Reset all filters
  const handleReset = () => {
    setSearch('');
    setDebouncedSearch('');
    setTeamFilter('');
    setDepartmentFilter('');
    setPaymentFilter('');
    setPage(1);
  };

  // 6. Toggle row expanded state
  const toggleExpand = (payrollId) => {
    setExpandedRows((prev) => {
      const next = { ...prev };
      if (next[payrollId]) {
        delete next[payrollId];
      } else {
        next[payrollId] = true;
      }
      return next;
    });
  };

  // 7. Toggle history row expanded state
  const toggleHistoryExpand = (payrollId) => {
    setHistoryExpanded((prev) => {
      const next = { ...prev };
      if (next[payrollId]) {
        delete next[payrollId];
      } else {
        next[payrollId] = true;
      }
      return next;
    });
  };

  // 8. Open employee history slide-over panel
  const handleOpenHistory = async (emp) => {
    setHistoryEmployee(emp);
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryError(null);
    setHistoryRecords([]);
    setHistoryExpanded({});

    try {
      const res = await getEmployeePayrollHistory(emp.employee_id);
      if (res && res.success) {
        let records = [];
        if (res.data) {
          records = res.data;
        }
        setHistoryRecords(records);
      } else {
        setHistoryRecords([]);
      }
    } catch (err) {
      console.error('Failed to load employee history:', err);
      setHistoryError('Could not load employee payroll history');
    } finally {
      setHistoryLoading(false);
    }
  };

  // 9. Single row mark-paid modal handlers
  const handleOpenMarkPaid = (row) => {
    setRowToMark(row);
    setMarkModalOpen(true);
  };

  const handleExecuteMarkRowPaid = async () => {
    if (!rowToMark) {
      return;
    }
    try {
      setRowMarkLoading(true);
      const res = await markPayrollPaid(rowToMark.payroll_id);
      if (res && res.success) {
        let empName = 'Employee';
        if (rowToMark.full_name) {
          empName = rowToMark.full_name;
        } else if (rowToMark.employee_name) {
          empName = rowToMark.employee_name;
        }
        setToastMessage('Payslip for ' + empName + ' marked as paid.');
        setMarkModalOpen(false);
        setRowToMark(null);
        fetchDirectory();
        if (typeof onPayrollUpdated === 'function') {
          onPayrollUpdated();
        }
      }
    } catch (err) {
      console.error('Failed to mark payslip paid:', err);
      let errMsg = 'Failed to mark payslip as paid';
      if (err.message) {
        errMsg = err.message;
      }
      setToastMessage(errMsg);
    } finally {
      setRowMarkLoading(false);
    }
  };

  // Apply department filter on rows if selected
  let visibleRows = rows;
  if (departmentFilter !== '') {
    visibleRows = rows.filter((r) => r.department_name === departmentFilter);
  }

  // Calculate pagination
  let totalPages = 1;
  if (total > 0) {
    totalPages = Math.ceil(total / limit);
  }

  // Slide-over header text
  let slideTitle = '';
  let slideSubtitle = '';
  if (historyEmployee) {
    if (historyEmployee.full_name) {
      slideTitle = historyEmployee.full_name;
    } else if (historyEmployee.employee_name) {
      slideTitle = historyEmployee.employee_name;
    } else {
      slideTitle = 'Employee';
    }

    let desig = 'Staff';
    if (historyEmployee.designation) {
      desig = historyEmployee.designation;
    }

    let team = 'No team';
    if (historyEmployee.team_name) {
      team = historyEmployee.team_name;
    }
    slideSubtitle = desig + ' • ' + team;
  }

  // Construct table body content using pure if-else
  let tableBodyNode = null;
  if (loading) {
    tableBodyNode = Array.from({ length: 5 }).map((_, idx) => (
      <tr key={'skel-' + idx} className="animate-pulse">
        <td className="py-3 px-4">
          <div className="h-4 bg-[#E8DCC4]/50 rounded w-28 mb-1.5" />
          <div className="h-3 bg-[#E8DCC4]/30 rounded w-20" />
        </td>
        <td className="py-3 px-4">
          <div className="h-3.5 bg-[#E8DCC4]/40 rounded w-16" />
        </td>
        <td className="py-3 px-4 text-right">
          <div className="h-4 bg-[#E8DCC4]/40 rounded w-16 ml-auto" />
        </td>
        <td className="py-3 px-4 text-right">
          <div className="h-4 bg-[#E8DCC4]/40 rounded w-16 ml-auto" />
        </td>
        <td className="py-3 px-4 text-right">
          <div className="h-4 bg-[#E8DCC4]/40 rounded w-16 ml-auto" />
        </td>
        <td className="py-3 px-4 text-center">
          <div className="h-6 bg-[#E8DCC4]/40 rounded-full w-20 mx-auto" />
        </td>
        <td className="py-3 px-4 text-center">
          <div className="h-6 bg-[#E8DCC4]/40 rounded w-16 mx-auto" />
        </td>
        <td className="py-3 px-3 text-center">
          <div className="h-4 w-4 bg-[#E8DCC4]/40 rounded mx-auto" />
        </td>
      </tr>
    ));
  } else if (visibleRows.length === 0) {
    tableBodyNode = (
      <tr>
        <td colSpan="8" className="py-12 text-center text-sm text-[#5B6470]">
          No payslips match these filters
        </td>
      </tr>
    );
  } else {
    tableBodyNode = visibleRows.map((row) => {
      const paymentInfo = getPaymentState(row);
      let isExpanded = false;
      if (expandedRows[row.payroll_id]) {
        isExpanded = true;
      }

      let chevronRotate = '';
      if (isExpanded) {
        chevronRotate = 'rotate-180';
      }

      let empName = 'Staff';
      if (row.full_name) {
        empName = row.full_name;
      } else if (row.employee_name) {
        empName = row.employee_name;
      }

      let empDesig = 'Staff';
      if (row.designation) {
        empDesig = row.designation;
      }

      let teamDisplay = 'No team';
      if (row.team_name) {
        teamDisplay = row.team_name;
      }

      // Extract deductions breakdown
      let deductionsList = [];
      if (row.deductions) {
        deductionsList = row.deductions;
      }
      let pfAmount = 0;
      let taxAmount = 0;
      let lopAmount = 0;

      for (const d of deductionsList) {
        if (d.type === 'PF') {
          pfAmount = d.amount;
        } else if (d.type === 'Tax') {
          taxAmount = d.amount;
        } else if (d.type === 'Loss of pay') {
          lopAmount = d.amount;
        }
      }

      let expandedContentNode = null;
      if (isExpanded) {
        expandedContentNode = (
          <tr className="bg-[#FBF5E6]/40 border-b border-[#E8DCC4]">
            <td colSpan="8" className="py-3 px-5">
              <div className="py-2.5 px-4 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-xs space-y-2 transition-all duration-200 ease-out animate-fadeInUp">
                <div className="flex flex-wrap items-center gap-6 text-[#5B6470]">
                  <span className="font-bold text-[#1F2933]">
                    Deductions Breakdown:
                  </span>
                  <span>
                    PF (7.2%): <strong className="font-mono text-[#1F2933]">{formatINR(pfAmount)}</strong>
                  </span>
                  <span>
                    Tax (4.8%): <strong className="font-mono text-[#1F2933]">{formatINR(taxAmount)}</strong>
                  </span>
                  <span>
                    Loss of pay: <strong className="font-mono text-[#1F2933]">{formatINR(lopAmount)}</strong>
                  </span>
                </div>
                <div className="pt-2 border-t border-[#E8DCC4]/60 text-xs font-mono text-[#5B6470] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Calculation: Gross ({formatINR(row.gross_pay)}) - Deductions ({formatINR(row.total_deductions)}) = Net ({formatINR(row.net_pay)})
                  </span>
                  <span className="text-[#B4531C] font-semibold">
                    Disbursable: {formatINR(row.net_pay)}
                  </span>
                </div>
              </div>
            </td>
          </tr>
        );
      }

      let actionNode = null;
      if (row.status === 'processed' && row.payment_status === 'released') {
        actionNode = (
          <Button
            size="sm"
            variant="outline"
            disabled={rowMarkLoading}
            onClick={() => handleOpenMarkPaid(row)}
          >
            Mark paid
          </Button>
        );
      }

      return (
        <React.Fragment key={row.payroll_id}>
          <tr className="hover:bg-[#FBF5E6]/50 transition-colors">
            {/* Employee Name & Designation */}
            <td className="py-3 px-4">
              <button
                type="button"
                onClick={() => handleOpenHistory(row)}
                className="text-left font-bold text-[#1F2933] hover:text-[#B4531C] transition-colors focus:outline-none focus:underline block cursor-pointer"
              >
                {empName}
              </button>
              <span className="text-xs text-[#5B6470] block">
                {empDesig}
              </span>
            </td>

            {/* Team */}
            <td className="py-3 px-4 text-xs font-medium text-[#5B6470]">
              {teamDisplay}
            </td>

            {/* Gross */}
            <td className="py-3 px-4 text-right font-medium text-[#1F2933] font-mono whitespace-nowrap">
              {formatINR(row.gross_pay)}
            </td>

            {/* Deductions */}
            <td className="py-3 px-4 text-right font-medium text-[#5B6470] font-mono whitespace-nowrap">
              {formatINR(row.total_deductions)}
            </td>

            {/* Net */}
            <td className="py-3 px-4 text-right font-bold text-[#B4531C] font-mono whitespace-nowrap">
              {formatINR(row.net_pay)}
            </td>

            {/* Payment Chip */}
            <td className="py-3 px-4 text-center whitespace-nowrap">
              <Chip variant={paymentInfo.variant}>
                {paymentInfo.label}
              </Chip>
            </td>

            {/* Action */}
            <td className="py-3 px-4 text-center whitespace-nowrap">
              {actionNode}
            </td>

            {/* Chevron Toggle */}
            <td className="py-3 px-3 text-center whitespace-nowrap">
              <button
                type="button"
                onClick={() => toggleExpand(row.payroll_id)}
                aria-label="Toggle deductions breakdown"
                className="p-1.5 text-[#5B6470] hover:text-[#1F2933] hover:bg-[#FBEADB] rounded-lg transition-colors focus:outline-none cursor-pointer"
              >
                <svg
                  className={'w-4 h-4 transform transition-transform duration-200 ' + chevronRotate}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            </td>
          </tr>

          {expandedContentNode}
        </React.Fragment>
      );
    });
  }

  // Construct SlideOver history body using pure if-else
  let historyBodyNode = null;
  if (historyLoading) {
    historyBodyNode = (
      <div className="space-y-3 py-4">
        <div className="h-16 bg-[#FBEADB]/30 border border-[#E8DCC4] rounded-xl animate-pulse" />
        <div className="h-16 bg-[#FBEADB]/30 border border-[#E8DCC4] rounded-xl animate-pulse" />
        <div className="h-16 bg-[#FBEADB]/30 border border-[#E8DCC4] rounded-xl animate-pulse" />
      </div>
    );
  } else if (historyError) {
    historyBodyNode = (
      <div className="p-4 text-center text-xs text-[#C62828] bg-[#FBEADB]/40 rounded-xl">
        <p className="mb-2">{historyError}</p>
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            if (historyEmployee) {
              handleOpenHistory(historyEmployee);
            }
          }}
        >
          Retry
        </Button>
      </div>
    );
  } else if (historyRecords.length === 0) {
    historyBodyNode = (
      <div className="py-12 text-center text-xs text-[#5B6470]">
        No payslips yet
      </div>
    );
  } else {
    historyBodyNode = (
      <div className="space-y-3">
        {historyRecords.map((item) => {
          const payState = getPaymentState(item);
          let isHistExpanded = false;
          if (historyExpanded[item.payroll_id]) {
            isHistExpanded = true;
          }

          let toggleText = 'View breakdown';
          let histRotate = '';
          if (isHistExpanded) {
            toggleText = 'Hide breakdown';
            histRotate = 'rotate-180';
          }

          let hDeductions = [];
          if (item.deductions) {
            hDeductions = item.deductions;
          }
          let hPf = 0;
          let hTax = 0;
          let hLop = 0;

          for (const d of hDeductions) {
            if (d.type === 'PF') {
              hPf = d.amount;
            } else if (d.type === 'Tax') {
              hTax = d.amount;
            } else if (d.type === 'Loss of pay') {
              hLop = d.amount;
            }
          }

          let monthName = 'Month ' + item.month;
          if (MONTH_NAMES[item.month - 1]) {
            monthName = MONTH_NAMES[item.month - 1];
          }

          let historyBreakdownNode = null;
          if (isHistExpanded) {
            historyBreakdownNode = (
              <div className="mt-2 p-2.5 bg-[#FBF5E6]/60 border border-[#E8DCC4] rounded-lg text-[11px] space-y-1.5 animate-fadeInUp">
                <div className="flex flex-wrap items-center justify-between text-[#5B6470]">
                  <span>PF: <strong className="font-mono text-[#1F2933]">{formatINR(hPf)}</strong></span>
                  <span>Tax: <strong className="font-mono text-[#1F2933]">{formatINR(hTax)}</strong></span>
                  <span>LOP: <strong className="font-mono text-[#1F2933]">{formatINR(hLop)}</strong></span>
                </div>
                <div className="pt-1 border-t border-[#E8DCC4]/60 text-[10px] font-mono text-[#5B6470]">
                  Gross ({formatINR(item.gross_pay)}) - Deductions ({formatINR(item.total_deductions)}) = Net ({formatINR(item.net_pay)})
                </div>
              </div>
            );
          }

          return (
            <div
              key={item.payroll_id}
              className="p-3.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl space-y-2 hover:border-[#B4531C]/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-xs text-[#1F2933]">
                  {monthName} {item.year}
                </span>
                <Chip variant={payState.variant}>
                  {payState.label}
                </Chip>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs pt-1 border-t border-[#E8DCC4]/50">
                <div>
                  <span className="text-[10px] text-[#5B6470] block">Gross</span>
                  <span className="font-semibold text-[#1F2933] font-mono">
                    {formatINR(item.gross_pay)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#5B6470] block">Deductions</span>
                  <span className="font-medium text-[#5B6470] font-mono">
                    {formatINR(item.total_deductions)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#5B6470] block">Net</span>
                  <span className="font-bold text-[#B4531C] font-mono">
                    {formatINR(item.net_pay)}
                  </span>
                </div>
              </div>

              {/* Breakdown Toggle */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => toggleHistoryExpand(item.payroll_id)}
                  className="text-[11px] font-semibold text-[#B4531C] hover:underline flex items-center gap-1 focus:outline-none cursor-pointer"
                >
                  <span>{toggleText}</span>
                  <svg
                    className={'w-3 h-3 transform transition-transform duration-200 ' + histRotate}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {historyBreakdownNode}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Main table container node
  let mainTableNode = null;
  if (error) {
    mainTableNode = (
      <div className="p-8 text-center bg-[#FBEADB]/30 border border-[#E8DCC4] rounded-2xl my-2">
        <p className="text-sm font-medium text-[#C62828] mb-3">{error}</p>
        <Button variant="primary" size="sm" onClick={fetchDirectory}>
          Retry
        </Button>
      </div>
    );
  } else {
    mainTableNode = (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-[#E8DCC4] text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Team</th>
              <th className="py-3 px-4 text-right">Gross</th>
              <th className="py-3 px-4 text-right">Deductions</th>
              <th className="py-3 px-4 text-right">Net</th>
              <th className="py-3 px-4 text-center">Payment</th>
              <th className="py-3 px-4 text-center">Action</th>
              <th className="py-3 px-3 w-10 text-center" aria-label="Expand row" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8DCC4] transition-opacity duration-180">
            {tableBodyNode}
          </tbody>
        </table>
      </div>
    );
  }

  // Format single row confirmation text
  let rowConfirmText = 'Confirm payment for this employee.';
  if (rowToMark) {
    let rName = 'Employee';
    if (rowToMark.full_name) {
      rName = rowToMark.full_name;
    } else if (rowToMark.employee_name) {
      rName = rowToMark.employee_name;
    }
    let mLabel = 'Month ' + (rowToMark.month || selectedMonth);
    const mNum = rowToMark.month || selectedMonth;
    if (mNum >= 1 && mNum <= 12) {
      mLabel = MONTH_NAMES[mNum - 1];
    }
    const yVal = rowToMark.year || selectedYear;
    rowConfirmText = 'Confirm you have sent salary (' + formatINR(rowToMark.net_pay) + ') for ' + rName + ' (' + mLabel + ' ' + yVal + ') through your bank. Yori only records it; it does not move money.';
  }

  return (
    <>
      <Card
        title="Payslips Directory"
        subtitle="Finalized salary records for active personnel"
      >
        {/* FILTER BAR: h-9 controls, same radius (rounded-xl) and border (#E8DCC4) */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* 1. Search input */}
            <div className="relative">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee name"
                className="h-9 px-3 w-48 sm:w-56 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-xs text-[#1F2933] placeholder-[#5B6470] focus:outline-none focus:border-[#B4531C] shadow-xs transition-colors"
              />
            </div>

            {/* 2. Team select */}
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              aria-label="Filter by team"
              className="app-select !h-9 !min-h-[36px] py-0 text-xs rounded-xl shadow-xs"
            >
              <option value="">All teams</option>
              {teams.map((t) => (
                <option key={t.team_id} value={t.team_id}>
                  {t.team_name}
                </option>
              ))}
            </select>

            {/* 3. Department select */}
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              aria-label="Filter by department"
              className="app-select !h-9 !min-h-[36px] py-0 text-xs rounded-xl shadow-xs"
            >
              <option value="">All departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            {/* 4. Payment select */}
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              aria-label="Filter by payment state"
              className="app-select !h-9 !min-h-[36px] py-0 text-xs rounded-xl shadow-xs"
            >
              <option value="">All</option>
              <option value="pending">Pending</option>
              <option value="awaiting">Awaiting payment</option>
              <option value="held">Held</option>
              <option value="paid">Paid</option>
            </select>

            {/* 5. Reset button */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleReset}
              className="!h-9 rounded-xl border-[#E8DCC4] text-[#5B6470] hover:text-[#1F2933] hover:bg-[#FBEADB]/60"
            >
              Reset
            </Button>
          </div>

          {/* 6. Showing count */}
          <div className="text-xs text-[#5B6470] font-medium ml-auto">
            Showing {visibleRows.length} of {total}
          </div>
        </div>

        {/* TABLE CONTENT */}
        {mainTableNode}

        {/* PAGINATION: Previous / Next buttons & Page X of Z */}
        <div className="flex items-center justify-between pt-4 mt-2 border-t border-[#E8DCC4]">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
          >
            Previous
          </Button>

          <span className="text-xs font-medium text-[#5B6470]">
            Page {page} of {totalPages}
          </span>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || loading}
          >
            Next
          </Button>
        </div>
      </Card>

      {/* EMPLOYEE HISTORY SLIDE-OVER PANEL */}
      <SlideOver
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={slideTitle}
        subtitle={slideSubtitle}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#E8DCC4]">
            <h3 className="text-xs font-bold text-[#1F2933] uppercase tracking-wider">
              Payroll History (Newest First)
            </h3>
            <span className="text-xs text-[#5B6470] font-mono">
              {historyRecords.length} records
            </span>
          </div>

          {historyBodyNode}
        </div>
      </SlideOver>

      {/* Single payslip mark-paid confirm modal */}
      <Modal
        isOpen={markModalOpen}
        onClose={() => {
          if (!rowMarkLoading) {
            setMarkModalOpen(false);
            setRowToMark(null);
          }
        }}
        title="Mark Payslip as Paid"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#5B6470] leading-relaxed">
            {rowConfirmText}
          </p>
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E8DCC4]">
            <Button
              variant="outline"
              disabled={rowMarkLoading}
              onClick={() => {
                setMarkModalOpen(false);
                setRowToMark(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={rowMarkLoading}
              onClick={handleExecuteMarkRowPaid}
            >
              Confirm mark paid
            </Button>
          </div>
        </div>
      </Modal>

      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
    </>
  );
}
