// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Attendance, { isCorrectable, showsMarker } from '../pages/employee/Attendance';
import * as apiModule from '../api';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
}));

describe('Employee Attendance Correction Feature Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  describe('Eligibility Helper isCorrectable', () => {
    it('returns false for weekends, future dates, earlier months, present, leave, pending dates, and true for absent, half-day, and not-marked past working days this month', () => {
      const now = new Date();
      const curYear = now.getFullYear();
      const curMonth = now.getMonth() + 1;
      const curDay = now.getDate();

      // Find a weekday in the current month <= today
      let pastWeekdayStr = '';
      for (let day = curDay; day >= 1; day--) {
        const dObj = new Date(curYear, curMonth - 1, day);
        const dayOfWeek = dObj.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          pastWeekdayStr = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          break;
        }
      }

      // Find a weekend in the current month
      let weekendDateStr = '';
      for (let day = 1; day <= 28; day++) {
        const dObj = new Date(curYear, curMonth - 1, day);
        const dayOfWeek = dObj.getDay();
        if (dayOfWeek === 0 || dayOfWeek === 6) {
          weekendDateStr = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          break;
        }
      }

      // 1. Weekend -> false
      expect(isCorrectable(weekendDateStr, { status: 'absent' }, new Set())).toBe(false);

      // 2. Future date -> false
      const futureDateStr = `${curYear + 1}-01-15`;
      expect(isCorrectable(futureDateStr, { status: 'absent' }, new Set())).toBe(false);

      // 3. Earlier month -> false
      let prevYear = curYear;
      let prevMonth = curMonth - 1;
      if (prevMonth === 0) {
        prevMonth = 12;
        prevYear = curYear - 1;
      }
      const earlierMonthDateStr = `${prevYear}-${String(prevMonth).padStart(2, '0')}-15`;
      expect(isCorrectable(earlierMonthDateStr, { status: 'absent' }, new Set())).toBe(false);

      // 4. Present -> false
      expect(isCorrectable(pastWeekdayStr, { status: 'present' }, new Set())).toBe(false);

      // 5. Leave -> false
      expect(isCorrectable(pastWeekdayStr, { status: 'leave' }, new Set())).toBe(false);

      // 6. Logged in -> false
      expect(isCorrectable(pastWeekdayStr, { status: 'logged_in' }, new Set())).toBe(false);

      // 7. Pending dates -> false
      const pendingSet = new Set([pastWeekdayStr]);
      expect(isCorrectable(pastWeekdayStr, { status: 'absent' }, pendingSet)).toBe(false);

      // 8. Absent day this month -> true
      expect(isCorrectable(pastWeekdayStr, { status: 'absent' }, new Set())).toBe(true);

      // 9. Half-day this month -> true
      expect(isCorrectable(pastWeekdayStr, { status: 'half-day' }, new Set())).toBe(true);

      // 10. Past working day with no record -> true (correctable)
      expect(isCorrectable(pastWeekdayStr, null, new Set())).toBe(true);

      // 11. Past working day with not_marked status -> true (correctable)
      expect(isCorrectable(pastWeekdayStr, { status: 'not_marked' }, new Set())).toBe(true);
    });
  });

  describe('Marker Helper showsMarker', () => {
    it('returns true ONLY for absent and half-day, and false for not-marked, present, leave, weekends, and pending dates', () => {
      const now = new Date();
      const curYear = now.getFullYear();
      const curMonth = now.getMonth() + 1;
      const curDay = now.getDate();

      let pastWeekdayStr = '';
      for (let day = curDay; day >= 1; day--) {
        const dObj = new Date(curYear, curMonth - 1, day);
        const dayOfWeek = dObj.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          pastWeekdayStr = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          break;
        }
      }

      // 1. Absent -> true
      expect(showsMarker(pastWeekdayStr, { status: 'absent' }, new Set())).toBe(true);

      // 2. Half-day -> true
      expect(showsMarker(pastWeekdayStr, { status: 'half-day' }, new Set())).toBe(true);

      // 3. Not marked / null record -> false (no marker)
      expect(showsMarker(pastWeekdayStr, null, new Set())).toBe(false);
      expect(showsMarker(pastWeekdayStr, { status: 'not_marked' }, new Set())).toBe(false);

      // 4. Present -> false
      expect(showsMarker(pastWeekdayStr, { status: 'present' }, new Set())).toBe(false);

      // 5. Leave -> false
      expect(showsMarker(pastWeekdayStr, { status: 'leave' }, new Set())).toBe(false);

      // 6. Pending request -> false
      expect(showsMarker(pastWeekdayStr, { status: 'absent' }, new Set([pastWeekdayStr]))).toBe(false);
    });
  });

  describe('Attendance Page - Today Card & Correction Layout', () => {
    it('shows Today attendance card and Leave balance card in the top row', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({ success: true, data: [] });
        }
        if (endpoint === '/attendance/corrections/mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <Attendance />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Attendance corrections')).toBeTruthy();
      });

      // Verification: Today's attendance and Leave balance are rendered
      expect(screen.getByText("Today's attendance")).toBeTruthy();
      expect(screen.getByText(/Leave balance/i)).toBeTruthy();
    });

    it('renders the Attendance corrections card and My correction requests list with status chips', async () => {
      const mockCorrections = [
        {
          request_id: 1,
          date: '2026-10-15',
          requested_status: 'present',
          status_at_request: 'absent',
          reason: 'Biometric fingerprint scanner was unresponsive',
          status: 'pending',
          decided_by_name: null,
          decision_note: null,
          created_at: '2026-10-16T10:00:00Z',
        },
        {
          request_id: 2,
          date: '2026-10-12',
          requested_status: 'half-day',
          status_at_request: 'absent',
          reason: 'Worked first half from office',
          status: 'approved',
          decided_by_name: 'Divya Nair',
          decision_note: 'Verified with manager logs',
          created_at: '2026-10-13T10:00:00Z',
        },
        {
          request_id: 3,
          date: '2026-10-08',
          requested_status: 'present',
          status_at_request: 'absent',
          reason: 'Forgot to mark attendance',
          status: 'rejected',
          decided_by_name: 'Divya Nair',
          decision_note: 'No badge swipe found',
          created_at: '2026-10-09T10:00:00Z',
        },
      ];

      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({
            success: true,
            data: [
              { date: '2026-10-15', status: 'absent' },
              { date: '2026-10-12', status: 'half-day' },
              { date: '2026-10-08', status: 'absent' },
            ],
          });
        }
        if (endpoint === '/attendance/corrections/mine') {
          return Promise.resolve({ success: true, data: mockCorrections });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <Attendance />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Attendance corrections')).toBeTruthy();
      });

      // Status chips rendered in table
      await waitFor(() => {
        expect(screen.getAllByText('Pending').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Approved').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Rejected').length).toBeGreaterThanOrEqual(1);
      });

      // Reason truncated text rendered
      expect(screen.getByText(/Biometric fingerprint scanner was unresponsive/i)).toBeTruthy();

      // HR notes rendered
      expect(screen.getByText(/Verified with manager logs \(Divya Nair\)/i)).toBeTruthy();
      expect(screen.getByText(/No badge swipe found \(Divya Nair\)/i)).toBeTruthy();
    });
  });

  describe('Modal Interaction and Validation', () => {
    it('header button opens the modal and submits correction request with valid inputs', async () => {
      const now = new Date();
      const curYear = now.getFullYear();
      const curMonth = now.getMonth() + 1;
      const curDay = now.getDate();

      // Find an eligible past weekday
      let eligibleWeekday = '';
      for (let day = curDay; day >= 1; day--) {
        const dObj = new Date(curYear, curMonth - 1, day);
        const dayOfWeek = dObj.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          eligibleWeekday = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          break;
        }
      }

      apiModule.apiFetch.mockImplementation((endpoint, options) => {
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({
            success: true,
            data: [{ date: eligibleWeekday, status: 'absent' }],
          });
        }
        if (endpoint === '/attendance/corrections/mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        if (endpoint === '/attendance/corrections' && options.method === 'POST') {
          return Promise.resolve({
            success: true,
            message: 'Attendance correction request submitted successfully',
            data: { request_id: 99, date: eligibleWeekday, requested_status: 'present', status: 'pending' },
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <Attendance />
        </MemoryRouter>
      );

      const openBtn = await screen.findByRole('button', { name: /^request correction$/i });
      fireEvent.click(openBtn);

      // Modal dialog opened
      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeTruthy();
      });

      const submitBtn = screen.getByRole('button', { name: /^submit request$/i });
      const reasonInput = screen.getByLabelText(/^reason$/i);

      // Empty reason blocks submission (button disabled)
      expect(submitBtn.disabled).toBe(true);

      // Typing valid reason
      fireEvent.change(reasonInput, { target: { value: 'Biometric error, worked in office whole day' } });
      expect(submitBtn.disabled).toBe(false);

      // Exceeding 255 chars blocks submission
      fireEvent.change(reasonInput, { target: { value: 'A'.repeat(256) } });
      expect(submitBtn.disabled).toBe(true);

      // Set back to valid
      fireEvent.change(reasonInput, { target: { value: 'Biometric error, worked in office whole day' } });
      expect(submitBtn.disabled).toBe(false);

      // Submit form
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(apiModule.apiFetch).toHaveBeenCalledWith(
          '/attendance/corrections',
          expect.objectContaining({
            method: 'POST',
            body: {
              date: eligibleWeekday,
              requested_status: 'present',
              reason: 'Biometric error, worked in office whole day',
            },
          })
        );
      });

      // Success banner shown
      await waitFor(() => {
        expect(screen.getByText('Request sent to HR')).toBeTruthy();
      });
    });

    it('shows backend 409 error message inline in the modal when submission fails', async () => {
      const now = new Date();
      const curYear = now.getFullYear();
      const curMonth = now.getMonth() + 1;
      const curDay = now.getDate();

      let eligibleWeekday = '';
      for (let day = curDay; day >= 1; day--) {
        const dObj = new Date(curYear, curMonth - 1, day);
        const dayOfWeek = dObj.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          eligibleWeekday = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          break;
        }
      }

      apiModule.apiFetch.mockImplementation((endpoint, options) => {
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({
            success: true,
            data: [{ date: eligibleWeekday, status: 'absent' }],
          });
        }
        if (endpoint === '/attendance/corrections/mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        if (endpoint === '/attendance/corrections' && options.method === 'POST') {
          return Promise.reject(new Error('A pending correction request already exists for this employee and date'));
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <Attendance />
        </MemoryRouter>
      );

      const openBtn = await screen.findByRole('button', { name: /^request correction$/i });
      fireEvent.click(openBtn);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeTruthy();
      });

      const reasonInput = screen.getByLabelText(/^reason$/i);
      fireEvent.change(reasonInput, { target: { value: 'Valid explanation for attendance' } });

      const submitBtn = screen.getByRole('button', { name: /^submit request$/i });
      fireEvent.click(submitBtn);

      // Inline error displayed
      await waitFor(() => {
        expect(
          screen.getByText('A pending correction request already exists for this employee and date')
        ).toBeTruthy();
      });
    });

    it('enables Request correction button when only not-marked past working days exist', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.startsWith('/attendance?')) {
          // No records at all -> past working days in month are not-marked and correctable
          return Promise.resolve({
            success: true,
            data: [],
          });
        }
        if (endpoint === '/attendance/corrections/mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <Attendance />
        </MemoryRouter>
      );

      const requestBtn = await screen.findByRole('button', { name: /^request correction$/i });
      expect(requestBtn.disabled).toBe(false);
    });

    it('disables Request correction button with title "No dates to correct" when all past days are present or leave', async () => {
      const now = new Date();
      const curYear = now.getFullYear();
      const curMonth = now.getMonth() + 1;
      const curDay = now.getDate();

      const allPresentRecords = [];
      for (let day = 1; day <= curDay; day++) {
        const dStr = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        allPresentRecords.push({ date: dStr, status: 'present' });
      }

      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({
            success: true,
            data: allPresentRecords,
          });
        }
        if (endpoint === '/attendance/corrections/mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <Attendance />
        </MemoryRouter>
      );

      const requestBtn = await screen.findByRole('button', { name: /^request correction$/i });
      expect(requestBtn.disabled).toBe(true);
      expect(requestBtn.getAttribute('title')).toBe('No dates to correct');
    });

    it('shows muted helper line and defaults to present when modal is open for a date with no record', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({
            success: true,
            data: [],
          });
        }
        if (endpoint === '/attendance/corrections/mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <Attendance />
        </MemoryRouter>
      );

      const openBtn = await screen.findByRole('button', { name: /^request correction$/i });
      fireEvent.click(openBtn);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeTruthy();
      });

      expect(
        screen.getByText('No attendance record for this day. HR will review your request.')
      ).toBeTruthy();

      const statusSelect = screen.getByLabelText(/^requested status$/i);
      expect(statusSelect.value).toBe('present');
    });

    it('renders Attendance overview card with working days subtitle, segmented progress bar, and not marked count', async () => {
      apiModule.apiFetch.mockImplementation((endpoint) => {
        if (endpoint.startsWith('/attendance?')) {
          return Promise.resolve({
            success: true,
            data: [
              { date: '2026-10-01', status: 'present' },
              { date: '2026-10-02', status: 'half-day' },
              { date: '2026-10-05', status: 'absent' },
            ],
          });
        }
        if (endpoint === '/attendance/corrections/mine') {
          return Promise.resolve({ success: true, data: [] });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <Attendance />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Attendance overview')).toBeTruthy();
      });

      expect(screen.getByText(/working days so far/i)).toBeTruthy();
      expect(screen.getByText(/Not marked:/i)).toBeTruthy();
      expect(screen.getByRole('progressbar')).toBeTruthy();
    });
  });
});
