import React, { createContext, useContext, useState } from 'react';
import { apiFetch } from './api';

const AuthContext = createContext(null);

/**
 * Decodes JWT payload without external dependencies.
 */
function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const parsed = JSON.parse(jsonPayload);
    if (!parsed || !parsed.role) return null;
    return parsed;
  } catch (err) {
    console.error('Error decoding JWT payload:', err);
    return null;
  }
}

/**
 * Derives user object solely from decoded JWT payload.
 * Role is strictly obtained from the token.
 */
function getUserFromToken(token) {
  if (!token) return null;
  const payload = decodeJwtPayload(token);
  if (!payload) return null;

  // Check expiration if exp field is present (seconds)
  if (payload.exp && payload.exp * 1000 < Date.now()) {
    return null;
  }

  return {
    user_id: payload.user_id,
    employee_id: payload.employee_id,
    role: payload.role,
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const savedToken = localStorage.getItem('token');
    const initialUser = getUserFromToken(savedToken);
    if (!initialUser && savedToken) {
      localStorage.removeItem('token');
    }
    return initialUser;
  });

  const login = async (email, password) => {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: { email, password },
    });

    if (!data?.token) {
      throw new Error('No token returned from server');
    }

    const decodedUser = getUserFromToken(data.token);
    if (!decodedUser) {
      throw new Error('Invalid token payload received');
    }

    localStorage.setItem('token', data.token);
    setUser(decodedUser);
    return decodedUser;
  };

  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
