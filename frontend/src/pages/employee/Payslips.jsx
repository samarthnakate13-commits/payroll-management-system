import React, { useState, useEffect } from 'react';
import { jsPDF } from 'jspdf';
import { apiFetch } from '../../api';
import { formatINR, formatDate } from '../../utils/formatters';
import CustomSelect from '../../components/CustomSelect';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Payslips() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [payrolls, setPayrolls] = useState([]);
  const [selectedYear, setSelectedYear] = useState('');
  const [availableYears, setAvailableYears] = useState([]);
  
  // Selected payroll detail state
  const [selectedPayrollId, setSelectedPayrollId] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [payrollDetail, setPayrollDetail] = useState(null);
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  const fetchPayrolls = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiFetch('/payroll?scope=mine');
      let list = [];
      if (res && Array.isArray(res.data)) {
        list = res.data;
      } else {
        const fallbackRes = await apiFetch('/payroll');
        if (fallbackRes && Array.isArray(fallbackRes.data)) {
          list = fallbackRes.data;
        }
      }
      setPayrolls(list);

      const years = Array.from(new Set(list.map((p) => p.year))).sort((a, b) => b - a);
      setAvailableYears(years);
      if (years.length > 0) {
        setSelectedYear(years[0]);
      }
    } catch (err) {
      console.error('Failed to load payslips:', err);
      setError(err.message || 'Could not load payslips');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayrolls();
  }, []);

  const handleSelectPayroll = async (payrollId) => {
    // If clicking same payroll, toggle breakdown
    if (selectedPayrollId === payrollId) {
      setBreakdownOpen((prev) => !prev);
      return;
    }

    try {
      setSelectedPayrollId(payrollId);
      setDetailLoading(true);
      setBreakdownOpen(true);
      const res = await apiFetch(`/payroll/${payrollId}`);
      setPayrollDetail(res.data);
    } catch (err) {
      console.error('Failed to fetch payslip details:', err);
      alert(err.message || 'Failed to fetch payslip details');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDownloadPDF = () => {
    if (!payrollDetail) return;

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const monthStr = SHORT_MONTHS[payrollDetail.month - 1];
    const fullMonthStr = MONTH_NAMES[payrollDetail.month - 1];
    const yearStr = payrollDetail.year;

    // Yori Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(24);
    doc.setTextColor(180, 83, 28); // #B4531C
    doc.text('Yori', 20, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(91, 100, 112); // #5B6470
    doc.text('Official Payslip', 20, 31);

    // Divider line
    doc.setDrawColor(232, 220, 196); // #E8DCC4
    doc.setLineWidth(0.5);
    doc.line(20, 36, 190, 36);

    // Meta details
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(31, 41, 51);
    doc.text(`Employee: ${payrollDetail.employee_name || 'Employee'}`, 20, 45);
    doc.text(`Pay Period: ${fullMonthStr} ${yearStr}`, 120, 45);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(91, 100, 112);
    doc.text(`Team: ${payrollDetail.team_name || 'General'}`, 20, 52);
    doc.text(`Payment Status: ${payrollDetail.payment_status || 'released'}`, 120, 52);

    // Earnings Table Header
    doc.setFillColor(251, 245, 230); // #FBF5E6
    doc.rect(20, 60, 80, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(31, 41, 51);
    doc.text('EARNINGS', 23, 65.5);
    doc.text('AMOUNT (INR)', 75, 65.5, { align: 'right' });

    // Deductions Table Header
    doc.rect(110, 60, 80, 8, 'F');
    doc.text('DEDUCTIONS', 113, 65.5);
    doc.text('AMOUNT (INR)', 165, 65.5, { align: 'right' });

    // Earnings list
    const basic = Number(payrollDetail.salary_structure?.basic_pay || 0);
    const hra = Number(payrollDetail.salary_structure?.hra || 0);
    const da = Number(payrollDetail.salary_structure?.da || 0);
    const other = Number(payrollDetail.salary_structure?.other_allowances || 0);

    let yEarnings = 75;
    const earningsItems = [
      { name: 'Basic Pay', amount: basic },
      { name: 'House Rent Allowance (HRA)', amount: hra },
      { name: 'Dearness Allowance (DA)', amount: da },
      { name: 'Other Allowances', amount: other },
    ];

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(91, 100, 112);
    earningsItems.forEach((item) => {
      doc.text(item.name, 23, yEarnings);
      doc.text(Number(item.amount).toLocaleString('en-IN'), 95, yEarnings, { align: 'right' });
      yEarnings += 7;
    });

    // Deductions list
    let yDeductions = 75;
    const deductionsList = Array.isArray(payrollDetail.deductions) ? payrollDetail.deductions : [];
    deductionsList.forEach((d) => {
      let label = d.type;
      if (d.type === 'Loss of pay' && payrollDetail.lop_days) {
        label = `Loss of pay (${payrollDetail.lop_days}d absent)`;
      }
      doc.text(label, 113, yDeductions);
      doc.text(Number(d.amount).toLocaleString('en-IN'), 185, yDeductions, { align: 'right' });
      yDeductions += 7;
    });

    const maxColY = Math.max(yEarnings, yDeductions) + 4;
    doc.setDrawColor(232, 220, 196);
    doc.line(20, maxColY, 190, maxColY);

    // Totals line
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(31, 41, 51);
    doc.text('Gross Pay', 23, maxColY + 8);
    doc.text(`INR ${Number(payrollDetail.gross_pay).toLocaleString('en-IN')}`, 95, maxColY + 8, { align: 'right' });

    doc.text('Total Deductions', 113, maxColY + 8);
    doc.text(`INR ${Number(payrollDetail.total_deductions).toLocaleString('en-IN')}`, 185, maxColY + 8, { align: 'right' });

    // Net Pay Box
    doc.setFillColor(253, 232, 215); // #FDE8D7
    doc.roundedRect(20, maxColY + 16, 170, 16, 2, 2, 'F');
    doc.setTextColor(124, 45, 18); // #7C2D12
    doc.setFontSize(12);
    doc.text('NET SALARY PAYABLE', 26, maxColY + 26);
    doc.setFontSize(14);
    doc.text(`INR ${Number(payrollDetail.net_pay).toLocaleString('en-IN')}`, 184, maxColY + 26, { align: 'right' });

    // Save PDF
    const filename = `Yori-Payslip-${monthStr}-${yearStr}.pdf`;
    doc.save(filename);
  };

  const filteredPayrolls = payrolls.filter(
    (p) => !selectedYear || String(p.year) === String(selectedYear)
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-48 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
        <div className="h-64 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-sm">
        <p className="text-base text-[#B71C1C] font-medium mb-4">{error}</p>
        <button
          onClick={fetchPayrolls}
          className="px-5 py-2.5 bg-[#B4531C] hover:bg-[#9A4213] text-white font-medium rounded-xl transition-colors duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  const hasLossOfPay = payrollDetail?.deductions?.some((d) => d.type === 'Loss of pay');

  return (
    <div className="space-y-7 pb-12">
      {/* Header & Year Filter */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-[#1F2933] tracking-tight">
            Payslips
          </h1>
          <p className="text-sm text-[#5B6470] mt-1 font-normal">
            Your monthly salary records
          </p>
        </div>

        {availableYears.length > 0 && (
          <div className="flex items-center gap-2.5">
            <label htmlFor="year-select" className="text-xs font-semibold text-[#5B6470] tracking-wide uppercase">
              Year
            </label>
            <CustomSelect
              id="year-select"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label="Filter payslips by year"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </CustomSelect>
          </div>
        )}
      </div>

      {/* Payslips Table Card */}
      <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 overflow-hidden shadow-sm">
        {filteredPayrolls.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#5B6470]">
            No payroll records found for {selectedYear || 'this period'}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E8DCC4] text-xs text-[#5B6470]">
                  <th className="py-3 pr-4 font-medium">Month</th>
                  <th className="py-3 pr-4 font-medium">Gross pay</th>
                  <th className="py-3 pr-4 font-medium">Deductions</th>
                  <th className="py-3 pr-4 font-medium">Net pay</th>
                  <th className="py-3 pr-4 font-medium">Status</th>
                  <th className="py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCC4]/60">
                {filteredPayrolls.map((p) => {
                  const isSelected = selectedPayrollId === p.payroll_id;
                  const monthName = `${MONTH_NAMES[p.month - 1]} ${p.year}`;

                  return (
                    <tr
                      key={p.payroll_id}
                      className={`transition-colors duration-150 ${
                        isSelected ? 'bg-[#FDE8D7]/30' : 'hover:bg-[#FBF5E6]'
                      }`}
                    >
                      <td className="py-3.5 pr-4 font-medium text-[#1F2933]">
                        {monthName}
                      </td>
                      <td className="py-3.5 pr-4 text-[#5B6470]">
                        {formatINR(p.gross_pay)}
                      </td>
                      <td className="py-3.5 pr-4 text-[#5B6470]">
                        {formatINR(p.total_deductions)}
                      </td>
                      <td className="py-3.5 pr-4 font-bold text-[#1F2933]">
                        {formatINR(p.net_pay)}
                      </td>
                      <td className="py-3.5 pr-4">
                        {p.payment_status === 'held' ? (
                          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[#FFF1C2] text-[#744210] border border-[#B7791F]/30">
                            Payment on hold
                          </span>
                        ) : p.payment_status === 'released' ? (
                          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[#DDF0DF] text-[#1B5E20] border border-[#2E7D32]/30">
                            Paid
                          </span>
                        ) : (
                          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[#FBE0DD] text-[#B71C1C] border border-[#C62828]/30 capitalize">
                            {p.status}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 text-right">
                        <button
                          onClick={() => handleSelectPayroll(p.payroll_id)}
                          className="px-3.5 py-1.5 bg-[#FFFDF8] hover:bg-[#FBF5E6] text-[#1F2933] text-xs font-medium border border-[#E8DCC4] rounded-xl transition-all duration-150"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Breakdown Panel Card (Opens smoothly below the table) */}
      {selectedPayrollId && (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-[#1F2933]">
                Payslip · {MONTH_NAMES[payrollDetail?.month - 1]} {payrollDetail?.year}
              </h2>
              <p className="text-xs text-[#5B6470] mt-1 font-normal">
                Status: {payrollDetail?.status || 'processed'} · Payment {payrollDetail?.payment_status || 'released'}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setBreakdownOpen((prev) => !prev)}
                className="flex items-center gap-2 px-4 py-2 bg-[#FFFDF8] hover:bg-[#FBF5E6] text-[#1F2933] text-xs font-medium border border-[#E8DCC4] rounded-xl transition-all duration-150"
              >
                <span>{breakdownOpen ? 'Hide breakdown' : 'View breakdown'}</span>
                <svg
                  className={`w-4 h-4 transition-transform duration-200 ${
                    breakdownOpen ? 'rotate-180' : ''
                  }`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              <button
                onClick={handleDownloadPDF}
                disabled={!payrollDetail || detailLoading}
                className="px-4 py-2 bg-[#B4531C] hover:bg-[#9A4213] text-white text-xs font-medium rounded-xl transition-all duration-150 disabled:opacity-50"
              >
                Download Payslip
              </button>
            </div>
          </div>

          {/* Grid-based slide animation for breakdown */}
          <div className={breakdownOpen ? 'grid-slide-down' : 'grid-slide-up'}>
            <div className="pt-6">
              {detailLoading ? (
                <div className="h-40 bg-[#E8DCC4]/30 rounded-xl animate-pulse" />
              ) : payrollDetail ? (
                <div className="space-y-6">
                  {/* Two Columns: Earnings and Deductions */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-2 border-t border-[#E8DCC4]">
                    {/* Column 1: Earnings */}
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6470] mb-4">
                        Earnings
                      </h3>
                      <div className="space-y-2.5 text-sm">
                        <div className="flex justify-between text-[#5B6470]">
                          <span>Basic Pay</span>
                          <span className="font-medium text-[#1F2933]">
                            {formatINR(payrollDetail.salary_structure?.basic_pay)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[#5B6470]">
                          <span>House Rent Allowance (HRA)</span>
                          <span className="font-medium text-[#1F2933]">
                            {formatINR(payrollDetail.salary_structure?.hra)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[#5B6470]">
                          <span>Dearness Allowance (DA)</span>
                          <span className="font-medium text-[#1F2933]">
                            {formatINR(payrollDetail.salary_structure?.da)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[#5B6470]">
                          <span>Other Allowances</span>
                          <span className="font-medium text-[#1F2933]">
                            {formatINR(payrollDetail.salary_structure?.other_allowances)}
                          </span>
                        </div>

                        <div className="pt-3 border-t border-[#E8DCC4] flex justify-between font-bold text-[#1F2933]">
                          <span>Gross pay</span>
                          <span>{formatINR(payrollDetail.gross_pay)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Column 2: Deductions */}
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6470] mb-4">
                        Deductions
                      </h3>
                      <div className="space-y-2.5 text-sm">
                        {payrollDetail.deductions?.map((d) => (
                          <div key={d.deduction_id} className="flex justify-between text-[#5B6470]">
                            <div>
                              <span>{d.type}</span>
                              {d.type === 'Loss of pay' && (
                                <p className="text-xs text-[#B71C1C]">
                                  {payrollDetail.lop_days || 1} day{payrollDetail.lop_days > 1 ? 's' : ''} absent without leave
                                </p>
                              )}
                            </div>
                            <span className="font-medium text-[#1F2933]">
                              {formatINR(d.amount)}
                            </span>
                          </div>
                        ))}

                        <div className="pt-3 border-t border-[#E8DCC4] flex justify-between font-bold text-[#1F2933]">
                          <span>Total deductions</span>
                          <span>{formatINR(payrollDetail.total_deductions)}</span>
                        </div>
                      </div>

                      {/* Formula note for Loss of Pay */}
                      {hasLossOfPay && (
                        <div className="mt-4 p-3 bg-[#FFF1C2]/60 border border-[#B7791F]/30 rounded-xl text-xs text-[#744210]">
                          Loss of pay = gross pay / 30 x unpaid absent days
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Net Pay Bar */}
                  <div className="bg-[#FDE8D7] text-[#7C2D12] border border-[#B4531C]/30 rounded-xl p-4 flex items-center justify-between font-bold text-base">
                    <span>Net pay</span>
                    <span className="text-xl">{formatINR(payrollDetail.net_pay)}</span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
