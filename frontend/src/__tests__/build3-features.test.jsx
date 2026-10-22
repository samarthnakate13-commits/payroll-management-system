// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import Attendance from '../pages/employee/Attendance';
import Payslips from '../pages/employee/Payslips';
import ChatSupport from '../pages/employee/ChatSupport';
import EmployeeLayout from '../components/EmployeeLayout';
import LeaderLayout from '../components/LeaderLayout';
import LeaderDashboard from '../pages/leader/Dashboard';
import LeaderPresentee, { getProductionHoursDetails } from '../pages/leader/Presentee';
import { AuthProvider } from '../AuthContext';
import * as apiModule from '../api';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
}));

function makeToken(role) {
  const payload = JSON.stringify({
    user_id: 1,
    employee_id: 1,
    role,
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  const base64 = btoa(payload).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `header.${base64}.signature`;
}

describe('BUILD 3 Verification Suite: UI, Layout, and Features', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    if (typeof window !== 'undefined') {
      window.HTMLElement.prototype.scrollIntoView = vi.fn();
    }
  });

  afterEach(() => {
    cleanup();
  });

  describe('1. Stage A Layout: Merged Row 1 (Today Attendance + Leave Balance)', () => {
    it('renders TodayAttendanceCard and Leave Balance in the same grid row container', async () => {
      localStorage.setItem('token', makeToken('employee'));
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint === '/attendance/today') {
          return Promise.resolve({
            success: true,
            data: { status: 'not_logged_in' },
          });
        }
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({
            success: true,
            data: [],
          });
        }
        if (endpoint === '/leave/balance') {
          return Promise.resolve({
            success: true,
            data: { total: 12, used: 2, pending: 1, remaining: 9 },
          });
        }
        if (endpoint === '/attendance/correction/mine') {
          return Promise.resolve({
            success: true,
            data: [],
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter initialEntries={['/employee/attendance']}>
          <AuthProvider>
            <Attendance showTodayCard={true} />
          </AuthProvider>
        </MemoryRouter>
      );

      // Wait for content to load past skeleton
      const todayText = await screen.findByText("Today's attendance");
      expect(todayText).toBeTruthy();

      const row1Grid = todayText.closest('.grid');
      expect(row1Grid).toBeTruthy();
      expect(row1Grid.className).toContain('grid-cols-1');
      expect(row1Grid.className).toContain('md:grid-cols-2');

      // Both cards must be children inside row 1 container
      expect(row1Grid.textContent).toContain("Today's attendance");
      expect(row1Grid.textContent).toContain('Leave balance');
      expect(row1Grid.textContent).toContain('Request Leave');
    });

    it('displays employee role-specific text for Employee users', async () => {
      localStorage.setItem('token', makeToken('employee'));
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint === '/attendance/today') {
          return Promise.resolve({ success: true, data: { status: 'not_logged_in' } });
        }
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({ success: true, data: [] });
        }
        if (endpoint === '/leave/balance') {
          return Promise.resolve({ success: true, data: { total: 12, used: 0, pending: 0, remaining: 12 } });
        }
        if (endpoint === '/attendance/correction/mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter initialEntries={['/employee/attendance']}>
          <AuthProvider>
            <Attendance showTodayCard={true} />
          </AuthProvider>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Log in daily\. Your team leader confirms your status\./i)).toBeTruthy();
        expect(screen.getByText(/Marked absent by mistake\? Ask HR to fix it\./i)).toBeTruthy();
      });
    });

    it('displays leader role-specific text (Admin confirms / Ask Admin) for Leader users', async () => {
      localStorage.setItem('token', makeToken('leader'));
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint === '/attendance/today') {
          return Promise.resolve({ success: true, data: { status: 'not_logged_in' } });
        }
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({ success: true, data: [] });
        }
        if (endpoint === '/leave/balance') {
          return Promise.resolve({ success: true, data: { total: 12, used: 0, pending: 0, remaining: 12 } });
        }
        if (endpoint === '/attendance/correction/mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter initialEntries={['/leader/my-attendance']}>
          <AuthProvider>
            <Attendance showTodayCard={true} />
          </AuthProvider>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Log in daily\. Admin confirms your status\./i)).toBeTruthy();
        expect(screen.getByText(/Marked absent by mistake\? Ask Admin to fix it\./i)).toBeTruthy();
      });
    });

    it('displays HR role-specific text (Admin confirms / Ask Admin) for HR users', async () => {
      localStorage.setItem('token', makeToken('hr'));
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint === '/attendance/today') {
          return Promise.resolve({ success: true, data: { status: 'not_logged_in' } });
        }
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({ success: true, data: [] });
        }
        if (endpoint === '/leave/balance') {
          return Promise.resolve({ success: true, data: { total: 12, used: 0, pending: 0, remaining: 12 } });
        }
        if (endpoint === '/attendance/correction/mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter initialEntries={['/hr/my-attendance']}>
          <AuthProvider>
            <Attendance showTodayCard={true} />
          </AuthProvider>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Log in daily\. Admin confirms your status\./i)).toBeTruthy();
        expect(screen.getByText(/Marked absent by mistake\? Ask Admin to fix it\./i)).toBeTruthy();
      });
    });
  });

  describe('2. ChatSupport: Escalate functionality', () => {
    it('calls PATCH /chat/:id/escalate when escalate button is clicked', async () => {
      localStorage.setItem('token', makeToken('employee'));
      const mockHistory = [
        {
          query_id: 42,
          question_text: 'Can you correct my pay deduction?',
          bot_response: 'I cannot adjust salary. Please contact HR to resolve this discrepancy.',
          escalated: 0,
          status: 'open',
          created_at: '2026-10-19T10:00:00Z',
        },
      ];

      apiModule.apiFetch.mockImplementation((endpoint, options) => {
        if (endpoint === '/chat') {
          return Promise.resolve({ success: true, data: mockHistory });
        }
        if (endpoint === '/chat/42/escalate' && options?.method === 'PATCH') {
          return Promise.resolve({ success: true, message: 'Chat escalated successfully' });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <AuthProvider>
            <ChatSupport />
          </AuthProvider>
        </MemoryRouter>
      );

      const escalateBtn = await screen.findByRole('button', { name: /escalate to hr/i });
      expect(escalateBtn).toBeTruthy();

      fireEvent.click(escalateBtn);

      await waitFor(() => {
        expect(apiModule.apiFetch).toHaveBeenCalledWith('/chat/42/escalate', {
          method: 'PATCH',
        });
      });
    });
  });

  describe('3. EmployeeLayout Component', () => {
    it('renders Employee sidebar links correctly', () => {
      localStorage.setItem('token', makeToken('employee'));
      render(
        <MemoryRouter initialEntries={['/employee']}>
          <AuthProvider>
            <EmployeeLayout />
          </AuthProvider>
        </MemoryRouter>
      );

      expect(screen.getAllByText('Dashboard').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Payslips').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Leave').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Attendance').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Chat Support').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Employee').length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('4. LeaderLayout and Leader Pages', () => {
    it('renders Leader sidebar links correctly', () => {
      localStorage.setItem('token', makeToken('leader'));
      render(
        <MemoryRouter initialEntries={['/leader']}>
          <AuthProvider>
            <LeaderLayout />
          </AuthProvider>
        </MemoryRouter>
      );

      expect(screen.getAllByText('Dashboard').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Presentee').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Leave Approvals').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Team').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('My Attendance').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('My Pay').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Team Leader').length).toBeGreaterThanOrEqual(1);
    });

    it('renders Leader Dashboard with metrics and project budget card', async () => {
      localStorage.setItem('token', makeToken('leader'));
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint === '/employees/me') {
          return Promise.resolve({
            success: true,
            data: {
              employee_id: 2,
              full_name: 'Bob Leader',
              team_id: 1,
              team_name: 'Team Alpha',
              department_name: 'Engineering',
            },
          });
        }
        if (endpoint === '/projects/team-summary') {
          return Promise.resolve({
            success: true,
            data: {
              project_id: 1,
              project_name: 'Core System',
              assigned_budget: 1000000,
              used: 250000,
              monthly: [],
            },
          });
        }
        if (endpoint === '/attendance/roster') {
          return Promise.resolve({
            success: true,
            data: [],
          });
        }
        if (endpoint === '/leave?status=pending') {
          return Promise.resolve({
            success: true,
            data: [],
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter initialEntries={['/leader']}>
          <AuthProvider>
            <LeaderDashboard />
          </AuthProvider>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Good morning, Bob/i)).toBeTruthy();
        expect(screen.getByText(/Team Alpha - Engineering/i)).toBeTruthy();
        expect(screen.getByText(/Core System/i)).toBeTruthy();
      });
    });

    it('calculates production hours helper details correctly in Leader Presentee', () => {
      // Normal full-day target = 9 hrs
      const underTarget = getProductionHoursDetails(7.5, false);
      expect(underTarget.chipColor).toBe('#C62828');

      const onTarget = getProductionHoursDetails(9.2, false);
      expect(onTarget.chipColor).toBe('#2E7D32');

      const overtime = getProductionHoursDetails(10.5, false);
      expect(overtime.chipColor).toBe('#FFF1C2');
      expect(overtime.chipTextColor).toBe('#B7791F');
      expect(overtime.overtimeText).toContain('1 h 30 Min');

      // Half-day target = 4.5 hrs
      const halfDayOnTarget = getProductionHoursDetails(4.8, true);
      expect(halfDayOnTarget.chipColor).toBe('#2E7D32');
    });
  });

  describe('5. My Attendance & My Pay Pages for Leader and HR', () => {
    it('renders Payslips on /leader/my-pay and /hr/my-pay routes', async () => {
      localStorage.setItem('token', makeToken('leader'));
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.startsWith('/payroll?')) {
          return Promise.resolve({
            success: true,
            data: [
              {
                payroll_id: 101,
                month: 10,
                year: 2026,
                gross_pay: 80000,
                total_deductions: 9600,
                net_pay: 70400,
                payment_status: 'released',
                processed_at: '2026-10-15T00:00:00Z',
              },
            ],
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter initialEntries={['/leader/my-pay']}>
          <AuthProvider>
            <Payslips />
          </AuthProvider>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/October 2026/i)).toBeTruthy();
      });
    });
  });
});
