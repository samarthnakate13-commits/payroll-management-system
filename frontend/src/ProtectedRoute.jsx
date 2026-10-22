import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

export const ROLE_ROUTE_MAP = {
  employee: '/employee',
  leader: '/leader',
  hr: '/hr',
  admin_manager: '/admin',
};

export function getRoleHomeRoute(role) {
  return ROLE_ROUTE_MAP[role] || '/login';
}

export default function ProtectedRoute({ allow = [], children }) {
  const { user } = useAuth();

  // Not logged in -> /login
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Wrong role -> that user's own home route
  if (Array.isArray(allow) && allow.length > 0 && !allow.includes(user.role)) {
    const userHomeRoute = getRoleHomeRoute(user.role);
    return <Navigate to={userHomeRoute} replace />;
  }

  return children;
}
