// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from '../pages/employee/Dashboard';
import * as apiModule from '../api';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
}));

describe('Employee Check Out Feature Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  const mockDashboardBase = (todayAttendanceData, checkoutHandler = null) => {
    apiModule.apiFetch.mockImplementation((endpoint, options) => {
      if (endpoint === '/employees/me') {
        return Promise.resolve({
          success: true,
          data: { employee_id: 2, full_name: 'Priya Desai', team_name: 'Team A', department_name: 'Engineering' },
        });
      }
      if (endpoint === '/attendance/today') {
        return Promise.resolve({
          success: true,
          data: todayAttendanceData,
        });
      }
      if (endpoint === '/payroll') {
        return Promise.resolve({ success: true, data: [] });
      }
      if (endpoint === '/leaves') {
        return Promise.resolve({ success: true, data: [] });
      }
      if (endpoint === '/attendance/checkout' && checkoutHandler) {
        return checkoutHandler(options);
      }
      return Promise.resolve({ success: true, data: {} });
    });
  };

  describe("Dashboard - Today's Attendance Card Checkout Visibility and States", () => {
    it('hides Check out button and shows Log In button when not logged in', async () => {
      mockDashboardBase({ status: 'not_logged_in', date: '2026-10-18' });

      render(
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /^log in$/i })).toBeTruthy();
      });

      expect(screen.queryByRole('button', { name: /^check out$/i })).toBeNull();
      expect(screen.queryByText(/checked out at/i)).toBeNull();
    });

    it('shows Check out button when status is logged_in and not checked out', async () => {
      mockDashboardBase({
        attendance_id: 101,
        employee_id: 2,
        date: '2026-10-18',
        status: 'logged_in',
        logged_in_at: '2026-10-18T09:15:00Z',
        checked_out_at: null,
      });

      render(
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /^check out$/i })).toBeTruthy();
      });

      expect(screen.queryByRole('button', { name: /^log in$/i })).toBeNull();
    });

    it('shows Check out button when status is marked as present and not checked out', async () => {
      mockDashboardBase({
        attendance_id: 102,
        employee_id: 2,
        date: '2026-10-18',
        status: 'present',
        logged_in_at: '2026-10-18T09:10:00Z',
        marked_by_name: 'Rahul Verma',
        marked_at: '2026-10-18T09:35:00Z',
        checked_out_at: null,
      });

      render(
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /^check out$/i })).toBeTruthy();
      });
    });

    it('hides Check out button when status is absent or leave', async () => {
      mockDashboardBase({
        attendance_id: 103,
        employee_id: 2,
        date: '2026-10-18',
        status: 'absent',
        logged_in_at: null,
        checked_out_at: null,
      });

      render(
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/Today's attendance/i)).toBeTruthy();
      });

      expect(screen.queryByRole('button', { name: /^check out$/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /^log in$/i })).toBeNull();
    });

    it('hides Check out button and shows Checked out at time when already checked out', async () => {
      mockDashboardBase({
        attendance_id: 104,
        employee_id: 2,
        date: '2026-10-18',
        status: 'present',
        logged_in_at: '2026-10-18T09:00:00Z',
        checked_out_at: '2026-10-18T18:00:00Z',
      });

      render(
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/checked out at/i)).toBeTruthy();
      });

      expect(screen.queryByRole('button', { name: /^check out$/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /^log in$/i })).toBeNull();
    });
  });

  describe("Dashboard - Checkout Action and Error Handling", () => {
    it('calls PATCH /attendance/checkout once and displays checked out time on success', async () => {
      mockDashboardBase(
        {
          attendance_id: 105,
          employee_id: 2,
          date: '2026-10-18',
          status: 'logged_in',
          logged_in_at: '2026-10-18T09:30:00Z',
          checked_out_at: null,
        },
        (options) => {
          expect(options.method).toBe('PATCH');
          return Promise.resolve({
            success: true,
            message: 'Attendance checked out successfully',
            data: {
              attendance_id: 105,
              employee_id: 2,
              date: '2026-10-18',
              status: 'logged_in',
              logged_in_at: '2026-10-18T09:30:00Z',
              checked_out_at: '2026-10-18T18:30:00Z',
            },
          });
        }
      );

      render(
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      );

      const checkoutBtn = await screen.findByRole('button', { name: /^check out$/i });
      fireEvent.click(checkoutBtn);

      await waitFor(() => {
        expect(screen.getByText(/checked out at/i)).toBeTruthy();
      });

      expect(screen.queryByRole('button', { name: /^check out$/i })).toBeNull();
      expect(apiModule.apiFetch).toHaveBeenCalledWith('/attendance/checkout', { method: 'PATCH' });
    });

    it('shows the backend error message inline when checkout fails with a 409', async () => {
      mockDashboardBase(
        {
          attendance_id: 106,
          employee_id: 2,
          date: '2026-10-18',
          status: 'logged_in',
          logged_in_at: '2026-10-18T09:30:00Z',
          checked_out_at: null,
        },
        () => Promise.reject(new Error('Attendance already checked out for today'))
      );

      render(
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      );

      const checkoutBtn = await screen.findByRole('button', { name: /^check out$/i });
      fireEvent.click(checkoutBtn);

      await waitFor(() => {
        expect(screen.getByText('Attendance already checked out for today')).toBeTruthy();
      });

      // Button remains visible so employee can retry or see error
      expect(screen.getByRole('button', { name: /^check out$/i })).toBeTruthy();
    });
  });
});
