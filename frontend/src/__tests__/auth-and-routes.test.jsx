// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import React from 'react';
import { render, screen, waitFor, cleanup } from '@testing-library/react';

import { MemoryRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '../AuthContext';
import ProtectedRoute, { ROLE_ROUTE_MAP, getRoleHomeRoute } from '../ProtectedRoute';
import { apiFetch } from '../api';
import RolePlaceholder from '../pages/RolePlaceholder';

const realFetch = global.fetch;

describe('1. Role to Route Map', () => {

  it('correctly maps roles to their respective home routes', () => {
    expect(getRoleHomeRoute('employee')).toBe('/employee');
    expect(getRoleHomeRoute('leader')).toBe('/leader');
    expect(getRoleHomeRoute('hr')).toBe('/hr');
    expect(getRoleHomeRoute('admin_manager')).toBe('/admin');
    expect(getRoleHomeRoute('unknown_role')).toBe('/login');
  });
});

describe('2. Central fetch wrapper (src/api.js)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('attaches Authorization: Bearer <token> when token is present in localStorage', async () => {
    localStorage.setItem('token', 'my-test-jwt-token');

    let interceptedHeaders = null;
    global.fetch = vi.fn().mockImplementation((url, options) => {
      interceptedHeaders = options.headers;
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: () => Promise.resolve({ success: true, data: 'payroll-data' }),
      });
    });

    const res = await apiFetch('/test-endpoint');
    expect(interceptedHeaders['Authorization']).toBe('Bearer my-test-jwt-token');
    expect(res.data).toBe('payroll-data');
  });

  it('throws an Error with backend message on non-OK response', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      headers: { get: () => 'application/json' },
      json: () => Promise.resolve({ success: false, message: 'Invalid employee request' }),
    });

    await expect(apiFetch('/employees/bad')).rejects.toThrow('Invalid employee request');
  });

  it('clears localStorage and redirects to /login on 401 for protected endpoints', async () => {
    localStorage.setItem('token', 'expired-token');

    delete window.location;
    window.location = { href: '' };

    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: { get: () => 'application/json' },
      json: () => Promise.resolve({ success: false, message: 'Access denied: No token provided' }),
    });

    await expect(apiFetch('/employees')).rejects.toThrow('Access denied: No token provided');
    expect(localStorage.getItem('token')).toBeNull();
    expect(window.location.href).toBe('/login');
  });

  it('does NOT redirect to /login when 401 originates from /auth/login', async () => {
    delete window.location;
    window.location = { href: '' };

    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: { get: () => 'application/json' },
      json: () => Promise.resolve({ success: false, message: 'Invalid email or password' }),
    });

    await expect(apiFetch('/auth/login', { method: 'POST', body: {} })).rejects.toThrow('Invalid email or password');
    expect(window.location.href).toBe('');
  });
});

describe('3. ProtectedRoute & Route Access Logic', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });


  function TestAppRouter({ initialEntry }) {
    return (
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<div data-testid="login-view">Login View</div>} />
            <Route
              path="/employee"
              element={
                <ProtectedRoute allow={['employee']}>
                  <div data-testid="employee-view">Employee View</div>
                </ProtectedRoute>
              }
            />
            <Route
              path="/leader"
              element={
                <ProtectedRoute allow={['leader']}>
                  <div data-testid="leader-view">Leader View</div>
                </ProtectedRoute>
              }
            />
            <Route
              path="/hr"
              element={
                <ProtectedRoute allow={['hr']}>
                  <div data-testid="hr-view">HR View</div>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute allow={['admin_manager']}>
                  <div data-testid="admin-view">Admin View</div>
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
  }

  it('Visiting /employee while logged out redirects to /login', () => {
    localStorage.clear();
    const { getByTestId, queryByTestId } = render(<TestAppRouter initialEntry="/employee" />);

    expect(getByTestId('login-view')).toBeTruthy();
    expect(queryByTestId('employee-view')).toBeNull();
  });

  it('Visiting /employee when logged in as admin_manager redirects to own home route /admin', () => {
    const adminPayload = {
      user_id: 12,
      employee_id: 8,
      role: 'admin_manager',
      exp: Math.floor(Date.now() / 1000) + 3600,
    };
    const token = 'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify(adminPayload)) + '.sig';
    localStorage.setItem('token', token);

    const { getByTestId, queryByTestId } = render(<TestAppRouter initialEntry="/employee" />);

    expect(getByTestId('admin-view')).toBeTruthy();
    expect(queryByTestId('employee-view')).toBeNull();
  });

  it('Visiting /employee when logged in as employee successfully renders employee view', () => {
    const empPayload = {
      user_id: 5,
      employee_id: 2,
      role: 'employee',
      exp: Math.floor(Date.now() / 1000) + 3600,
    };
    const token = 'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify(empPayload)) + '.sig';
    localStorage.setItem('token', token);

    const { getByTestId } = render(<TestAppRouter initialEntry="/employee" />);

    expect(getByTestId('employee-view')).toBeTruthy();
  });

  it('Visiting an unknown path redirects to /login', () => {
    localStorage.clear();
    const { getByTestId } = render(<TestAppRouter initialEntry="/random-invalid-route" />);

    expect(getByTestId('login-view')).toBeTruthy();
  });
});

describe('4. Live Backend Authentication Integration', () => {
  beforeEach(() => {
    localStorage.clear();
    global.fetch = realFetch;
  });


  afterEach(() => {
    cleanup();
  });

  it('authenticates against live backend, receives token, decodes role, and accesses protected endpoint', async () => {
    let capturedUser = null;
    let loginFn = null;
    let logoutFn = null;

    function AuthConsumer() {
      const auth = useAuth();
      capturedUser = auth.user;
      loginFn = auth.login;
      logoutFn = auth.logout;
      return <div data-testid="auth-state">{auth.user ? auth.user.role : 'anonymous'}</div>;
    }

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    expect(capturedUser).toBeNull();

    // Authenticate with seeded user against live backend
    const loggedInUser = await loginFn('manager@payroll.com', 'test1234');
    expect(loggedInUser.role).toBe('admin_manager');
    expect(loggedInUser.user_id).toBe(12);
    expect(loggedInUser.employee_id).toBe(8);

    // Verify token stored in localStorage
    const storedToken = localStorage.getItem('token');
    expect(storedToken).toBeTruthy();

    // Make live request with token to protected endpoint
    const employees = await apiFetch('/employees');
    expect(employees.success).toBe(true);
    expect(Array.isArray(employees.data)).toBe(true);

    // Test logout
    logoutFn();
    expect(localStorage.getItem('token')).toBeNull();
  });
});

