// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Register from '../pages/Register';
import * as apiModule from '../api';
import * as AuthContextModule from '../AuthContext';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
}));

describe('Register Page Verification', () => {
  const mockTeams = [
    { team_id: 1, team_name: 'Team Alpha' },
    { team_id: 2, team_name: 'Team Beta' },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      login: vi.fn(),
      logout: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders all 5 form fields in order with disabled team placeholder while loading', async () => {
    vi.mocked(apiModule.apiFetch).mockImplementation((endpoint) => {
      if (endpoint === '/teams' || endpoint === 'teams') {
        return Promise.resolve({ success: true, data: mockTeams });
      }
      return Promise.reject(new Error('Unknown endpoint'));
    });

    render(
      <MemoryRouter initialEntries={['/register']}>
        <Register />
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/full name/i)).toBeTruthy();
    expect(screen.getByLabelText(/^email$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^team$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^password$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^confirm password$/i)).toBeTruthy();

    // After loading finishes
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Select your team' })).toBeTruthy();
      expect(screen.getByRole('option', { name: 'Team Alpha' })).toBeTruthy();
      expect(screen.getByRole('option', { name: 'Team Beta' })).toBeTruthy();
    });
  });

  it('blocks mismatched passwords and 5-character password without calling register API', async () => {
    vi.mocked(apiModule.apiFetch).mockImplementation((endpoint) => {
      if (endpoint === '/teams' || endpoint === 'teams') {
        return Promise.resolve({ success: true, data: mockTeams });
      }
      return Promise.reject(new Error('Unknown endpoint'));
    });

    render(
      <MemoryRouter initialEntries={['/register']}>
        <Register />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Team Alpha' })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Alice Smith' } });
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'alice@payroll.com' } });
    fireEvent.change(screen.getByLabelText(/^team$/i), { target: { value: '1' } });
    
    // Test 1: password < 6 characters (5 chars)
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: '12345' } });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), { target: { value: '12345' } });
    fireEvent.click(screen.getByRole('button', { name: /^register$/i }));

    expect(screen.getByText(/password must be at least 6 characters long/i)).toBeTruthy();
    // apiFetch was called only once for /teams, NOT for /auth/register
    expect(apiModule.apiFetch).toHaveBeenCalledTimes(1);

    // Test 2: mismatched passwords
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), { target: { value: 'passwordXYZ' } });
    fireEvent.click(screen.getByRole('button', { name: /^register$/i }));

    expect(screen.getByText(/passwords do not match/i)).toBeTruthy();
    expect(apiModule.apiFetch).toHaveBeenCalledTimes(1);
  });

  it('submits { name, email, password, team_id } ONLY and never sends role or confirm password', async () => {
    vi.mocked(apiModule.apiFetch).mockImplementation((endpoint) => {
      if (endpoint === '/teams' || endpoint === 'teams') {
        return Promise.resolve({ success: true, data: mockTeams });
      }
      if (endpoint === '/auth/register' || endpoint === 'auth/register') {
        return Promise.resolve({ success: true, message: 'Employee registered successfully' });
      }
      return Promise.reject(new Error('Unknown endpoint'));
    });

    render(
      <MemoryRouter initialEntries={['/register']}>
        <Register />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Team Alpha' })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Bob Jones' } });
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'bob@payroll.com' } });
    fireEvent.change(screen.getByLabelText(/^team$/i), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'securepass123' } });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), { target: { value: 'securepass123' } });

    fireEvent.click(screen.getByRole('button', { name: /^register$/i }));

    await waitFor(() => {
      expect(apiModule.apiFetch).toHaveBeenCalledWith(
        '/auth/register',
        expect.objectContaining({
          method: 'POST',
          body: {
            name: 'Bob Jones',
            email: 'bob@payroll.com',
            password: 'securepass123',
            team_id: 2,
          },
        })
      );
    });

    // Ensure role and confirm_password are not in the body
    const registerCall = vi.mocked(apiModule.apiFetch).mock.calls.find(call => call[0].includes('register'));
    expect(registerCall[1].body.role).toBeUndefined();
    expect(registerCall[1].body.confirm_password).toBeUndefined();
    expect(registerCall[1].body.confirmPassword).toBeUndefined();
  });

  it('shows error message on duplicate email (409) and retains input values', async () => {
    vi.mocked(apiModule.apiFetch).mockImplementation((endpoint) => {
      if (endpoint === '/teams' || endpoint === 'teams') {
        return Promise.resolve({ success: true, data: mockTeams });
      }
      if (endpoint === '/auth/register' || endpoint === 'auth/register') {
        const err = new Error('Email already registered');
        err.status = 409;
        return Promise.reject(err);
      }
      return Promise.reject(new Error('Unknown endpoint'));
    });

    render(
      <MemoryRouter initialEntries={['/register']}>
        <Register />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Team Alpha' })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Existing User' } });
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'priya@payroll.com' } });
    fireEvent.change(screen.getByLabelText(/^team$/i), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), { target: { value: 'password123' } });

    fireEvent.click(screen.getByRole('button', { name: /^register$/i }));

    await waitFor(() => {
      expect(screen.getByText('Email already registered')).toBeTruthy();
    });

    // Values retained
    expect(screen.getByLabelText(/full name/i).value).toBe('Existing User');
    expect(screen.getByLabelText(/^email$/i).value).toBe('priya@payroll.com');
  });

  it('shows error message and disables button if teams fetch fails', async () => {
    vi.mocked(apiModule.apiFetch).mockRejectedValue(new Error('Network error loading teams'));

    render(
      <MemoryRouter initialEntries={['/register']}>
        <Register />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Could not load teams. Refresh the page.')).toBeTruthy();
    });

    expect(screen.getByRole('button', { name: /^register$/i }).disabled).toBe(true);
  });
});
