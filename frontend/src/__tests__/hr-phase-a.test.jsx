// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StatusChip from '../components/StatusChip';
import HRLayout from '../components/HRLayout';
import HRDashboard from '../pages/hr/Dashboard';
import HREmployees from '../pages/hr/Employees';
import * as api from '../api';
import * as AuthContext from '../AuthContext';

describe('HR Phase A Frontend Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  describe('StatusChip Component', () => {
    it('renders green chip for present/approved/active/released', () => {
      const { container } = render(<StatusChip status="active" />);
      const chip = container.querySelector('span');
      expect(chip).toBeTruthy();
      expect(chip.textContent).toBe('Active');
      expect(chip.style.backgroundColor).toContain('221, 240, 223');
    });

    it('renders red chip for absent/rejected/held/inactive', () => {
      const { container } = render(<StatusChip status="held" />);
      const chip = container.querySelector('span');
      expect(chip).toBeTruthy();
      expect(chip.textContent).toBe('On hold');
      expect(chip.style.backgroundColor).toContain('251, 224, 221');
    });

    it('renders yellow chip for half-day', () => {
      const { container } = render(<StatusChip status="half-day" />);
      const chip = container.querySelector('span');
      expect(chip).toBeTruthy();
      expect(chip.textContent).toBe('Half-day');
      expect(chip.style.backgroundColor).toContain('255, 241, 194');
    });

    it('renders peach chip for pending/on-leave', () => {
      const { container } = render(<StatusChip status="on-leave" />);
      const chip = container.querySelector('span');
      expect(chip).toBeTruthy();
      expect(chip.textContent).toBe('On-leave');
      expect(chip.style.backgroundColor).toContain('253, 232, 215');
    });

    it('renders grey chip for not logged in', () => {
      const { container } = render(<StatusChip status="not_logged_in" />);
      const chip = container.querySelector('span');
      expect(chip).toBeTruthy();
      expect(chip.textContent).toBe('Not logged in');
      expect(chip.style.backgroundColor).toContain('241, 243, 245');
    });
  });

  describe('HRLayout Navigation and Badges', () => {
    it('renders all required HR sidebar nav items and badges', async () => {
      vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
        user: { employee_id: 11, role: 'hr' },
        logout: vi.fn(),
      });

      vi.spyOn(api, 'apiFetch').mockImplementation(async (url) => {
        if (url === '/hr/summary') {
          return {
            data: {
              pending_corrections: 3,
              open_escalated_chats: 5,
            },
          };
        }
        return { data: {} };
      });

      render(
        <MemoryRouter initialEntries={['/hr']}>
          <HRLayout />
        </MemoryRouter>
      );

      // Verify Caption
      expect(screen.getAllByText('HR Manager').length).toBeGreaterThan(0);

      // Verify Navigation Items
      expect(screen.getAllByText('Dashboard').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Employees').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Salary Structures').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Attendance Corrections').length).toBeGreaterThan(0);
      expect(screen.getAllByText('AI Attendance Insight').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Chat Queries').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Profile').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Logout').length).toBeGreaterThan(0);

      // Wait for badges to load in mobile and desktop
      await waitFor(() => {
        expect(screen.getAllByText('3').length).toBeGreaterThan(0);
        expect(screen.getAllByText('5').length).toBeGreaterThan(0);
      });
    });
  });

  describe('HR Dashboard Component', () => {
    it('renders dashboard with stat cards, charts, and quick actions', async () => {
      vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
        user: { employee_id: 11, role: 'hr', name: 'Divya Nair' },
        logout: vi.fn(),
      });

      vi.spyOn(api, 'apiFetch').mockImplementation(async (url) => {
        if (url === '/hr/summary') {
          return {
            data: {
              employees: { total: 21, active: 18, inactive: 2, on_leave: 1 },
              pending_leave: 1,
              open_escalated_chats: 2,
              pending_anomalies: 0,
              held_payments: 1,
              attendance_today: { present: 16, absent: 2, half_day: 1, leave: 1, logged_in: 1 },
              pending_corrections: 2,
              headcount_by_team: [
                { team_id: 1, team_name: 'Team A', count: 11 },
                { team_id: 2, team_name: 'Team B', count: 10 },
              ],
              payroll_by_team_6m: [
                { year: 2026, month: 9, team_id: 1, team_name: 'Team A', gross_total: 100000 },
                { year: 2026, month: 10, team_id: 1, team_name: 'Team A', gross_total: 110000 },
              ],
              leave_by_type_this_month: [
                { leave_type: 'casual', days: 4 },
                { leave_type: 'sick', days: 2 },
              ],
              employees_without_salary: 3,
              late_today: [
                { employee_id: 2, full_name: 'Priya Desai', logged_in_at: '2026-10-06T10:20:00Z', minutes_late: 20 },
              ],
              recent_activity: [
                { type: 'user_created', actor_name: 'Divya Nair', summary: 'Added user Arjun', at: '2026-10-06T09:00:00Z' },
              ],
              attendance_concerns: [],
              high_leave_usage: [
                { employee_id: 2, full_name: 'Priya Desai', used: 9, total: 12 },
              ],
            },
          };
        }
        if (url === '/employees/me') {
          return { data: { full_name: 'Divya Nair' } };
        }
        if (url.includes('/attendance/corrections')) {
          return {
            data: [
              { request_id: 101, employee_name: 'Karan Sharma', date: '2026-10-05', requested_status: 'present' },
            ],
          };
        }
        if (url === '/anomalies') {
          return {
            data: [
              { flag_id: 1, employee_name: 'Priya Desai', payment_status: 'held', deviation_percent: 55.9, month: 10, year: 2026, gross_pay: 85000 },
            ],
          };
        }
        if (url === '/teams') {
          return { data: [{ team_id: 1, team_name: 'Team A' }] };
        }
        return { data: {} };
      });

      render(
        <MemoryRouter>
          <HRDashboard />
        </MemoryRouter>
      );

      // Verify Greeting and Quick Actions
      await waitFor(() => {
        expect(screen.getByText(/Welcome back, Divya Nair/i)).toBeTruthy();
      });

      expect(screen.getByText('Add User')).toBeTruthy();
      expect(screen.getByText('Set salary')).toBeTruthy();
      expect(screen.getAllByText('Correction requests').length).toBeGreaterThan(0);

      // Stat Cards
      expect(screen.getByText('Total employees')).toBeTruthy();
      expect(screen.getByText('Open chat queries')).toBeTruthy();
      expect(screen.getByText('Pending corrections')).toBeTruthy();
      expect(screen.getByText('Payments on hold')).toBeTruthy();

      // Section Titles
      expect(screen.getByText('Employee status')).toBeTruthy();
      expect(screen.getByText('Leave by type, this month')).toBeTruthy();
      expect(screen.getByText('Attendance today')).toBeTruthy();
      expect(screen.getByText('Payroll by team, last 6 months')).toBeTruthy();
      expect(screen.getByText('Late logins today')).toBeTruthy();
      expect(screen.getByText('Recent HR activity')).toBeTruthy();

      // Warning line for employees without salary
      expect(screen.getByText(/3 employees have no salary structure/i)).toBeTruthy();
    });
  });

  describe('HR Employees Directory', () => {
    it('renders employees table and opens employee drawer with read-only state for self', async () => {
      vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
        user: { employee_id: 11, role: 'hr' },
        logout: vi.fn(),
      });

      const mockEmployees = [
        {
          employee_id: 11,
          full_name: 'Divya Nair',
          email: 'divya@payroll.com',
          role: 'hr',
          team_id: 1,
          team_name: 'Team A',
          designation: 'HR Manager',
          employment_status: 'active',
          date_of_joining: '2020-01-01',
          date_of_birth: '1990-05-15',
          contact_number: '9876543210',
          bank_account_number: '123456789012',
          bank_ifsc: 'HDFC0001234',
        },
        {
          employee_id: 2,
          full_name: 'Priya Desai',
          email: 'priya@payroll.com',
          role: 'employee',
          team_id: 1,
          team_name: 'Team A',
          designation: 'Software Engineer',
          employment_status: 'active',
          date_of_joining: '2021-03-01',
        },
      ];

      vi.spyOn(api, 'apiFetch').mockImplementation(async (url) => {
        if (url === '/employees') return { data: mockEmployees };
        if (url === '/teams') return { data: [{ team_id: 1, team_name: 'Team A' }] };
        if (url === '/anomalies') return { data: [] };
        if (url.includes('/leave?employee_id')) return { data: [] };
        if (url.includes('/audit')) return { data: [] };
        return { data: {} };
      });

      render(
        <MemoryRouter>
          <HREmployees />
        </MemoryRouter>
      );

      // Verify table renders employees
      await waitFor(() => {
        expect(screen.getByText('Divya Nair')).toBeTruthy();
        expect(screen.getByText('Priya Desai')).toBeTruthy();
      });

      // Click "Open" for Divya (self)
      const openButtons = screen.getAllByText('Open');
      fireEvent.click(openButtons[0]);

      // Verify self-edit forbidden banner appears and form is disabled
      await waitFor(() => {
        expect(screen.getByText(/Forbidden: HR cannot edit their own employee record/i)).toBeTruthy();
      });
    });
  });

  describe('HR Add User Department Field', () => {
    it('renders optional department select in Employees Add User drawer and submits department_id', async () => {
      vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
        user: { employee_id: 11, role: 'hr' },
        logout: vi.fn(),
      });

      const mockDepartments = [
        { department_id: 1, department_name: 'Marketing' },
        { department_id: 2, department_name: 'Developers' },
      ];

      let postedPayload = null;
      vi.spyOn(api, 'apiFetch').mockImplementation(async (url, opts) => {
        if (url === '/employees') return { data: [] };
        if (url === '/teams') return { data: [{ team_id: 1, team_name: 'Team A' }] };
        if (url === '/departments') return { data: mockDepartments };
        if (url === '/anomalies') return { data: [] };
        if (url === '/users') {
          if (opts && opts.method === 'POST') {
            postedPayload = opts.body;
            return { success: true, data: { user_id: 99, employee_id: 88 } };
          }
        }
        return { data: {} };
      });

      render(
        <MemoryRouter>
          <HREmployees />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Add User')).toBeTruthy();
      });

      fireEvent.click(screen.getByText('Add User'));

      await waitFor(() => {
        expect(screen.getByText('Department (Optional)')).toBeTruthy();
      });

      expect(screen.getByText('Select a department...')).toBeTruthy();
      expect(screen.getByText('Marketing')).toBeTruthy();
      expect(screen.getByText('Developers')).toBeTruthy();

      // Fill in user form
      fireEvent.change(screen.getByPlaceholderText('e.g. Meera Joshi'), {
        target: { value: 'New Test User' },
      });
      fireEvent.change(screen.getByPlaceholderText('meera@payroll.com'), {
        target: { value: 'newuser@payroll.com' },
      });
      fireEvent.change(screen.getByPlaceholderText('••••••••'), {
        target: { value: 'Password123!' },
      });

      // Select department
      const deptSelect = screen.getByText('Select a department...').closest('select');
      fireEvent.change(deptSelect, { target: { value: '2' } });

      // Submit form
      fireEvent.click(screen.getByRole('button', { name: 'Create User' }));

      await waitFor(() => {
        expect(postedPayload).not.toBeNull();
      });

      expect(postedPayload.name).toBe('New Test User');
      expect(postedPayload.email).toBe('newuser@payroll.com');
      expect(postedPayload.department_id).toBe(2);
    });
  });
});
