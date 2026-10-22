// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import AuthContext from '../AuthContext';
import ProtectedRoute from '../ProtectedRoute';
import Payslips from '../pages/employee/Payslips';
import Leave from '../pages/employee/Leave';
import * as apiModule from '../api';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
}));

describe('Employee Verification Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  describe('Route Protection', () => {
    it('redirects unauthenticated user to /login when attempting to access /employee', () => {
      render(
        <AuthContext.Provider value={{ user: null, login: vi.fn(), logout: vi.fn() }}>
          <MemoryRouter initialEntries={['/employee']}>
            <Routes>
              <Route path="/login" element={<div>Login Page</div>} />
              <Route
                path="/employee"
                element={
                  <ProtectedRoute allow={['employee']}>
                    <div>Employee Dashboard</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      );

      expect(screen.getByText('Login Page')).toBeTruthy();
      expect(screen.queryByText('Employee Dashboard')).toBeNull();
    });

    it('redirects employee attempting to access /leader or /admin to /employee', () => {
      const mockEmployeeUser = { user_id: 17, employee_id: 2, role: 'employee' };

      render(
        <AuthContext.Provider value={{ user: mockEmployeeUser, login: vi.fn(), logout: vi.fn() }}>
          <MemoryRouter initialEntries={['/admin']}>
            <Routes>
              <Route path="/employee" element={<div>Employee Home</div>} />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allow={['admin_manager']}>
                    <div>Admin Dashboard</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      );

      expect(screen.getByText('Employee Home')).toBeTruthy();
      expect(screen.queryByText('Admin Dashboard')).toBeNull();
    });
  });

  describe('Leave Days Validation', () => {
    it('blocks leave application when requested days exceed remaining balance', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint === '/leave/balance') {
          return Promise.resolve({
            data: { year: 2026, total: 12, used: 9, pending: 0, remaining: 3 }
          });
        }
        if (endpoint === '/leaves') {
          return Promise.resolve({ data: [] });
        }
        return Promise.resolve({ data: {} });
      });

      render(
        <MemoryRouter initialEntries={['/employee/leave?apply=true']}>
          <Leave />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/3 leave days available/i)).toBeTruthy();
      });

      // Request 4 days: 2026-12-01 to 2026-12-04
      const startInput = screen.getByLabelText(/start date/i);
      const endInput = screen.getByLabelText(/end date/i);
      const reasonInput = screen.getByPlaceholderText(/enter reason for leave/i);

      fireEvent.change(startInput, { target: { value: '2026-12-01' } });
      fireEvent.change(endInput, { target: { value: '2026-12-04' } });
      fireEvent.change(reasonInput, { target: { value: 'Vacation' } });

      const submitBtn = screen.getByRole('button', { name: /submit/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(
          screen.getByText(/Not enough leave days remaining/i)
        ).toBeTruthy();
      });
    });

    it('blocks leave application spanning across two years', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint === '/leave/balance') {
          return Promise.resolve({
            data: { year: 2026, total: 12, used: 9, pending: 0, remaining: 3 }
          });
        }
        if (endpoint === '/leaves') {
          return Promise.resolve({ data: [] });
        }
        return Promise.resolve({ data: {} });
      });

      render(
        <MemoryRouter initialEntries={['/employee/leave?apply=true']}>
          <Leave />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/3 leave days available/i)).toBeTruthy();
      });

      const startInput = screen.getByLabelText(/start date/i);
      const endInput = screen.getByLabelText(/end date/i);
      const reasonInput = screen.getByPlaceholderText(/enter reason for leave/i);

      fireEvent.change(startInput, { target: { value: '2026-12-30' } });
      fireEvent.change(endInput, { target: { value: '2027-01-02' } });
      fireEvent.change(reasonInput, { target: { value: 'New Year' } });

      const submitBtn = screen.getByRole('button', { name: /submit/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(
          screen.getByText(/Start date and end date must be in the same year/i)
        ).toBeTruthy();
      });
    });
  });

  describe('Loss of Pay Rendering in Payslips', () => {
    it('renders Loss of pay line with absent days note and formula note in breakdown', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint === '/payroll') {
          return Promise.resolve({
            data: [
              {
                payroll_id: 101,
                employee_id: 2,
                month: 9,
                year: 2026,
                gross_pay: 54500,
                total_deductions: 8356.67,
                net_pay: 46143.33,
                status: 'processed',
                payment_status: 'released'
              }
            ]
          });
        }
        if (endpoint === '/payroll/101') {
          return Promise.resolve({
            data: {
              payroll_id: 101,
              employee_id: 2,
              month: 9,
              year: 2026,
              gross_pay: 54500,
              total_deductions: 8356.67,
              net_pay: 46143.33,
              status: 'processed',
              payment_status: 'released',
              lop_days: 1,
              salary_structure: {
                basic_pay: 35000,
                hra: 14000,
                da: 3500,
                other_allowances: 2000
              },
              deductions: [
                { deduction_id: 1, type: 'PF', amount: 3924 },
                { deduction_id: 2, type: 'Tax', amount: 2616 },
                { deduction_id: 3, type: 'Loss of pay', amount: 1816.67 }
              ]
            }
          });
        }
        return Promise.resolve({ data: {} });
      });

      render(
        <MemoryRouter>
          <Payslips />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('September 2026')).toBeTruthy();
      });

      // Click "View" button for the payslip row
      const viewButton = screen.getByRole('button', { name: /^view$/i });
      fireEvent.click(viewButton);

      // Verify Loss of pay row, lop_days line, and formula note appear
      await waitFor(() => {
        expect(screen.getByText(/1 day absent without leave/i)).toBeTruthy();
        expect(
          screen.getByText(/Loss of pay = gross pay \/ 30 x unpaid absent days/i)
        ).toBeTruthy();
      });
    });
  });
});
