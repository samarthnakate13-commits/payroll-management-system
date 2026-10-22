// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../AuthContext';
import ProtectedRoute from '../ProtectedRoute';
import Presentee, {
  COMPANY_HOURS,
  EXTRA_MINUTES,
  getProductionHoursDetails,
} from '../pages/leader/Presentee';
import Dashboard from '../pages/leader/Dashboard';

describe('Leader Suite Verification', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  // 1. Production Hours and Overtime Rules
  describe('Production Hours and Overtime Rules', () => {
    it('COMPANY_HOURS is 9 and EXTRA_MINUTES is 30', () => {
      expect(COMPANY_HOURS).toBe(9);
      expect(EXTRA_MINUTES).toBe(30);
    });

    it('returns null and dashes when production_hours is null', () => {
      const res = getProductionHoursDetails(null, false);
      expect(res.chipText).toBe('—');
      expect(res.chipColor).toBeNull();
      expect(res.overtimeText).toBe('—');
    });

    it('Full-day: less than 9 hours -> Red chip, no overtime', () => {
      const res = getProductionHoursDetails(8.5, false);
      expect(res.chipColor).toBe('#C62828');
      expect(res.overtimeText).toBe('—');
      expect(res.chipText).toBe('8.5 hrs');
    });

    it('Full-day: exactly target (9 hours) -> Green chip, no overtime', () => {
      const res = getProductionHoursDetails(9.0, false);
      expect(res.chipColor).toBe('#2E7D32');
      expect(res.overtimeText).toBe('—');
    });

    it('Full-day: target up to target + 30 min -> Green chip, overtime in Min', () => {
      // 9 hrs + 15 min = 9.25 hrs
      const res = getProductionHoursDetails(9.25, false);
      expect(res.chipColor).toBe('#2E7D32');
      expect(res.overtimeText).toBe('15 Min');
    });

    it('Full-day: more than 30 min extra -> Amber chip, overtime formatted', () => {
      // 9 hrs + 67 min = 10.11666... hrs
      const res = getProductionHoursDetails(9 + 67 / 60, false);
      expect(res.chipColor).toBe('#FFF1C2');
      expect(res.overtimeText).toBe('1 h 7 Min');
    });

    it('Half-day: target is 4.5 hours -> less than 4.5 is Red', () => {
      const res = getProductionHoursDetails(4.0, true);
      expect(res.chipColor).toBe('#C62828');
      expect(res.overtimeText).toBe('—');
    });

    it('Half-day: 4.5 up to 5.0 hours is Green', () => {
      const res = getProductionHoursDetails(4.8, true);
      expect(res.chipColor).toBe('#2E7D32');
      expect(res.overtimeText).toBe('18 Min');
    });

    it('Half-day: more than 5.0 hours (> 30 min extra) is Amber', () => {
      // 4.5 + 1 hr = 5.5 hrs
      const res = getProductionHoursDetails(5.5, true);
      expect(res.chipColor).toBe('#FFF1C2');
      expect(res.overtimeText).toBe('1 h');
    });
  });

  // 2. Leader Route Protection
  describe('Leader Route Protection', () => {
    it('Logged out user navigating to /leader is redirected to /login', () => {
      render(
        <MemoryRouter initialEntries={['/leader']}>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<div data-testid="login-page">Login Page</div>} />
              <Route
                path="/leader"
                element={
                  <ProtectedRoute allow={['leader']}>
                    <div data-testid="leader-dashboard">Leader Dashboard</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      );

      expect(screen.getByTestId('login-page')).toBeTruthy();
      expect(screen.queryByTestId('leader-dashboard')).toBeNull();
    });

    it('Employee user navigating to /leader is redirected to /employee', () => {
      const employeePayload = {
        user_id: 17,
        employee_id: 2,
        role: 'employee',
        exp: Math.floor(Date.now() / 1000) + 3600,
      };
      const token = 'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify(employeePayload)) + '.sig';
      localStorage.setItem('token', token);

      render(
        <MemoryRouter initialEntries={['/leader']}>
          <AuthProvider>
            <Routes>
              <Route path="/employee" element={<div data-testid="employee-home">Employee Home</div>} />
              <Route
                path="/leader"
                element={
                  <ProtectedRoute allow={['leader']}>
                    <div data-testid="leader-dashboard">Leader Dashboard</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      );

      expect(screen.getByTestId('employee-home')).toBeTruthy();
      expect(screen.queryByTestId('leader-dashboard')).toBeNull();
    });

    it('Leader user navigating to /leader successfully renders Leader content', () => {
      const leaderPayload = {
        user_id: 13,
        employee_id: 1,
        role: 'leader',
        exp: Math.floor(Date.now() / 1000) + 3600,
      };
      const token = 'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify(leaderPayload)) + '.sig';
      localStorage.setItem('token', token);

      render(
        <MemoryRouter initialEntries={['/leader']}>
          <AuthProvider>
            <Routes>
              <Route
                path="/leader"
                element={
                  <ProtectedRoute allow={['leader']}>
                    <div data-testid="leader-dashboard">Leader Dashboard Content</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      );

      expect(screen.getByTestId('leader-dashboard')).toBeTruthy();
    });
  });

  // 3. Confirm-before-mark Flow
  describe('Confirm-before-mark Flow in Presentee', () => {
    it('Clicking an action button shows inline confirmation before triggering API', async () => {
      const mockRoster = [
        {
          employee_id: 2,
          full_name: 'Priya Desai',
          status: 'not_logged_in',
          logged_in_at: null,
          marked_by: null,
          marked_by_name: null,
          marked_at: null,
          checked_out_at: null,
          production_hours: null,
          on_approved_leave: false,
        },
      ];

      vi.spyOn(global, 'fetch').mockImplementation((url, opts) => {
        if (url.includes('/attendance/roster')) {
          return Promise.resolve({
            ok: true,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: () => Promise.resolve({ success: true, count: 1, data: mockRoster }),
          });
        }
        if (url.includes('/attendance/mark')) {
          return Promise.resolve({
            ok: true,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: () => Promise.resolve({ success: true, message: 'Marked' }),
          });
        }
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ success: true }),
        });
      });

      render(
        <MemoryRouter>
          <Presentee />
        </MemoryRouter>
      );

      // Wait for table to load
      await waitFor(() => {
        expect(screen.getByText('Priya Desai')).toBeTruthy();
      });

      // Find Present button
      const presentBtn = screen.getByRole('button', { name: /^present$/i });
      expect(presentBtn).toBeTruthy();

      // Click Present
      fireEvent.click(presentBtn);

      // Inline confirmation appears
      expect(screen.getByText(/mark present\?/i)).toBeTruthy();
      const confirmBtn = screen.getByRole('button', { name: /^confirm$/i });
      const cancelBtn = screen.getByRole('button', { name: /^cancel$/i });
      expect(confirmBtn).toBeTruthy();
      expect(cancelBtn).toBeTruthy();

      // Click cancel dismisses without calling mark
      fireEvent.click(cancelBtn);
      expect(screen.queryByText(/mark present\?/i)).toBeNull();

      // Click Present again and Confirm
      fireEvent.click(screen.getByRole('button', { name: /^present$/i }));
      fireEvent.click(screen.getByRole('button', { name: /^confirm$/i }));

      // Verify fetch was called with /attendance/mark
      await waitFor(() => {
        const markCalls = vi
          .mocked(global.fetch)
          .mock.calls.filter(([url]) => url.includes('/attendance/mark'));
        expect(markCalls.length).toBe(1);
        const requestBody = JSON.parse(markCalls[0][1].body);
        expect(requestBody.employee_id).toBe(2);
        expect(requestBody.status).toBe('present');
      });
    });
  });

  // 4. Calendar Disabling Future Dates
  describe('Calendar Disabling Future Dates', () => {
    it('Future dates in calendar popover have disabled attribute', async () => {
      vi.spyOn(global, 'fetch').mockImplementation(() =>
        Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ success: true, data: [] }),
        })
      );

      render(
        <MemoryRouter>
          <Presentee />
        </MemoryRouter>
      );

      // Click date selector button to open calendar popover
      const dateSelectorBtn = screen.getByRole('button', { name: /today/i });
      fireEvent.click(dateSelectorBtn);

      // Calendar days are rendered
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);

      // If tomorrow is in the same month, find its button
      if (tomorrow.getMonth() === new Date().getMonth()) {
        const tomorrowDay = tomorrow.getDate();
        const tomorrowBtn = screen
          .getAllByRole('button')
          .find((btn) => btn.textContent === String(tomorrowDay));
        if (tomorrowBtn) {
          expect(tomorrowBtn.disabled).toBe(true);
        }
      }
    });
  });
});
