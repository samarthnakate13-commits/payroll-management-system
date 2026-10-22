// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import PayslipsDirectory from '../components/admin/PayslipsDirectory';
import * as adminApi from '../pages/admin/adminApi';

const mockTeams = [
  { team_id: 1, team_name: 'Team A' },
  { team_id: 2, team_name: 'Team B' },
  { team_id: 3, team_name: 'Team C' }
];

const mockRows = [
  {
    payroll_id: 101,
    employee_id: 1,
    full_name: 'Rahul Verma',
    employee_name: 'Rahul Verma',
    designation: 'Team Lead',
    team_id: 1,
    team_name: 'Team A',
    department_name: 'Developers',
    month: 10,
    year: 2026,
    gross_pay: 95000,
    total_deductions: 11400,
    net_pay: 83600,
    status: 'processed',
    payment_status: 'released',
    deductions: [
      { type: 'PF', amount: 6840 },
      { type: 'Tax', amount: 4560 }
    ]
  },
  {
    payroll_id: 102,
    employee_id: 2,
    full_name: 'Priya Desai',
    employee_name: 'Priya Desai',
    designation: 'Marketing Lead',
    team_id: 2,
    team_name: 'Team B',
    department_name: 'Marketing',
    month: 10,
    year: 2026,
    gross_pay: 60000,
    total_deductions: 7200,
    net_pay: 52800,
    status: 'processed',
    payment_status: 'held',
    deductions: [
      { type: 'PF', amount: 4320 },
      { type: 'Tax', amount: 2880 }
    ]
  }
];

describe('Admin Payslips Directory Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();

    vi.spyOn(adminApi, 'getTeams').mockResolvedValue({
      success: true,
      data: mockTeams
    });

    vi.spyOn(adminApi, 'getPayslipDirectory').mockResolvedValue({
      success: true,
      data: mockRows,
      total: mockRows.length,
      page: 1,
      limit: 20
    });

    vi.spyOn(adminApi, 'getEmployeePayrollHistory').mockResolvedValue({
      success: true,
      data: [mockRows[0]]
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('1. typing in search calls the API with search after debounce', async () => {
    render(<PayslipsDirectory selectedMonth={10} selectedYear={2026} />);

    await waitFor(() => {
      expect(screen.getByText('Rahul Verma')).toBeTruthy();
    });

    const searchInput = screen.getByPlaceholderText('Search employee name');
    fireEvent.change(searchInput, { target: { value: 'Rahul' } });

    await waitFor(
      () => {
        expect(adminApi.getPayslipDirectory).toHaveBeenCalledWith(
          expect.objectContaining({ search: 'Rahul' })
        );
      },
      { timeout: 1000 }
    );
  });

  it('2. selecting Team B sends team_id=2', async () => {
    render(<PayslipsDirectory selectedMonth={10} selectedYear={2026} />);

    await waitFor(() => {
      expect(screen.getByText('All teams')).toBeTruthy();
    });

    const teamSelect = screen.getByLabelText('Filter by team');
    fireEvent.change(teamSelect, { target: { value: '2' } });

    await waitFor(() => {
      expect(adminApi.getPayslipDirectory).toHaveBeenCalledWith(
        expect.objectContaining({ team_id: '2' })
      );
    });
  });

  it('3. Payment "Held" sends payment_state=held', async () => {
    render(<PayslipsDirectory selectedMonth={10} selectedYear={2026} />);

    await waitFor(() => {
      expect(screen.getByText('All')).toBeTruthy();
    });

    const paymentSelect = screen.getByLabelText('Filter by payment state');
    fireEvent.change(paymentSelect, { target: { value: 'held' } });

    await waitFor(() => {
      expect(adminApi.getPayslipDirectory).toHaveBeenCalledWith(
        expect.objectContaining({ payment_state: 'held' })
      );
    });
  });

  it('4. Reset clears all filters', async () => {
    render(<PayslipsDirectory selectedMonth={10} selectedYear={2026} />);

    await waitFor(() => {
      expect(screen.getByText('Rahul Verma')).toBeTruthy();
    });

    const searchInput = screen.getByPlaceholderText('Search employee name');
    fireEvent.change(searchInput, { target: { value: 'Something' } });

    const paymentSelect = screen.getByLabelText('Filter by payment state');
    fireEvent.change(paymentSelect, { target: { value: 'paid' } });

    const resetButton = screen.getByRole('button', { name: 'Reset' });
    fireEvent.click(resetButton);

    expect(searchInput.value).toBe('');
    expect(paymentSelect.value).toBe('');

    await waitFor(() => {
      expect(adminApi.getPayslipDirectory).toHaveBeenCalledWith(
        expect.objectContaining({
          month: 10,
          year: 2026,
          page: 1,
          limit: 20
        })
      );
    });
  });

  it('5. clicking a name opens the history panel and Esc closes it', async () => {
    render(<PayslipsDirectory selectedMonth={10} selectedYear={2026} />);

    await waitFor(() => {
      expect(screen.getByText('Rahul Verma')).toBeTruthy();
    });

    const employeeButton = screen.getByRole('button', { name: 'Rahul Verma' });
    fireEvent.click(employeeButton);

    await waitFor(() => {
      expect(adminApi.getEmployeePayrollHistory).toHaveBeenCalledWith(1);
      expect(screen.getByText('Payroll History (Newest First)')).toBeTruthy();
    });

    // Press Escape to close
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByText('Payroll History (Newest First)')).toBeNull();
    });
  });

  it('6. empty state shows when the API returns zero rows', async () => {
    adminApi.getPayslipDirectory.mockResolvedValueOnce({
      success: true,
      data: [],
      total: 0,
      page: 1,
      limit: 20
    });

    render(<PayslipsDirectory selectedMonth={10} selectedYear={2026} />);

    await waitFor(() => {
      expect(screen.getByText('No payslips match these filters')).toBeTruthy();
    });
  });
});
