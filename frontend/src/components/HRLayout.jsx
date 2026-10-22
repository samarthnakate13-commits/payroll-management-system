import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import AppLayout, {
  IconDashboard,
  IconTeam,
  IconPayroll,
  IconAttendance,
  IconInsight,
  IconChat,
  IconPayslips,
} from './AppLayout';
import { apiFetch } from '../api';

export default function HRLayout() {
  const location = useLocation();
  const [badgeCounts, setBadgeCounts] = useState({
    pendingCorrections: 0,
    openEscalatedChats: 0,
  });

  const fetchBadges = useCallback(async () => {
    try {
      const res = await apiFetch('/hr/summary');
      if (res?.data) {
        setBadgeCounts({
          pendingCorrections: Number(res.data.pending_corrections) || 0,
          openEscalatedChats: Number(res.data.open_escalated_chats) || 0,
        });
      }
    } catch (err) {
      console.error('Failed to fetch HR badge counts:', err);
    }
  }, []);

  // Fetch on mount and after each navigation
  useEffect(() => {
    fetchBadges();
  }, [location.pathname, fetchBadges]);

  // Support manual event refresh from child components when actions occur
  useEffect(() => {
    const handleRefresh = () => fetchBadges();
    window.addEventListener('hr-badge-refresh', handleRefresh);
    return () => window.removeEventListener('hr-badge-refresh', handleRefresh);
  }, [fetchBadges]);

  // Fetch every 60 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      fetchBadges();
    }, 60000);
    return () => clearInterval(timer);
  }, [fetchBadges]);

  const navItems = [
    { to: '/hr', label: 'Dashboard', icon: IconDashboard, end: true },
    { to: '/hr/employees', label: 'Employees', icon: IconTeam },
    { to: '/hr/salary', label: 'Salary Structures', icon: IconPayroll },
    {
      to: '/hr/corrections',
      label: 'Attendance Corrections',
      icon: IconAttendance,
      badge: badgeCounts.pendingCorrections > 0 ? badgeCounts.pendingCorrections : null,
    },
    { to: '/hr/insight', label: 'AI Attendance Insight', icon: IconInsight },
    {
      to: '/hr/chat',
      label: 'Chat Queries',
      icon: IconChat,
      badge: badgeCounts.openEscalatedChats > 0 ? badgeCounts.openEscalatedChats : null,
    },
    { to: '/hr/my-attendance', label: 'My Attendance', icon: IconAttendance },
    { to: '/hr/my-pay', label: 'My Pay', icon: IconPayslips },
  ];

  return (
    <AppLayout
      theme="leader"
      roleCaption="HR Manager"
      navItems={navItems}
      profileTo="/hr/profile"
    />
  );
}
