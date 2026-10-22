// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { apiFetch } from '../api';
import {
  getDashboard,
  getApprovals,
  decideApproval,
  getAnomalies,
  decideAnomaly,
  recalculateAnomaly,
} from '../pages/admin/adminApi';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
  default: vi.fn(),
}));

describe('Admin Stage 3b - API Adapter & Wiring Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('1. Dashboard Mapping (including zero-employee case)', () => {
    it('correctly maps normal summary and approvals responses', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint) => {
        const clean = endpoint.replace(/^\/+/, '').replace(/^api\//, '');
        if (clean === 'admin/summary') {
          return Promise.resolve({
            success: true,
            data: {
              employees: { total: 20, active: 20, inactive: 0, on_leave: 0 },
              attention: { pending_leave_leader_hr: 2, pending_anomalies: 3, held_payments: 2 },
              payroll_due: { month: 9, year: 2026, exists: true, run_count: 13 },
              attendance_today: { present: 14, absent: 2, half_day: 1, leave: 1, logged_in: 2 },
              employees_by_department: [
                { department_id: 1, department_name: 'Marketing', count: 4 },
                { department_id: null, department_name: 'No department', count: 2 },
              ],
              budget_vs_actual: [
                { project_id: 1, project_name: 'Campaign Launch', assigned_budget: 3000000, used: 1904500, used_percent: 63, teams: 1 },
                { project_id: 2, project_name: 'Platform Rebuild', assigned_budget: 2500000, used: 1880600, used_percent: 75, teams: 2 },
              ],
              payroll_trend_6m: [
                { year: 2026, month: 9, gross_total: 953200, net_total: 840596, employee_count: 13 },
                { year: 2026, month: 10, gross_total: 1145200, net_total: 1000262.67, employee_count: 15 },
              ],
              awaiting_payment: { count: 15, net_total: 1000262.67 },
            },
          });
        }
        if (clean === 'admin/approvals') {
          return Promise.resolve({
            success: true,
            count: 2,
            data: [
              { key: 'leave-41', type: 'leave', days_waiting: 5 },
              { key: 'correction-31', type: 'correction', days_waiting: 2 },
            ],
          });
        }
        return Promise.reject(new Error('Unexpected endpoint: ' + endpoint));
      });

      const res = await getDashboard();
      expect(res.success).toBe(true);
      const data = res.data;

      // Greeting
      expect(data.greeting.bossName).toBe('Admin');
      expect(data.greeting.pendingApprovalsCount).toBe(2);
      expect(data.greeting.pendingAnomaliesCount).toBe(3);

      // Payroll Due
      expect(data.payrollDue.month).toBe(9);
      expect(data.payrollDue.monthName).toBe('September');
      expect(data.payrollDue.year).toBe(2026);
      expect(data.payrollDue.exists).toBe(true);

      // KPIs
      expect(data.kpis.activeEmployees).toBe(20);
      expect(data.kpis.pendingApprovals).toBe(2);
      expect(data.kpis.anomaliesOnHold).toBe(2);
      expect(data.kpis.awaitingPayment).toBe(15);
      expect(data.kpis.awaitingPaymentNetTotal).toBe(1000262.67);

      // Attendance overview
      expect(data.attendanceOverview.totalEmployees).toBe(20);
      expect(data.attendanceOverview.presentPercentage).toBe(70); // 14 / 20 * 100
      expect(data.attendanceOverview.breakdown.present).toBe(14);
      expect(data.attendanceOverview.breakdown.late).toBe(2); // Awaiting confirmation (logged_in)
      expect(data.attendanceOverview.breakdown.leaveHalf).toBe(2); // half_day(1) + leave(1)
      expect(data.attendanceOverview.breakdown.absent).toBe(2);

      // Employees by department
      expect(data.employeesByDepartment).toEqual([
        { departmentId: 1, department: 'Marketing', count: 4 },
        { departmentId: null, department: 'No department', count: 2 },
      ]);

      // Budget used: 30L + 25L = 55L total; 1904500 + 1880600 = 3785100 used
      expect(data.budgetUsed.usedLakhs).toBe(37.9);
      expect(data.budgetUsed.totalLakhs).toBe(55);
      expect(data.budgetUsed.percentage).toBe(69);

      // Approvals card
      expect(data.approvalsCard.count).toBe(2);
      expect(data.approvalsCard.earliestDaysWaiting).toBe(5);

      // Projects
      expect(data.projects[0]).toEqual({
        id: 1,
        name: 'Campaign Launch',
        budget: 3000000,
        used: 1904500,
        usedPct: 63,
        teams: 1,
      });
      expect(data.projects[0].team).toBeUndefined();
      expect(data.projects[0].leader).toBeUndefined();
      expect(data.projects[0].risk).toBeUndefined();
    });

    it('handles zero active employees gracefully without division by zero', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint) => {
        const clean = endpoint.replace(/^\/+/, '').replace(/^api\//, '');
        if (clean === 'admin/summary') {
          return Promise.resolve({
            success: true,
            data: {
              employees: { total: 0, active: 0, inactive: 0, on_leave: 0 },
              attention: { pending_leave_leader_hr: 0, pending_anomalies: 0, held_payments: 0 },
              payroll_due: { month: 10, year: 2026, exists: false, run_count: 0 },
              attendance_today: { present: 0, absent: 0, half_day: 0, leave: 0, logged_in: 0 },
              employees_by_department: [],
              budget_vs_actual: [],
              payroll_trend_6m: [],
              awaiting_payment: { count: 0, net_total: 0 },
            },
          });
        }
        if (clean === 'admin/approvals') {
          return Promise.resolve({
            success: true,
            count: 0,
            data: [],
          });
        }
        return Promise.reject(new Error('Unexpected endpoint: ' + endpoint));
      });

      const res = await getDashboard();
      expect(res.success).toBe(true);
      expect(res.data.attendanceOverview.totalEmployees).toBe(0);
      expect(res.data.attendanceOverview.presentPercentage).toBe(0);
      expect(res.data.budgetUsed.percentage).toBe(0);
      expect(res.data.approvalsCard.earliestDaysWaiting).toBe('-');
    });
  });

  describe('2. Approvals Key Parsing (Leave vs Correction)', () => {
    it('parses leave key and calls PATCH /leaves/:id with correct body', async () => {
      vi.mocked(apiFetch).mockResolvedValue({
        success: true,
        message: 'Leave request approved',
      });

      // Approve
      await decideApproval('leave-41', 'yes');
      expect(apiFetch).toHaveBeenCalledWith('/leaves/41', {
        method: 'PATCH',
        body: { status: 'approved' },
      });

      // Reject
      await decideApproval('leave-42', 'no');
      expect(apiFetch).toHaveBeenCalledWith('/leaves/42', {
        method: 'PATCH',
        body: { status: 'rejected' },
      });
    });

    it('parses correction key and calls PATCH /attendance/corrections/:id with default note on approve', async () => {
      vi.mocked(apiFetch).mockResolvedValue({
        success: true,
        message: 'Correction approved',
      });

      await decideApproval('correction-31', 'yes');
      expect(apiFetch).toHaveBeenCalledWith('/attendance/corrections/31', {
        method: 'PATCH',
        body: {
          status: 'approved',
          note: 'Approved by Admin',
        },
      });
    });

    it('parses correction key and calls PATCH /attendance/corrections/:id with custom note on reject', async () => {
      vi.mocked(apiFetch).mockResolvedValue({
        success: true,
        message: 'Correction rejected',
      });

      await decideApproval('correction-32', 'no', 'Invalid swipe record');
      expect(apiFetch).toHaveBeenCalledWith('/attendance/corrections/32', {
        method: 'PATCH',
        body: {
          status: 'rejected',
          note: 'Invalid swipe record',
        },
      });
    });
  });

  describe('3. Correction Reject without Note Blocked', () => {
    it('throws when rejecting a correction without a note or with an empty note', async () => {
      await expect(decideApproval('correction-32', 'no', '')).rejects.toThrow(
        /rejection note is required/i
      );
      await expect(decideApproval('correction-32', 'no', '   ')).rejects.toThrow(
        /rejection note is required/i
      );
      await expect(decideApproval('correction-32', 'no')).rejects.toThrow(
        /rejection note is required/i
      );
      expect(apiFetch).not.toHaveBeenCalled();
    });
  });

  describe('4. Anomaly Status Mapping & Sorting', () => {
    it('maps anomaly status to lowercase, calculates whyHeld, and sorts pending first', async () => {
      vi.mocked(apiFetch).mockResolvedValue({
        success: true,
        data: [
          {
            flag_id: 1,
            payroll_id: 101,
            employee_id: 5,
            employee_name: 'Aarav Patel',
            month: 10,
            year: 2026,
            gross_pay: 85000,
            deviation_percent: 25.5,
            status: 'Approved',
            payment_status: 'released',
            resolution_note: 'Verified bonus',
          },
          {
            flag_id: 2,
            payroll_id: 102,
            employee_id: 8,
            employee_name: 'Pooja Iyer',
            month: 10,
            year: 2026,
            gross_pay: 42000,
            deviation_percent: -30.0,
            status: 'pending',
            payment_status: 'held',
            resolution_note: null,
          },
          {
            flag_id: 3,
            payroll_id: 103,
            employee_id: 12,
            employee_name: 'Rohan Mehra',
            month: 10,
            year: 2026,
            gross_pay: 60000,
            deviation_percent: null,
            status: 'Dismissed',
            payment_status: 'released',
            resolution_note: 'First month',
          },
        ],
      });

      const res = await getAnomalies();
      expect(res.success).toBe(true);
      const items = res.data;

      // Pending should be sorted first
      expect(items[0].id).toBe(2);
      expect(items[0].status).toBe('pending');
      expect(items[0].whyHeld).toBe('Gross is 30% lower than the average of earlier months.');

      // Next items by id desc
      expect(items[1].id).toBe(3);
      expect(items[1].status).toBe('dismissed');
      expect(items[1].whyHeld).toBe('Not enough payroll history to compare.');

      expect(items[2].id).toBe(1);
      expect(items[2].status).toBe('approved');
      expect(items[2].whyHeld).toBe('Gross is 25.5% higher than the average of earlier months.');
    });

    it('decideAnomaly calls PATCH /anomalies/:id with status and note', async () => {
      vi.mocked(apiFetch).mockResolvedValue({
        success: true,
        message: 'Anomaly resolved',
        data: { id: 1, status: 'approved' },
      });

      await decideAnomaly(1, 'approve', 'Verified with HR');
      expect(apiFetch).toHaveBeenCalledWith('/anomalies/1', {
        method: 'PATCH',
        body: {
          status: 'approved',
          resolution_note: 'Verified with HR',
        },
      });
    });
  });

  describe('5. Recalculate Anomaly URL', () => {
    it('calls POST /payroll/:payrollId/recalculate', async () => {
      vi.mocked(apiFetch).mockResolvedValue({
        success: true,
        message: 'Recalculated successfully',
        data: { payroll_id: 77 },
      });

      const res = await recalculateAnomaly(77);
      expect(res.success).toBe(true);
      expect(apiFetch).toHaveBeenCalledWith('/payroll/77/recalculate', {
        method: 'POST',
      });
    });
  });
});
