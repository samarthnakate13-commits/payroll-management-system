/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import HRSalary from '../pages/hr/Salary';
import HRCorrections from '../pages/hr/Corrections';
import HRChat from '../pages/hr/Chat';
import Profile from '../pages/employee/Profile';
import * as apiModule from '../api';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
}));

describe('HR Phase B Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  describe('Salary Structures (/hr/salary)', () => {
    it('renders salary structures list, supports filtering, and handles "No structure" chip', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint === '/salary') {
          return Promise.resolve({
            data: [
              {
                employee_id: 1,
                full_name: 'Rahul Verma',
                team_id: 1,
                team_name: 'Team A',
                salary_structure_id: 12,
                basic_pay: 60000,
                hra: 24000,
                da: 6000,
                other_allowances: 5000,
                total_salary: 95000,
                effective_from: '2021-01-10',
              },
              {
                employee_id: 20,
                full_name: 'Samyak Jain',
                team_id: 2,
                team_name: 'Team B',
                salary_structure_id: null,
                basic_pay: null,
                hra: null,
                da: null,
                other_allowances: null,
                total_salary: null,
                effective_from: null,
              },
            ],
          });
        }
        if (endpoint === '/teams') {
          return Promise.resolve({
            data: [
              { team_id: 1, team_name: 'Team A' },
              { team_id: 2, team_name: 'Team B' },
            ],
          });
        }
        return Promise.resolve({});
      });

      render(
        <BrowserRouter>
          <HRSalary />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Rahul Verma')).toBeDefined();
        expect(screen.getByText('Samyak Jain')).toBeDefined();
      });

      // Samyak Jain has no structure -> shows No structure chip
      expect(screen.getByText('No structure')).toBeDefined();

      // Test Search
      const searchInput = screen.getByPlaceholderText(/Search by employee or team/i);
      fireEvent.change(searchInput, { target: { value: 'Rahul' } });

      await waitFor(() => {
        expect(screen.queryByText('Samyak Jain')).toBeNull();
      });
      expect(screen.getByText('Rahul Verma')).toBeDefined();
    });

    it('opens Set Salary drawer and displays live calculated total', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.includes('/salary')) {
          return Promise.resolve({
            data: [
              {
                employee_id: 1,
                full_name: 'Rahul Verma',
                team_id: 1,
                team_name: 'Team A',
                salary_structure_id: 12,
                basic_pay: 50000,
                hra: 20000,
                da: 5000,
                other_allowances: 2000,
                total_salary: 77000,
                effective_from: '2021-01-10',
              },
            ],
          });
        }
        if (endpoint.includes('/teams')) return Promise.resolve({ data: [] });
        return Promise.resolve({});
      });

      render(
        <BrowserRouter>
          <HRSalary />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Rahul Verma')).toBeDefined();
      });

      fireEvent.click(screen.getByText('Set salary'));

      // Drawer opens
      expect(screen.getByText('Set Salary Structure')).toBeDefined();
      expect(screen.getByText(/Setting salary adds a new revision/i)).toBeDefined();

      const basicInput = screen.getByPlaceholderText('e.g. 50000');
      fireEvent.change(basicInput, { target: { value: '60000' } });

      // Live total should update (60000 + 20000 + 5000 + 2000 = 87000)
      expect(screen.getByText(/₹ 87,000 \/ month/i)).toBeDefined();
    });
  });

  describe('Attendance Corrections (/hr/corrections)', () => {
    it('shows "Admin decides" disabled button for leader requests and allows review for employee', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.includes('status=pending')) {
          return Promise.resolve({
            data: [
              {
                request_id: 101,
                employee_id: 2,
                employee_name: 'Priya Desai',
                team_name: 'Team A',
                role: 'employee',
                date: '2026-10-05',
                requested_status: 'present',
                status_at_request: null,
                reason: 'Scanner malfunction',
                created_at: '2026-10-06T08:00:00.000Z',
              },
              {
                request_id: 102,
                employee_id: 1,
                employee_name: 'Rahul Verma',
                team_name: 'Team A',
                role: 'leader',
                date: '2026-10-05',
                requested_status: 'present',
                status_at_request: 'half-day',
                reason: 'Team meeting attendance',
                created_at: '2026-10-06T08:30:00.000Z',
              },
            ],
          });
        }
        if (endpoint.includes('/attendance/corrections')) {
          return Promise.resolve({ data: [] });
        }
        return Promise.resolve({});
      });

      render(
        <BrowserRouter>
          <HRCorrections />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Priya Desai')).toBeDefined();
        expect(screen.getByText('Rahul Verma')).toBeDefined();
      });

      // Employee request has Review button
      const reviewButtons = screen.getAllByRole('button', { name: /Review/i });
      expect(reviewButtons.length).toBe(1);

      // Leader request has disabled 'Admin decides' button
      const adminDecidesBtn = screen.getByRole('button', { name: /Admin decides/i });
      expect(adminDecidesBtn).toBeDefined();
      expect(adminDecidesBtn.disabled).toBe(true);

      // Open review drawer
      fireEvent.click(reviewButtons[0]);
      expect(screen.getByText('Review Correction Request')).toBeDefined();

      // Validate required note: empty note -> blocked
      fireEvent.click(screen.getByRole('button', { name: /Approve/i }));
      expect(screen.getByText(/Decision note is required/i)).toBeDefined();
    });
  });

  describe('Chat Queries (/hr/chat)', () => {
    it('renders escalated open chat queries and validates reply', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.includes('status=open')) {
          return Promise.resolve({
            data: [
              {
                query_id: 201,
                employee_id: 18,
                employee_name: 'Samarth Nakate',
                team_name: 'Team A',
                question_text: 'How many leaves days are remaining',
                bot_response: 'ESCALATE: Employee is asking about leave balance.',
                escalated: 1,
                status: 'open',
              },
            ],
          });
        }
        if (endpoint.includes('status=resolved')) {
          return Promise.resolve({ data: [] });
        }
        return Promise.resolve({});
      });

      render(
        <BrowserRouter>
          <HRChat />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Samarth Nakate')).toBeDefined();
        expect(screen.getByText('How many leaves days are remaining')).toBeDefined();
      });

      const replyButton = screen.getByRole('button', { name: /Send and resolve/i });
      expect(replyButton.disabled).toBe(true); // draft empty
    });
  });

  describe('Profile (/hr/profile)', () => {
    it('renders read-only HR profile details matching leader layout', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.includes('/employees/me')) {
          return Promise.resolve({
            data: {
              full_name: 'Divya Nair',
              email: 'divya@payroll.com',
              role: 'hr',
              team_name: 'Team A',
              department_name: 'Marketing',
              date_of_joining: '2019-04-01',
              designation: 'HR Manager',
              contact_number: '9876500011',
              employment_status: 'active',
              bank_account_masked: '•••• •••• 1111',
            },
          });
        }
        return Promise.resolve({});
      });

      render(
        <BrowserRouter>
          <Profile />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Divya Nair')).toBeDefined();
        expect(screen.getAllByText(/HR Manager/i).length).toBeGreaterThan(0);
        expect(screen.getByText('divya@payroll.com')).toBeDefined();
        expect(screen.getByText('•••• •••• 1111')).toBeDefined();
      });
    });
  });
});
