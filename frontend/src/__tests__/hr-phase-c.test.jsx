// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, Routes, Route } from 'react-router-dom';
import ConcentricLeaveGauge from '../components/ConcentricLeaveGauge';
import HRInsight, { _resetInsightCacheForTesting } from '../pages/hr/Insight';
import ProtectedRoute from '../ProtectedRoute';
import * as apiModule from '../api';
import AuthContext, { AuthProvider } from '../AuthContext';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
}));

describe('HR Phase C & Concentric Gauge Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _resetInsightCacheForTesting();
  });

  afterEach(() => {
    cleanup();
  });

  describe('ConcentricLeaveGauge Component Math', () => {
    it('computes exact fractions and arc lengths for casual (5d) and sick (3d)', () => {
      const leaveData = [
        { leave_type: 'casual', days: 5 },
        { leave_type: 'sick', days: 3 },
      ];

      render(
        <ConcentricLeaveGauge data={leaveData} width={240} />
      );

      // Verify total days displayed
      const totalEl = screen.getByTestId('gauge-total-days');
      expect(totalEl.textContent).toBe('8');

      // Verify outer ring (casual: 5d)
      const casualRing = screen.getByTestId('gauge-ring-casual');
      expect(casualRing).toBeDefined();
      expect(casualRing.getAttribute('data-days')).toBe('5');
      expect(Number(casualRing.getAttribute('data-fraction'))).toBeCloseTo(5 / 8, 2);

      // Verify inner ring (sick: 3d)
      const sickRing = screen.getByTestId('gauge-ring-sick');
      expect(sickRing).toBeDefined();
      expect(sickRing.getAttribute('data-days')).toBe('3');
      expect(Number(sickRing.getAttribute('data-fraction'))).toBeCloseTo(3 / 8, 2);

      // Verify legend entries
      const casualLegend = screen.getByTestId('gauge-legend-casual');
      expect(casualLegend.textContent).toContain('casual');
      expect(casualLegend.textContent).toContain('5 d');
      expect(casualLegend.textContent).toContain('63%');

      const sickLegend = screen.getByTestId('gauge-legend-sick');
      expect(sickLegend.textContent).toContain('sick');
      expect(sickLegend.textContent).toContain('3 d');
      expect(sickLegend.textContent).toContain('38%');
    });

    it('renders graceful empty state when all leave days are 0', () => {
      render(
        <ConcentricLeaveGauge data={[{ leave_type: 'casual', days: 0 }]} width={240} />
      );
      expect(screen.getByText(/No leave recorded this month/i)).toBeDefined();
      expect(screen.queryByTestId('concentric-leave-gauge')).toBeNull();
    });
  });

  describe('AI Attendance Insight Page (/hr/insight)', () => {
    const mockInsightData = {
      cards: {
        overall_attendance_percent: 100,
        last_month_overall_attendance_percent: 97.6,
        present_today: 1,
        expected_today: 21,
        on_leave_this_month: 8,
        on_leave_last_month: 17,
        late_today_count: 0,
      },
      weekly_pattern: [
        { weekday: 'Monday', present: 11, absent: 0, late: 0 },
        { weekday: 'Tuesday', present: 10, absent: 0, late: 0 },
        { weekday: 'Wednesday', present: 12, absent: 0, late: 0 },
        { weekday: 'Thursday', present: 10, absent: 0, late: 0 },
        { weekday: 'Friday', present: 10, absent: 0, late: 0 },
      ],
      on_time_late_by_team: [
        { team_id: 1, team_name: 'Team A', on_time: 4, late: 2 },
        { team_id: 2, team_name: 'Team B', on_time: 2, late: 2 },
      ],
      leave_by_type: [
        { leave_type: 'casual', days: 5 },
        { leave_type: 'sick', days: 3 },
      ],
      irregularities: {
        repeat_late: [],
        missing_checkout: {
          count: 3,
          names: ['Arjun Mehta', 'Priya Desai', 'Samarth Nakate'],
        },
        absence_cluster: [],
      },
      insights: [
        {
          title: 'Monthly Attendance Overview',
          text: 'Company attendance is currently tracking at 100% for the current month.',
        },
        {
          title: 'Daily Punctuality',
          text: '0 employee(s) logged in after the 10:00 start time today.',
        },
        {
          title: 'Team Lateness Distribution',
          text: 'Team A had the most late check-ins this month with 2 instances.',
        },
      ],
      insights_source: 'fallback',
    };

    it('renders real insight metrics, weekly pattern, irregularities, team punctuality and insights', async () => {
      apiModule.apiFetch.mockResolvedValue({
        success: true,
        data: mockInsightData,
      });

      render(
        <BrowserRouter>
          <HRInsight />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText(/AI Attendance Insight/i)).toBeDefined();
        expect(screen.getByText(/vs 97.6% last month/i)).toBeDefined();
        expect(screen.getByText('/ 21')).toBeDefined();
        expect(screen.getByText(/vs 17 days last month/i)).toBeDefined();
        expect(screen.getByText(/Logged in after 10:00 AM/i)).toBeDefined();
      });

      // Weekly pattern
      expect(screen.getByText(/Weekly attendance pattern/i)).toBeDefined();
      expect(screen.getByText('Mon')).toBeDefined();
      expect(screen.getByText('Wed')).toBeDefined();

      // Irregularities
      expect(screen.getByText(/Missing Check-outs/i)).toBeDefined();
      expect(screen.getByText(/Arjun Mehta, Priya Desai, Samarth Nakate/i)).toBeDefined();

      // Team punctuality takeaway
      expect(screen.getByText(/Team A has the highest on-time rate at 67%/i)).toBeDefined();

      // 3 Insights
      expect(screen.getByText('Monthly Attendance Overview')).toBeDefined();
      expect(screen.getByText('Daily Punctuality')).toBeDefined();
      expect(screen.getByText('Team Lateness Distribution')).toBeDefined();

      // Fallback insight footer
      expect(screen.getByText(/Automatic summary from the numbers above./i)).toBeDefined();
    });

    it('displays Gemini explanation when insights_source is gemini', async () => {
      apiModule.apiFetch.mockResolvedValue({
        success: true,
        data: {
          ...mockInsightData,
          insights_source: 'gemini',
        },
      });

      render(
        <BrowserRouter>
          <HRInsight />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(
          screen.getByText(
            /Written by Gemini from the numbers above. It never judges a person./i
          )
        ).toBeDefined();
      });
    });

    it('toggles repeat late list when +N more and Show less are clicked', async () => {
      const mockRepeatLate = [
        { full_name: 'Employee One', count: 5 },
        { full_name: 'Employee Two', count: 4 },
        { full_name: 'Employee Three', count: 4 },
        { full_name: 'Employee Four', count: 3 },
        { full_name: 'Employee Five', count: 3 },
        { full_name: 'Employee Six', count: 3 },
        { full_name: 'Employee Seven', count: 3 },
      ];

      apiModule.apiFetch.mockResolvedValue({
        success: true,
        data: {
          ...mockInsightData,
          irregularities: {
            ...mockInsightData.irregularities,
            repeat_late: mockRepeatLate,
          },
        },
      });

      render(
        <BrowserRouter>
          <HRInsight />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Employee One')).toBeDefined();
        expect(screen.getByText('+2 more')).toBeDefined();
      });

      // Employee Six is not rendered initially (only top 5)
      expect(screen.queryByText('Employee Six')).toBeNull();

      // Click +2 more to expand
      fireEvent.click(screen.getByText('+2 more'));

      // Now Employee Six is visible and button shows 'Show less'
      expect(screen.getByText('Employee Six')).toBeDefined();
      expect(screen.getByText('Show less')).toBeDefined();

      // Click Show less to collapse
      fireEvent.click(screen.getByText('Show less'));

      // Collapsed again
      expect(screen.queryByText('Employee Six')).toBeNull();
      expect(screen.getByText('+2 more')).toBeDefined();
    });

    it('handles empty sections gracefully without tall blank cards', async () => {
      apiModule.apiFetch.mockResolvedValue({
        success: true,
        data: {
          cards: {
            overall_attendance_percent: 0,
            last_month_overall_attendance_percent: 0,
            present_today: 0,
            expected_today: 0,
            on_leave_this_month: 0,
            on_leave_last_month: 0,
            late_today_count: 0,
          },
          weekly_pattern: [],
          on_time_late_by_team: [],
          leave_by_type: [],
          irregularities: {
            repeat_late: [],
            missing_checkout: { count: 0, names: [] },
            absence_cluster: [],
          },
          insights: [],
          insights_source: 'fallback',
        },
      });

      const { container } = render(
        <BrowserRouter>
          <HRInsight />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('No irregularities this month')).toBeDefined();
        expect(screen.getByText('No leave recorded this month')).toBeDefined();
        expect(screen.getByText('No team punctuality data recorded this month')).toBeDefined();
        expect(screen.getByText('No attendance recorded in these weeks')).toBeDefined();
      });
    });
  });

  describe('Route Access Control', () => {
    it('redirects unauthorized leader or employee away from /hr/insight', () => {
      const mockAuthContext = {
        user: { id: 1, name: 'Rahul Verma', role: 'leader' },
        login: vi.fn(),
        logout: vi.fn(),
      };

      render(
        <AuthContext.Provider value={mockAuthContext}>
          <MemoryRouter initialEntries={['/hr/insight']}>
            <Routes>
              <Route
                path="/hr/insight"
                element={
                  <ProtectedRoute allow={['hr']}>
                    <div>HR Insight Secret Content</div>
                  </ProtectedRoute>
                }
              />
              <Route path="/leader" element={<div>Leader Dashboard Destination</div>} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      );

      // Should redirect to /leader
      expect(screen.queryByText('HR Insight Secret Content')).toBeNull();
      expect(screen.getByText('Leader Dashboard Destination')).toBeDefined();
    });

    it('redirects unauthorized employee away from /hr/insight', () => {
      const mockAuthContext = {
        user: { id: 2, name: 'Priya Desai', role: 'employee' },
        login: vi.fn(),
        logout: vi.fn(),
      };

      render(
        <AuthContext.Provider value={mockAuthContext}>
          <MemoryRouter initialEntries={['/hr/insight']}>
            <Routes>
              <Route
                path="/hr/insight"
                element={
                  <ProtectedRoute allow={['hr']}>
                    <div>HR Insight Secret Content</div>
                  </ProtectedRoute>
                }
              />
              <Route path="/employee" element={<div>Employee Dashboard Destination</div>} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      );

      // Should redirect to /employee
      expect(screen.queryByText('HR Insight Secret Content')).toBeNull();
      expect(screen.getByText('Employee Dashboard Destination')).toBeDefined();
    });
  });
});
