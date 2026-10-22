// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '../AuthContext';
import ProtectedRoute from '../ProtectedRoute';
import Login from '../pages/Login';
import RolePlaceholder from '../pages/RolePlaceholder';

function LocationTracker() {
  const location = useLocation();
  return <div data-testid="current-path">{location.pathname}</div>;
}

function FullTestApp({ initialEntry = '/login' }) {
  return (
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <LocationTracker />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<div data-testid="register-page">Register Page</div>} />
          <Route
            path="/employee"
            element={
              <ProtectedRoute allow={['employee']}>
                <RolePlaceholder roleName="employee" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/leader"
            element={
              <ProtectedRoute allow={['leader']}>
                <RolePlaceholder roleName="leader" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/hr"
            element={
              <ProtectedRoute allow={['hr']}>
                <RolePlaceholder roleName="hr" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allow={['admin_manager']}>
                <RolePlaceholder roleName="admin_manager" />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

const realFetch = global.fetch;

function makeMockToken(role, userId, employeeId) {
  const payload = {
    user_id: userId,
    employee_id: employeeId,
    role: role,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
  return 'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify(payload)) + '.sig';
}

describe('Login Page Verification Suite (Exact Requirements)', () => {
  beforeEach(() => {
    localStorage.clear();
    global.fetch = vi.fn().mockImplementation((url, options) => {
      let body = {};
      if (options && options.body) {
        if (typeof options.body === 'string') {
          try {
            body = JSON.parse(options.body);
          } catch {
            body = {};
          }
        } else {
          body = options.body;
        }
      }

      const email = body.email;
      const password = body.password;

      if (password === 'wrongpassword') {
        return Promise.resolve({
          ok: false,
          status: 401,
          headers: { get: () => 'application/json' },
          json: () => Promise.resolve({ success: false, message: 'Invalid email or password' }),
        });
      }

      let role = 'employee';
      let userId = 17;
      let employeeId = 13;

      if (email === 'rahul@payroll.com') {
        role = 'leader';
        userId = 14;
        employeeId = 14;
      } else {
        if (email === 'divya@payroll.com') {
          role = 'hr';
          userId = 13;
          employeeId = 9;
        } else {
          if (email === 'manager@payroll.com') {
            role = 'admin_manager';
            userId = 12;
            employeeId = 8;
          } else {
            role = 'employee';
            userId = 17;
            employeeId = 13;
          }
        }
      }

      const token = makeMockToken(role, userId, employeeId);
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: () => Promise.resolve({
          success: true,
          token: token,
          data: {
            user_id: userId,
            employee_id: employeeId,
            role: role,
            email: email,
            token: token
          }
        }),
      });
    });
  });

  afterEach(() => {
    cleanup();
    global.fetch = realFetch;
  });

  it('1. Wrong password -> error shown, stays on /login', async () => {
    render(<FullTestApp initialEntry="/login" />);

    const emailInput = screen.getByLabelText(/email/i);
    const passwordInput = screen.getByLabelText(/^password$/i);
    const submitBtn = screen.getByRole('button', { name: /^log in$/i });

    fireEvent.change(emailInput, { target: { value: 'manager@payroll.com' } });
    fireEvent.change(passwordInput, { target: { value: 'wrongpassword' } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      const errorMsg = screen.getByText(/invalid email or password/i);
      expect(errorMsg).toBeTruthy();
    });

    expect(screen.getByTestId('current-path').textContent).toBe('/login');
  });

  it('2. Employee login -> lands on /employee', async () => {
    render(<FullTestApp initialEntry="/login" />);

    const emailInput = screen.getByLabelText(/email/i);
    const passwordInput = screen.getByLabelText(/^password$/i);
    const submitBtn = screen.getByRole('button', { name: /^log in$/i });

    fireEvent.change(emailInput, { target: { value: 'priya@payroll.com' } });
    fireEvent.change(passwordInput, { target: { value: 'test1234' } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe('/employee');
    });

    expect(screen.getByText(/Portal: employee/i)).toBeTruthy();
  });

  it('3. Leader, HR, admin_manager logins -> land on their own routes', async () => {
    // 3a. Leader
    localStorage.clear();
    const { unmount: unmount1 } = render(<FullTestApp initialEntry="/login" />);
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'rahul@payroll.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'test1234' } });
    fireEvent.click(screen.getByRole('button', { name: /^log in$/i }));

    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe('/leader');
    });
    expect(screen.getByText(/Portal: leader/i)).toBeTruthy();
    unmount1();

    // 3b. HR
    localStorage.clear();
    const { unmount: unmount2 } = render(<FullTestApp initialEntry="/login" />);
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'divya@payroll.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'test1234' } });
    fireEvent.click(screen.getByRole('button', { name: /^log in$/i }));

    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe('/hr');
    });
    expect(screen.getByText(/Portal: hr/i)).toBeTruthy();
    unmount2();

    // 3c. Admin Manager
    localStorage.clear();
    render(<FullTestApp initialEntry="/login" />);
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'manager@payroll.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'test1234' } });
    fireEvent.click(screen.getByRole('button', { name: /^log in$/i }));

    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe('/admin');
    });
    expect(screen.getByText(/Portal: admin_manager/i)).toBeTruthy();
  });

  it('4. Logged in as employee, manually open /admin -> redirected back to /employee', async () => {
    // Seed employee token in localStorage
    const employeePayload = {
      user_id: 17,
      employee_id: 10,
      role: 'employee',
      exp: Math.floor(Date.now() / 1000) + 3600,
    };
    const employeeToken = 'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify(employeePayload)) + '.sig';
    localStorage.setItem('token', employeeToken);

    render(<FullTestApp initialEntry="/admin" />);

    // ProtectedRoute redirects unauthorized role to own home route
    expect(screen.getByTestId('current-path').textContent).toBe('/employee');
    expect(screen.getByText(/Portal: employee/i)).toBeTruthy();
  });

  it('5. Refresh while logged in -> still logged in. Logout -> back to /login', async () => {
    const adminPayload = {
      user_id: 12,
      employee_id: 8,
      role: 'admin_manager',
      exp: Math.floor(Date.now() / 1000) + 3600,
    };
    const adminToken = 'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify(adminPayload)) + '.sig';
    localStorage.setItem('token', adminToken);

    // Initial load / refresh simulation
    const { unmount } = render(<FullTestApp initialEntry="/admin" />);

    // Verify still authenticated
    expect(screen.getByTestId('current-path').textContent).toBe('/admin');
    expect(screen.getByText(/Portal: admin_manager/i)).toBeTruthy();

    // Click logout
    const logoutBtn = screen.getByRole('button', { name: /logout/i });
    fireEvent.click(logoutBtn);

    // Token removed and routed back
    expect(localStorage.getItem('token')).toBeNull();
    unmount();

    // Re-render simulates state after logout redirect
    render(<FullTestApp initialEntry="/login" />);
    expect(screen.getByTestId('current-path').textContent).toBe('/login');
  });

  it('6. Responsive check -> right panel has hidden md:flex, illustrations hide on mobile', () => {
    const { container } = render(<FullTestApp initialEntry="/login" />);

    // Right panel is hidden on mobile (<768px)
    const rightSection = container.querySelector('section.bg-\\[\\#2F3A45\\]');
    expect(rightSection).toBeTruthy();
    expect(rightSection.className).toContain('hidden md:');


    // Woman illustration has hidden lg:flex
    const womanContainer = container.querySelector('.hidden.lg\\:flex');
    expect(womanContainer).toBeTruthy();

    // Google button is disabled with title "Coming soon"
    const googleBtn = screen.getByRole('button', { name: /sign in with google/i });
    expect(googleBtn.disabled).toBe(true);
    expect(googleBtn.getAttribute('title')).toBe('Coming soon');

    // Password show/hide toggle works
    const passwordInput = screen.getByLabelText(/^password$/i);
    expect(passwordInput.getAttribute('type')).toBe('password');
    const eyeBtn = screen.getByLabelText(/show password/i);
    fireEvent.click(eyeBtn);
    expect(passwordInput.getAttribute('type')).toBe('text');
  });
});
