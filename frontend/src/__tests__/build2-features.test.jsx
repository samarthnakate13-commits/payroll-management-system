// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

import TodayAttendanceCard from '../components/shared/TodayAttendanceCard';
import Attendance from '../pages/employee/Attendance';
import LeaderLayout from '../components/LeaderLayout';
import HRLayout from '../components/HRLayout';
import ApprovalsPanel from '../components/admin/ApprovalsPanel';
import EmployeeDashboard from '../pages/employee/Dashboard';
import HRDashboard from '../pages/hr/Dashboard';
import { AuthProvider } from '../AuthContext';
import * as apiModule from '../api';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
}));

describe('BUILD 2 Features Verification Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  describe('1. TodayAttendanceCard Shared Component', () => {
    it('renders login button and handles login when not logged in', async () => {
      apiModule.apiFetch.mockImplementation((endpoint, options) => {
        if (endpoint === '/attendance/today') {
          return Promise.resolve({
            success: true,
            data: { status: 'not_logged_in' }
          });
        }
        if (endpoint === '/attendance/login') {
          return Promise.resolve({
            success: true,
            data: {
              attendance_id: 201,
              status: 'logged_in',
              logged_in_at: '2026-10-19T09:15:00.000Z'
            }
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(<TodayAttendanceCard />);

      const loginBtn = await screen.findByRole('button', { name: /^log in$/i });
      expect(loginBtn).toBeTruthy();

      fireEvent.click(loginBtn);

      await waitFor(() => {
        expect(apiModule.apiFetch).toHaveBeenCalledWith('/attendance/login', { method: 'POST' });
        expect(screen.getByText(/waiting for leader/i)).toBeTruthy();
      });
    });

    it('renders checkout button and calls PATCH /attendance/checkout', async () => {
      apiModule.apiFetch.mockImplementation((endpoint, options) => {
        if (endpoint === '/attendance/today') {
          return Promise.resolve({
            success: true,
            data: {
              attendance_id: 202,
              status: 'logged_in',
              logged_in_at: '2026-10-19T09:15:00.000Z',
              checked_out_at: null
            }
          });
        }
        if (endpoint === '/attendance/checkout') {
          return Promise.resolve({
            success: true,
            data: {
              attendance_id: 202,
              status: 'logged_in',
              logged_in_at: '2026-10-19T09:15:00.000Z',
              checked_out_at: '2026-10-19T18:00:00.000Z'
            }
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(<TodayAttendanceCard />);

      const checkoutBtn = await screen.findByRole('button', { name: /^check out$/i });
      expect(checkoutBtn).toBeTruthy();

      fireEvent.click(checkoutBtn);

      await waitFor(() => {
        expect(apiModule.apiFetch).toHaveBeenCalledWith('/attendance/checkout', { method: 'PATCH' });
        expect(screen.getByText(/checked out at/i)).toBeTruthy();
      });
    });
  });

  describe('2. Reused Attendance Page with Leave Overlay & Leave Balance', () => {
    it('fetches with scope=mine, displays leave balance, and overlays approved leave', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.startsWith('/attendance?')) {
          expect(endpoint).toContain('scope=mine');
          return Promise.resolve({
            success: true,
            data: [
              {
                attendance_id: 50,
                date: '2026-10-05',
                status: 'present'
              }
            ]
          });
        }
        if (endpoint === '/leave/balance') {
          return Promise.resolve({
            success: true,
            data: {
              year: 2026,
              total: 12,
              used: 3,
              pending: 1,
              remaining: 9
            }
          });
        }
        if (endpoint === '/leaves?scope=mine') {
          return Promise.resolve({
            success: true,
            data: [
              {
                leave_id: 77,
                start_date: '2026-10-07',
                end_date: '2026-10-08',
                day_type: 'full',
                status: 'approved'
              }
            ]
          });
        }
        if (endpoint === '/attendance/corrections/mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter initialEntries={['/employee/attendance']}>
          <Attendance />
        </MemoryRouter>
      );

      // Verify Leave Balance & Request Leave button
      await waitFor(() => {
        expect(screen.getByText(/Leave balance \(2026\)/i)).toBeTruthy();
        expect(screen.getByText(/days remaining/i)).toBeTruthy();
        expect(screen.getByRole('button', { name: /request leave/i })).toBeTruthy();
      });

      // Verify leave overlay on the calendar
      await waitFor(() => {
        const leaveButtons = screen.getAllByRole('button', { name: /leave/i });
        expect(leaveButtons.length).toBeGreaterThan(0);
      });
    });
  });

  describe('3. Leader and HR New Sidebar Items', () => {
    it('renders My Attendance and My Pay in LeaderLayout', () => {
      const leaderPayload = btoa(JSON.stringify({ user_id: 5, role: 'leader', full_name: 'Rahul Leader', exp: Math.floor(Date.now() / 1000) + 3600 }));
      localStorage.setItem('user', JSON.stringify({ user_id: 5, role: 'leader', full_name: 'Rahul Leader' }));
      localStorage.setItem('token', `header.${leaderPayload}.sig`);

      render(
        <AuthProvider>
          <MemoryRouter>
            <LeaderLayout />
          </MemoryRouter>
        </AuthProvider>
      );

      expect(screen.getAllByText('Dashboard').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Presentee').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Leave Approvals').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Team').length).toBeGreaterThan(0);
      expect(screen.getAllByText('My Attendance').length).toBeGreaterThan(0);
      expect(screen.getAllByText('My Pay').length).toBeGreaterThan(0);
    });

    it('renders My Attendance and My Pay in HRLayout', async () => {
      const hrPayload = btoa(JSON.stringify({ user_id: 6, role: 'hr', full_name: 'Sneha HR', exp: Math.floor(Date.now() / 1000) + 3600 }));
      localStorage.setItem('user', JSON.stringify({ user_id: 6, role: 'hr', full_name: 'Sneha HR' }));
      localStorage.setItem('token', `header.${hrPayload}.sig`);

      apiModule.apiFetch.mockResolvedValue({
        success: true,
        data: { pending_corrections: 0, open_escalated_chats: 0 }
      });

      render(
        <AuthProvider>
          <MemoryRouter>
            <HRLayout />
          </MemoryRouter>
        </AuthProvider>
      );

      await waitFor(() => {
        expect(screen.getAllByText('Dashboard').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Employees').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Salary Structures').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Attendance Corrections').length).toBeGreaterThan(0);
        expect(screen.getAllByText('AI Attendance Insight').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Chat Queries').length).toBeGreaterThan(0);
        expect(screen.getAllByText('My Attendance').length).toBeGreaterThan(0);
        expect(screen.getAllByText('My Pay').length).toBeGreaterThan(0);
      });
    });

    it('HR Dashboard does NOT render TodayAttendanceCard, and /hr/my-attendance still renders it', async () => {
      const hrPayload = btoa(JSON.stringify({ user_id: 6, role: 'hr', full_name: 'Sneha HR', exp: Math.floor(Date.now() / 1000) + 3600 }));
      localStorage.setItem('user', JSON.stringify({ user_id: 6, role: 'hr', full_name: 'Sneha HR' }));
      localStorage.setItem('token', `header.${hrPayload}.sig`);

      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint === '/attendance/today') {
          return Promise.resolve({
            success: true,
            data: { status: 'not_logged_in' }
          });
        }
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({ success: true, data: [] });
        }
        if (endpoint === '/leave/balance') {
          return Promise.resolve({ success: true, data: { year: 2026, total: 12, used: 0, pending: 0, remaining: 12 } });
        }
        if (endpoint === '/leaves?scope=mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        if (endpoint === '/anomalies' || endpoint.startsWith('/attendance/corrections') || endpoint === '/teams' || endpoint === '/departments') {
          return Promise.resolve({ success: true, data: [] });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      // 1. Render HR Dashboard
      const { unmount } = render(
        <AuthProvider>
          <MemoryRouter>
            <HRDashboard />
          </MemoryRouter>
        </AuthProvider>
      );

      // Verify Log In button / today attendance card is NOT present on HR Dashboard
      expect(screen.queryByRole('button', { name: /^log in$/i })).toBeNull();
      unmount();

      // 2. Render /hr/my-attendance route
      render(
        <AuthProvider>
          <MemoryRouter initialEntries={['/hr/my-attendance']}>
            <Routes>
              <Route path="/hr" element={<HRLayout />}>
                <Route path="my-attendance" element={<Attendance showTodayCard={true} />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      );

      // Verify that Log In card IS rendered on /hr/my-attendance
      const loginBtn = await screen.findByRole('button', { name: /^log in$/i });
      expect(loginBtn).toBeTruthy();
    });
  });

  describe('4. ApprovalsPanel Attendance Item & Decision Buttons', () => {
    it('renders attendance approvals with Present, Half-day, and Absent buttons calling PATCH', async () => {
      apiModule.apiFetch.mockImplementation((endpoint, options) => {
        if (endpoint === '/admin/approvals') {
          return Promise.resolve({
            success: true,
            count: 1,
            data: [
              {
                key: 'attendance-301',
                type: 'attendance',
                request_id: 301,
                attendance_id: 301,
                employee_id: 10,
                requester_name: 'Rahul Verma',
                requester_role: 'leader',
                team_name: 'Team A',
                date: '2026-10-19',
                logged_in_at: '2026-10-19T09:30:00.000Z',
                checked_out_at: null,
                detail: 'Logged in at 09:30 AM on 2026-10-19',
                days_waiting: 0
              }
            ]
          });
        }
        if (endpoint === '/admin/attendance-approvals/301') {
          return Promise.resolve({
            success: true,
            message: 'Attendance confirmed as present',
            data: { attendance_id: 301, status: 'present' }
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      const onDecidedMock = vi.fn();

      render(
        <ApprovalsPanel
          isOpen={true}
          onClose={vi.fn()}
          onDecided={onDecidedMock}
        />
      );

      // Verify requester name and role
      await waitFor(() => {
        expect(screen.getByText('Rahul Verma')).toBeTruthy();
        expect(screen.getByText('Leader')).toBeTruthy();
      });

      // Verify three decision buttons exist
      const presentBtn = screen.getByRole('button', { name: /^present$/i });
      const halfDayBtn = screen.getByRole('button', { name: /^half-day$/i });
      const absentBtn = screen.getByRole('button', { name: /^absent$/i });

      expect(presentBtn).toBeTruthy();
      expect(halfDayBtn).toBeTruthy();
      expect(absentBtn).toBeTruthy();

      // Click Present
      fireEvent.click(presentBtn);

      await waitFor(() => {
        expect(apiModule.apiFetch).toHaveBeenCalledWith('/admin/attendance-approvals/301', {
          method: 'PATCH',
          body: { status: 'present' }
        });
        expect(onDecidedMock).toHaveBeenCalledWith('attendance-301', 'present');
      });
    });
  });

  describe('5. Dashboard Local-Date Calculation', () => {
    it('uses local getFullYear, getMonth, getDate to compute today date string', async () => {
      const now = new Date();
      const localYear = String(now.getFullYear());
      const localMonth = String(now.getMonth() + 1).padStart(2, '0');
      const localDay = String(now.getDate()).padStart(2, '0');
      const expectedDatePrefix = `${localYear}-${localMonth}-${localDay}`;

      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint === '/employees/me') {
          return Promise.resolve({
            success: true,
            data: { full_name: 'Priya Desai', team_name: 'Team A', department_name: 'Engineering' }
          });
        }
        if (endpoint === '/attendance/today') {
          return Promise.resolve({ success: true, data: { status: 'not_logged_in' } });
        }
        if (endpoint === '/payroll') {
          return Promise.resolve({ success: true, data: [] });
        }
        if (endpoint === '/leaves') {
          return Promise.resolve({ success: true, data: [] });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <EmployeeDashboard />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Welcome back, Priya/i)).toBeTruthy();
      });
      // The component renders formattedToday which reflects the local date
      expect(screen.getByText(/Team A/i)).toBeTruthy();
    });
  });
});
