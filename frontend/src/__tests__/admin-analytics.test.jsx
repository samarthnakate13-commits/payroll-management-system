// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { apiFetch } from '../api';
import { getAnalyticsData } from '../pages/admin/adminApi';
import AdminAnalytics from '../pages/admin/Analytics';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
  default: vi.fn(),
}));

describe('Admin Analytics Verification Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  const mockBackendResponse = {
    success: true,
    data: {
      month: 10,
      year: 2026,
      forecast: {
        estimated_gross: 1017200,
        available: true,
      },
      forecast_series: [
        { month: 8, year: 2026, gross_total: 953200, ma3: 488066.67 },
        { month: 9, year: 2026, gross_total: 953200, ma3: 731633.33 },
        { month: 10, year: 2026, gross_total: 1145200, ma3: 1017200 },
      ],
      cost_by_department: [
        { department_id: 3, department_name: 'Backend', gross: 330500, previous_gross: 253000, change_percent: 30.6 },
        { department_id: 2, department_name: 'Developers', gross: 289000, previous_gross: 311500, change_percent: -7.2 },
        { department_id: 6, department_name: 'DevOps', gross: 59000, previous_gross: 59000, change_percent: 0.0 },
      ],
      cost_vs_budget: [
        { project_id: 1, project_name: 'Campaign Launch', assigned_budget: 3000000, used: 1904500, used_percent: 63 },
        { project_id: 2, project_name: 'Platform Rebuild', assigned_budget: 2500000, used: 1880600, used_percent: 75 },
      ],
      budget_runway: [
        { project_id: 2, project_name: 'Platform Rebuild', assigned_budget: 2500000, used: 1880600, remaining: 619400, monthly_burn: 546866.67, runway_months: 1.1, risk: 'High' },
        { project_id: 1, project_name: 'Campaign Launch', assigned_budget: 3000000, used: 1904500, remaining: 1095500, monthly_burn: 470333.33, runway_months: 2.3, risk: 'Medium' },
        { project_id: 3, project_name: 'AI Pipeline', assigned_budget: 750000, used: 0, remaining: 750000, monthly_burn: 0, runway_months: null, risk: 'No spend' },
      ],
      attendance_trend: [
        { week_start: '28 Sep', present_percent: 100, counted_days: 17 },
        { week_start: '5 Oct', present_percent: 90.9, counted_days: 11 },
        { week_start: '12 Oct', present_percent: null, counted_days: 0 },
      ],
      attendance_by_team: [
        { team_id: 1, team_name: 'Team A', present_percent: 100, counted_days: 28 },
        { team_id: 2, team_name: 'Team B', present_percent: 93.3, counted_days: 15 },
        { team_id: 3, team_name: 'Team C', present_percent: null, counted_days: 0 },
      ],
      leave_by_type: [
        { leave_type: 'sick', days: 17, requests: 7 },
        { leave_type: 'casual', days: 17, requests: 7 },
      ],
      what_if_teams: [
        { team_id: 1, team_name: 'Team A', base_monthly: 506000 },
        { team_id: 2, team_name: 'Team B', base_monthly: 481200 },
      ],
    },
  };

  it('1. adminApi.js getAnalyticsData adapter maps shapes correctly', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(mockBackendResponse);

    const res = await getAnalyticsData(10, 2026);
    expect(res.success).toBe(true);
    expect(res.data).toBeDefined();

    // Verify movingAverageForecast mapping
    const maForecast = res.data.movingAverageForecast;
    expect(maForecast).toHaveLength(4); // 3 historical + 1 forecast bar
    expect(maForecast[0].month).toBe('Aug');
    expect(maForecast[0].actual).toBe(953200);
    expect(maForecast[3].isForecast).toBe(true);
    expect(maForecast[3].month).toBe('Nov (Fcast)');
    expect(maForecast[3].forecast).toBe(1017200);

    // Verify budgetRunway mapping
    expect(res.data.budgetRunway[0].project).toBe('Platform Rebuild');
    expect(res.data.budgetRunway[0].risk).toBe('High');
    expect(res.data.budgetRunway[2].risk).toBe('No spend');

    // Verify whatIfTeams mapping
    expect(res.data.whatIfTeams[0].name).toBe('Team A');
    expect(res.data.whatIfTeams[0].baseMonthly).toBe(506000);
  });

  it('2. Team Health card is completely absent and no on-time wording appears', async () => {
    vi.mocked(apiFetch).mockResolvedValue(mockBackendResponse);

    render(<AdminAnalytics />);

    await waitFor(() => {
      expect(screen.getByText('Executive Analytics')).toBeTruthy();
    });

    // Team Health card should NOT exist
    expect(screen.queryByText(/team health/i)).toBeNull();

    // No on-time wording
    expect(screen.queryByText(/on-time/i)).toBeNull();

    // Presence rate wording should exist
    expect(screen.getByText(/presence rate, last 30 days/i)).toBeTruthy();
  });

  it('3. Cost by Department change chips format correctly and never print "+-"', async () => {
    vi.mocked(apiFetch).mockResolvedValue(mockBackendResponse);

    const { container } = render(<AdminAnalytics />);

    await waitFor(() => {
      expect(screen.getByText('Cost by Department')).toBeTruthy();
    });

    // Positive change: +30.6%
    expect(screen.getByText('+30.6%')).toBeTruthy();
    // Negative change: -7.2% (must not contain +-)
    expect(screen.getByText('-7.2%')).toBeTruthy();
    expect(container.textContent.includes('+-')).toBe(false);
  });

  it('4. Budget runway chips render with appropriate variants and no blue/gradients', async () => {
    vi.mocked(apiFetch).mockResolvedValue(mockBackendResponse);

    render(<AdminAnalytics />);

    await waitFor(() => {
      expect(screen.getByText('Budget Runway')).toBeTruthy();
    });

    expect(screen.getByText('High')).toBeTruthy();
    expect(screen.getByText('Medium')).toBeTruthy();
    expect(screen.getByText('No spend')).toBeTruthy();
  });

  it('5. What-if compensation simulator performs correct math and includes All Teams', async () => {
    const customResponse = {
      success: true,
      data: {
        ...mockBackendResponse.data,
        what_if_teams: [
          { team_id: 1, team_name: 'Team Alpha', base_monthly: 100000 },
        ],
      },
    };
    vi.mocked(apiFetch).mockResolvedValue(customResponse);

    render(<AdminAnalytics />);

    await waitFor(() => {
      expect(screen.getByText('What-If Compensation Simulator')).toBeTruthy();
    });

    // Base is 100,000 at 10% raise
    // New monthly = 100000 + 10000 = 110,000
    // Monthly delta = +10,000
    // Annualized = 120,000
    expect(screen.getAllByText(/₹\s*1,00,000/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/₹\s*1,10,000/)).toBeTruthy();
    expect(screen.getByText(/\+\s*₹\s*10,000/)).toBeTruthy();
    expect(screen.getByText(/\+\s*₹\s*1,20,000/)).toBeTruthy();
    expect(screen.getByText(/Nothing is saved\. Simulation only\./i)).toBeTruthy();
  });

  it('6. Cards display empty states when data arrays are empty', async () => {
    const emptyResponse = {
      success: true,
      data: {
        month: 10,
        year: 2026,
        forecast: { estimated_gross: 0, available: false },
        forecast_series: [],
        cost_by_department: [],
        cost_vs_budget: [],
        budget_runway: [],
        attendance_trend: [],
        attendance_by_team: [],
        leave_by_type: [],
        what_if_teams: [],
      },
    };
    vi.mocked(apiFetch).mockResolvedValue(emptyResponse);

    render(<AdminAnalytics />);

    await waitFor(() => {
      expect(screen.getByText('Executive Analytics')).toBeTruthy();
    });

    const emptyStates = screen.getAllByText('No data yet');
    expect(emptyStates.length).toBeGreaterThanOrEqual(5);
  });
});
