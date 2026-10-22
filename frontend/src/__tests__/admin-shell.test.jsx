// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '../AuthContext';
import ProtectedRoute from '../ProtectedRoute';
import AdminLayout from '../components/AdminLayout';
import AdminDashboard from '../pages/admin/Dashboard';
import AdminPayroll from '../pages/admin/Payroll';
import AdminAnomalies from '../pages/admin/Anomalies';
import AdminOrganization from '../pages/admin/Organization';
import AdminPeople from '../pages/admin/People';
import AdminAnalytics from '../pages/admin/Analytics';
import AdminAuditLog from '../pages/admin/AuditLog';
import AdminTeamDetail from '../pages/admin/TeamDetail';
import AdminProfile from '../pages/admin/Profile';

import { apiFetch } from '../api';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
  default: vi.fn(),
}));

function createTokenForRole(role) {
  const payload = {
    user_id: 10,
    employee_id: 8,
    role: role,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
  return 'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify(payload)) + '.sig';
}

function renderAdminApp(initialRoute = '/admin') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<div data-testid="login-view">Login Page</div>} />
          <Route path="/employee" element={<div data-testid="employee-view">Employee Home</div>} />
          <Route path="/leader" element={<div data-testid="leader-view">Leader Home</div>} />
          <Route path="/hr" element={<div data-testid="hr-view">HR Home</div>} />

          <Route
            path="/admin"
            element={
              <ProtectedRoute allow={['admin_manager']}>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="payroll" element={<AdminPayroll />} />
            <Route path="anomalies" element={<AdminAnomalies />} />
            <Route path="organization" element={<AdminOrganization />} />
            <Route path="people" element={<AdminPeople />} />
            <Route path="analytics" element={<AdminAnalytics />} />
            <Route path="audit" element={<AdminAuditLog />} />
            <Route path="team/:teamId" element={<AdminTeamDetail />} />
            <Route path="profile" element={<AdminProfile />} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Admin Shell & Features Verification', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();

    vi.mocked(apiFetch).mockImplementation((endpoint) => {
      const clean = endpoint.replace(/^\/+/, '').replace(/^api\//, '');
      if (clean === 'admin/summary') {
        return Promise.resolve({
          success: true,
          data: {
            employees: { total: 20, active: 20, inactive: 0, on_leave: 0 },
            attention: { pending_leave_leader_hr: 1, pending_anomalies: 1, held_payments: 1 },
            payroll_due: { month: 10, year: 2026, exists: true, run_count: 15 },
            attendance_today: { present: 15, absent: 2, half_day: 1, leave: 0, logged_in: 2 },
            employees_by_department: [{ department_id: 1, department_name: 'Engineering', count: 20 }],
            budget_vs_actual: [{ project_id: 1, project_name: 'Platform Rebuild', assigned_budget: 2500000, used: 1740600, used_percent: 70, teams: 1 }],
            payroll_trend_6m: [{ year: 2026, month: 10, gross_total: 1145200, net_total: 1000262, employee_count: 20 }],
            awaiting_payment: { count: 14, net_total: 1000262 },
          },
        });
      }
      if (clean === 'admin/approvals') {
        return Promise.resolve({
          success: true,
          count: 3,
          data: [
            {
              key: 'leave-101',
              type: 'leave',
              request_id: 101,
              employee_id: 1,
              requester_name: 'Rahul Verma',
              requester_role: 'leader',
              team_name: 'Team B',
              detail: 'Casual leave, 2026-10-16 to 2026-10-17, full',
              days_waiting: 4,
              submitted_at: '2026-10-10',
            },
          ],
        });
      }
      if (clean === 'anomalies') {
        return Promise.resolve({
          success: true,
          data: [
            {
              flag_id: 1,
              payroll_id: 10,
              employee_id: 3,
              employee_name: 'Neha Kapoor',
              month: 10,
              year: 2026,
              gross_pay: 110000,
              deviation_percent: 100,
              status: 'pending',
              payment_status: 'held',
              resolution_note: '',
            },
          ],
        });
      }
      if (clean.startsWith('anomalies/')) {
        return Promise.resolve({
          success: true,
          message: 'Decision recorded',
          data: { id: 1, status: 'approved' },
        });
      }
      if (clean.startsWith('admin/people')) {
        const mockPeople = [
          {
            employee_id: 1,
            full_name: 'Manager Ji',
            email: 'manager@yori.internal',
            role: 'leader',
            team_id: 1,
            team_name: 'Team A',
            department_id: 1,
            department_name: 'Engineering',
            employment_status: 'active',
            date_of_joining: '2023-01-01',
            designation: 'Lead',
            is_admin: false,
          },
          {
            employee_id: 2,
            full_name: 'Priya Sharma',
            email: 'priya@yori.internal',
            role: 'employee',
            team_id: 1,
            team_name: 'Team A',
            department_id: 1,
            department_name: 'Engineering',
            employment_status: 'active',
            date_of_joining: '2023-02-01',
            designation: 'Engineer',
            is_admin: false,
          },
        ];
        let filtered = mockPeople;
        if (clean.includes('search=Priya')) {
          filtered = [mockPeople[1]];
        }
        return Promise.resolve({
          success: true,
          data: {
            people: filtered,
            pagination: { total: filtered.length, page: 1, limit: 25, totalPages: 1 },
          },
        });
      }
      return Promise.resolve({ success: true, data: [] });
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('1. renders /admin as admin_manager successfully', async () => {
    localStorage.setItem('token', createTokenForRole('admin_manager'));
    renderAdminApp('/admin');

    await waitFor(() => {
      expect(screen.getByText(/Welcome back/i)).toBeTruthy();
    });
    expect(screen.getByText('Active Employees')).toBeTruthy();
  });

  it('2. has exactly 7 nav items and NO Approvals item in the sidebar', async () => {
    localStorage.setItem('token', createTokenForRole('admin_manager'));
    renderAdminApp('/admin');

    await waitFor(() => {
      expect(screen.getAllByText('Dashboard').length).toBeGreaterThan(0);
    });

    const expectedNavLabels = [
      'Dashboard',
      'Payroll',
      'Anomalies',
      'Organization',
      'People',
      'Analytics',
      'Audit Log',
    ];

    let i = 0;
    while (i < expectedNavLabels.length) {
      expect(screen.getAllByText(expectedNavLabels[i]).length).toBeGreaterThan(0);
      i += 1;
    }

    // Must NOT have Approvals in the sidebar nav
    const sidebars = document.querySelectorAll('nav');
    let sIdx = 0;
    while (sIdx < sidebars.length) {
      const approvalsLink = sidebars[sIdx].querySelector('a[href="/admin/approvals"]');
      expect(approvalsLink).toBeNull();
      sIdx += 1;
    }
  });

  it('3. slide-over approvals panel opens and closes properly', async () => {
    localStorage.setItem('token', createTokenForRole('admin_manager'));
    renderAdminApp('/admin');

    await waitFor(() => {
      expect(screen.getByText('Pending Approvals')).toBeTruthy();
    });

    // Click Pending Approvals KPI card
    const kpiCard = screen.getByText('Pending Approvals');
    fireEvent.click(kpiCard);

    // Panel should now be open
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });
    expect(screen.getAllByText('Pending Approvals').length).toBeGreaterThan(1);

    // Close button
    const closeBtn = screen.getByLabelText('Close panel');
    fireEvent.click(closeBtn);

    await waitFor(() => {
      const dialog = screen.queryByRole('dialog');
      expect(dialog).toBeNull();
    });
  });

  it('4. anomaly decision modal requires a note before submitting', async () => {
    localStorage.setItem('token', createTokenForRole('admin_manager'));
    renderAdminApp('/admin/anomalies');

    await waitFor(() => {
      expect(screen.getByText('Flagged Payroll Records')).toBeTruthy();
    });

    // Find and click the Approve button on the pending anomaly
    const approveBtn = screen.getByRole('button', { name: /^Approve$/i });
    expect(approveBtn).toBeTruthy();
    fireEvent.click(approveBtn);

    // Modal dialog opens
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });

    // Try submitting without a note
    const confirmBtn = screen.getByRole('button', { name: /Confirm Decision/i });
    fireEvent.click(confirmBtn);

    // Should display validation error
    await waitFor(() => {
      expect(screen.getByText(/justification note is required/i)).toBeTruthy();
    });

    // Type a note
    const textarea = screen.getByPlaceholderText(/Explain rationale/i);
    fireEvent.change(textarea, { target: { value: 'Verified legitimate executive bonus.' } });

    // Submit now succeeds
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('5. People filters narrow the table records', async () => {
    localStorage.setItem('token', createTokenForRole('admin_manager'));
    renderAdminApp('/admin/people');

    await waitFor(() => {
      expect(screen.getByText('People & Access')).toBeTruthy();
    });

    // Initial table has multiple users
    expect(screen.getByText('Manager Ji')).toBeTruthy();
    expect(screen.getByText('Priya Sharma')).toBeTruthy();

    // Type query in search input
    const searchInput = screen.getByPlaceholderText(/Search name or email/i);
    fireEvent.change(searchInput, { target: { value: 'Priya' } });

    // Only Priya should show after debounce
    await waitFor(() => {
      expect(screen.getByText('Priya Sharma')).toBeTruthy();
      expect(screen.queryByText('Manager Ji')).toBeNull();
    });

    // Reset filters
    const resetBtn = screen.getByRole('button', { name: /^Reset$/i });
    fireEvent.click(resetBtn);

    await waitFor(() => {
      expect(screen.getByText('Manager Ji')).toBeTruthy();
    });
  });

  it('6. non-admin roles are redirected away from /admin', async () => {
    // Log in as employee
    localStorage.setItem('token', createTokenForRole('employee'));
    renderAdminApp('/admin');

    await waitFor(() => {
      expect(screen.getByTestId('employee-view')).toBeTruthy();
    });
    expect(screen.queryByText('Welcome back')).toBeNull();
  });

  it('7. logged out users are redirected to /login when accessing /admin', async () => {
    localStorage.clear();
    renderAdminApp('/admin');

    await waitFor(() => {
      expect(screen.getByTestId('login-view')).toBeTruthy();
    });
    expect(screen.queryByText('Welcome back')).toBeNull();
  });
});
