// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { apiFetch } from '../api';
import {
  getPayrollData,
  runPayroll,
  markMonthPaid,
  markPayrollPaid,
} from '../pages/admin/adminApi';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
  default: vi.fn(),
}));

describe('Admin Stage 4 - Payroll API Adapter & Operations Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('1. Overview-to-Page Mapping (Normal Month)', () => {
    it('correctly maps normal month overview and preflight responses', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint, options) => {
        const clean = endpoint.replace(/^\/+/, '').replace(/^api\//, '');
        if (clean.startsWith('payroll/overview')) {
          expect(clean).toContain('month=10');
          expect(clean).toContain('year=2026');
          return Promise.resolve({
            success: true,
            data: {
              months: [
                { month: 10, year: 2026 },
                { month: 9, year: 2026 },
                { month: 8, year: 2026 },
              ],
              selected: {
                month: 10,
                year: 2026,
                exists: true,
              },
              overview: {
                total_gross: 1145200,
                total_deductions: 144937.33,
                net_payable: 1000262.67,
                employee_count: 15,
              },
              salary_ranges: [
                { range: 'Under 40K', count: 1 },
                { range: '40K-60K', count: 3 },
                { range: '60K-80K', count: 4 },
                { range: '80K-1L', count: 5 },
                { range: '1L and above', count: 2 },
              ],
              by_team: [
                { id: 1, name: 'Core Team', members: 6, gross: 506000, net: 442000 },
                { id: 2, name: 'Ops Team', members: 9, gross: 639200, net: 558262.67 },
              ],
              by_department: [
                { id: 1, name: 'Engineering', members: 10, gross: 800000, net: 700000 },
                { id: 2, name: 'Marketing', members: 5, gross: 345200, net: 300262.67 },
              ],
              lop: {
                employee_count: 1,
                total_amount: 4933.33,
              },
              trend_6m: [
                { year: 2026, month: 8, gross_total: 953200, net_total: 840596, employee_count: 13 },
                { year: 2026, month: 9, gross_total: 953200, net_total: 840596, employee_count: 13 },
                { year: 2026, month: 10, gross_total: 1145200, net_total: 1000262.67, employee_count: 15 },
              ],
              forecast: {
                estimated_gross: 1017200,
                estimated_net: 893818.22,
                diff_percent: -11.2,
                months_used: 3,
                available: true,
              },
            },
          });
        }

        if (clean.startsWith('payroll/preflight')) {
          expect(clean).toContain('month=10');
          expect(clean).toContain('year=2026');
          return Promise.resolve({
            success: true,
            data: {
              ready_to_run: true,
              checks: [
                {
                  code: 'NO_SALARY_STRUCTURE',
                  label: 'Salary structure assigned',
                  status: 'ok',
                  count: 0,
                  items: [],
                },
                {
                  code: 'PENDING_LEAVE',
                  label: 'Approved leaves pending deduction',
                  status: 'warn',
                  count: 4,
                  items: ['Alice Smith', 'Bob Jones', 'Charlie Brown', 'Dave Miller'],
                },
                {
                  code: 'UNRESOLVED_ANOMALIES',
                  label: 'Unresolved anomalies on hold',
                  status: 'block',
                  count: 1,
                  items: ['Eve White'],
                },
              ],
            },
          });
        }

        return Promise.reject(new Error('Unexpected endpoint: ' + endpoint));
      });

      const res = await getPayrollData(10, 2026);
      expect(res.success).toBe(true);
      const d = res.data;

      // Months
      expect(d.months).toHaveLength(3);
      expect(d.months[0]).toEqual({ month: 10, year: 2026, label: 'October 2026' });

      // Selected
      expect(d.selectedMonth).toBe(10);
      expect(d.selectedYear).toBe(2026);
      expect(d.selected.exists).toBe(true);

      // Overview
      expect(d.overview.totalGross).toBe(1145200);
      expect(d.overview.netPayable).toBe(1000262.67);
      expect(d.overview.totalDeductions).toBe(144937.33);

      // Salary ranges
      expect(d.salaryRanges).toHaveLength(5);
      expect(d.salaryRanges[0].range).toBe('Under 40K');
      expect(d.salaryRanges[0].count).toBe(1);

      // Company payroll 6m
      expect(d.companyPayroll6m).toHaveLength(3);
      expect(d.companyPayroll6m[0].month).toBe('Aug');
      expect(d.companyPayroll6m[0].gross).toBe(953200);
      expect(d.companyPayroll6m[2].month).toBe('Oct');
      expect(d.companyPayroll6m[2].gross).toBe(1145200);

      // Breakdown
      expect(d.payrollByTeam).toHaveLength(2);
      expect(d.payrollByDepartment).toHaveLength(2);

      // Loss of Pay
      expect(d.lossOfPay.count).toBe(1);
      expect(d.lossOfPay.totalDeducted).toBe(4933.33);
      expect(d.lossOfPay.note).toBe('1 employee(s) had unapproved absences in October');

      // Forecast
      expect(d.nextMonthForecast.available).toBe(true);
      expect(d.nextMonthForecast.estimatedGross).toBe(1017200);
      expect(d.nextMonthForecast.diffPercent).toBe(-11.2);
    });
  });

  describe('2. Overview-to-Page Mapping (Empty Month)', () => {
    it('returns zeros and empty arrays without errors or division by zero', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint) => {
        const clean = endpoint.replace(/^\/+/, '').replace(/^api\//, '');
        if (clean.startsWith('payroll/overview')) {
          return Promise.resolve({
            success: true,
            data: {
              months: [{ month: 10, year: 2026 }],
              selected: {
                month: 1,
                year: 2020,
                exists: false,
              },
              overview: {
                total_gross: 0,
                total_deductions: 0,
                net_payable: 0,
                employee_count: 0,
              },
              salary_ranges: [
                { range: 'Under 40K', count: 0 },
                { range: '40K-60K', count: 0 },
                { range: '60K-80K', count: 0 },
                { range: '80K-1L', count: 0 },
                { range: '1L and above', count: 0 },
              ],
              by_team: [],
              by_department: [],
              lop: {
                employee_count: 0,
                total_amount: 0,
              },
              trend_6m: [],
              forecast: {
                estimated_gross: 0,
                estimated_net: 0,
                diff_percent: null,
                months_used: 0,
                available: false,
              },
            },
          });
        }

        if (clean.startsWith('payroll/preflight')) {
          return Promise.resolve({
            success: true,
            data: {
              ready_to_run: true,
              checks: [],
            },
          });
        }

        return Promise.reject(new Error('Unexpected endpoint: ' + endpoint));
      });

      const res = await getPayrollData(1, 2020);
      expect(res.success).toBe(true);
      const d = res.data;

      expect(d.selected.exists).toBe(false);
      expect(d.overview.totalGross).toBe(0);
      expect(d.overview.netPayable).toBe(0);
      expect(d.overview.totalDeductions).toBe(0);
      expect(d.payrollByTeam).toHaveLength(0);
      expect(d.payrollByDepartment).toHaveLength(0);
      expect(d.companyPayroll6m).toHaveLength(0);
      expect(d.lossOfPay.count).toBe(0);
      expect(d.lossOfPay.totalDeducted).toBe(0);
      expect(d.lossOfPay.note).toBe('No loss of pay this month');
      expect(d.nextMonthForecast.available).toBe(false);
      expect(d.nextMonthForecast.estimatedGross).toBe(0);
      expect(d.nextMonthForecast.diffPercent).toBeNull();
    });
  });

  describe('3. Preflight Status Mapping and Note Building', () => {
    it('correctly maps ok, warn, block statuses and formats notes for top-3 + more', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint) => {
        const clean = endpoint.replace(/^\/+/, '').replace(/^api\//, '');
        if (clean.startsWith('payroll/overview')) {
          return Promise.resolve({
            success: true,
            data: {
              months: [],
              selected: { month: 10, year: 2026, exists: true },
              overview: { total_gross: 0, total_deductions: 0, net_payable: 0, employee_count: 0 },
              salary_ranges: [],
              by_team: [],
              by_department: [],
              lop: { employee_count: 0, total_amount: 0 },
              trend_6m: [],
              forecast: { estimated_gross: 0, estimated_net: 0, diff_percent: null, months_used: 0, available: false },
            },
          });
        }

        if (clean.startsWith('payroll/preflight')) {
          return Promise.resolve({
            success: true,
            data: {
              ready_to_run: false,
              checks: [
                {
                  label: 'Clear Check',
                  status: 'ok',
                  items: [],
                },
                {
                  label: 'Small Warning',
                  status: 'warn',
                  items: ['Emp One', 'Emp Two'],
                },
                {
                  label: 'Large Warning',
                  status: 'warn',
                  items: ['Emp One', 'Emp Two', 'Emp Three', 'Emp Four', 'Emp Five'],
                },
                {
                  label: 'Critical Block',
                  status: 'block',
                  items: ['Pending Anomaly #1'],
                },
              ],
            },
          });
        }

        return Promise.reject(new Error('Unexpected endpoint: ' + endpoint));
      });

      const res = await getPayrollData(10, 2026);
      expect(res.success).toBe(true);
      const checks = res.data.preflightChecks;

      expect(checks).toHaveLength(4);

      // Check 1: ok with empty items -> 'All clear'
      expect(checks[0].item).toBe('Clear Check');
      expect(checks[0].status).toBe('ok');
      expect(checks[0].note).toBe('All clear');

      // Check 2: 2 items -> 'Emp One, Emp Two'
      expect(checks[1].item).toBe('Small Warning');
      expect(checks[1].status).toBe('warn');
      expect(checks[1].note).toBe('Emp One, Emp Two');

      // Check 3: 5 items -> 'Emp One, Emp Two, Emp Three and 2 more'
      expect(checks[2].item).toBe('Large Warning');
      expect(checks[2].status).toBe('warn');
      expect(checks[2].note).toBe('Emp One, Emp Two, Emp Three and 2 more');

      // Check 4: 1 item with block status
      expect(checks[3].item).toBe('Critical Block');
      expect(checks[3].status).toBe('block');
      expect(checks[3].note).toBe('Pending Anomaly #1');
    });
  });

  describe('4. Run Payroll 409 -> Confirm -> Resend with confirm_current_month', () => {
    it('catches 409 CONFIRM_CURRENT_MONTH code and resends with confirm_current_month: true', async () => {
      let callCount = 0;
      vi.mocked(apiFetch).mockImplementation((endpoint, options) => {
        callCount += 1;
        expect(endpoint).toBe('/payroll/run');
        expect(options.method).toBe('POST');

        if (callCount === 1) {
          expect(options.body).toEqual({ month: 10, year: 2026 });
          const err = new Error('This month has not ended yet.');
          err.status = 409;
          err.data = {
            success: false,
            code: 'CONFIRM_CURRENT_MONTH',
            message: 'This month has not ended yet.',
          };
          return Promise.reject(err);
        }

        if (callCount === 2) {
          expect(options.body).toEqual({
            month: 10,
            year: 2026,
            confirm_current_month: true,
          });
          return Promise.resolve({
            success: true,
            data: {
              created: 15,
              already_existing: 0,
              skipped_no_salary: 0,
              anomaly_detection: true,
            },
          });
        }

        return Promise.reject(new Error('Unexpected call'));
      });

      // First call: without confirm
      let firstError = null;
      try {
        await runPayroll(10, 2026, false);
      } catch (err) {
        firstError = err;
      }

      expect(firstError).not.toBeNull();
      expect(firstError.status).toBe(409);
      expect(firstError.code).toBe('CONFIRM_CURRENT_MONTH');

      // User confirms dialog -> second call with confirm_current_month: true
      const secondRes = await runPayroll(10, 2026, true);
      expect(secondRes.success).toBe(true);
      expect(secondRes.data.created).toBe(15);
      expect(secondRes.data.anomaly_detection).toBe(true);
    });
  });

  describe('5. Mark Paid URL and Body Tests', () => {
    it('markMonthPaid calls POST /payroll/mark-paid with integer month and year', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint, options) => {
        expect(endpoint).toBe('/payroll/mark-paid');
        expect(options.method).toBe('POST');
        expect(options.body).toEqual({ month: 10, year: 2026 });
        return Promise.resolve({
          success: true,
          data: {
            marked_paid: 14,
            skipped_held: 1,
            already_paid: 0,
          },
        });
      });

      const res = await markMonthPaid('10', '2026');
      expect(res.success).toBe(true);
      expect(res.data.marked_paid).toBe(14);
      expect(res.data.skipped_held).toBe(1);
    });

    it('markPayrollPaid calls PATCH /payroll/:id/mark-paid', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint, options) => {
        expect(endpoint).toBe('/payroll/42/mark-paid');
        expect(options.method).toBe('PATCH');
        return Promise.resolve({
          success: true,
          data: {
            payroll_id: 42,
            payment_status: 'paid',
          },
        });
      });

      const res = await markPayrollPaid(42);
      expect(res.success).toBe(true);
      expect(res.data.payroll_id).toBe(42);
    });
  });

  describe('6. Forecast Unavailable State', () => {
    it('handles forecast available: false properly', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint) => {
        const clean = endpoint.replace(/^\/+/, '').replace(/^api\//, '');
        if (clean.startsWith('payroll/overview')) {
          return Promise.resolve({
            success: true,
            data: {
              months: [{ month: 1, year: 2026 }],
              selected: { month: 1, year: 2026, exists: true },
              overview: { total_gross: 500000, total_deductions: 60000, net_payable: 440000, employee_count: 5 },
              salary_ranges: [],
              by_team: [],
              by_department: [],
              lop: { employee_count: 0, total_amount: 0 },
              trend_6m: [{ year: 2026, month: 1, gross_total: 500000, net_total: 440000, employee_count: 5 }],
              forecast: {
                estimated_gross: 0,
                estimated_net: 0,
                diff_percent: null,
                months_used: 1,
                available: false,
              },
            },
          });
        }
        if (clean.startsWith('payroll/preflight')) {
          return Promise.resolve({ success: true, data: { ready_to_run: true, checks: [] } });
        }
        return Promise.reject(new Error('Unexpected endpoint: ' + endpoint));
      });

      const res = await getPayrollData(1, 2026);
      expect(res.success).toBe(true);
      expect(res.data.nextMonthForecast.available).toBe(false);
      expect(res.data.nextMonthForecast.diffPercent).toBeNull();
    });
  });
});
