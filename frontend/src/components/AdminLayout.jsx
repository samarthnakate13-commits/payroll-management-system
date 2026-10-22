import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import AppLayout, {
  IconDashboard,
  IconPayroll,
  IconAnomalies,
  IconOrganization,
  IconPeople,
  IconAnalytics,
  IconAuditLog,
} from './AppLayout';
import { getAnomalies } from '../pages/admin/adminApi';

export default function AdminLayout() {
  const location = useLocation();
  const [pendingAnomaliesCount, setPendingAnomaliesCount] = useState(0);

  const fetchPendingAnomalies = useCallback(async () => {
    try {
      const res = await getAnomalies();
      if (res && res.data && Array.isArray(res.data)) {
        let count = 0;
        let i = 0;
        while (i < res.data.length) {
          if (res.data[i].status === 'pending') {
            count += 1;
          }
          i += 1;
        }
        setPendingAnomaliesCount(count);
      }
    } catch (err) {
      console.error('Failed to fetch anomalies count:', err);
    }
  }, []);

  // Fetch on mount and after each navigation
  useEffect(() => {
    fetchPendingAnomalies();
  }, [location.pathname, fetchPendingAnomalies]);

  // Periodic refresh
  useEffect(() => {
    const timer = setInterval(() => {
      fetchPendingAnomalies();
    }, 30000);
    return () => clearInterval(timer);
  }, [fetchPendingAnomalies]);

  let anomalyBadge = null;
  if (pendingAnomaliesCount > 0) {
    anomalyBadge = pendingAnomaliesCount;
  }

  const navItems = [
    { to: '/admin', label: 'Dashboard', icon: IconDashboard, end: true },
    { to: '/admin/payroll', label: 'Payroll', icon: IconPayroll },
    {
      to: '/admin/anomalies',
      label: 'Anomalies',
      icon: IconAnomalies,
      badge: anomalyBadge,
    },
    { to: '/admin/organization', label: 'Organization', icon: IconOrganization },
    { to: '/admin/people', label: 'People', icon: IconPeople },
    { to: '/admin/analytics', label: 'Analytics', icon: IconAnalytics },
    { to: '/admin/audit', label: 'Audit Log', icon: IconAuditLog },
  ];

  return (
    <AppLayout
      theme="leader"
      roleCaption="Admin"
      navItems={navItems}
      profileTo="/admin/profile"
    />
  );
}
