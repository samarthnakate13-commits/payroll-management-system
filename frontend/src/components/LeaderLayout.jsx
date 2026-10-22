import React from 'react';
import AppLayout, {
  IconDashboard,
  IconAttendance,
  IconLeave,
  IconTeam,
  IconPayslips,
} from './AppLayout';

export default function LeaderLayout() {
  const navItems = [
    { to: '/leader', label: 'Dashboard', icon: IconDashboard, end: true },
    { to: '/leader/presentee', label: 'Presentee', icon: IconAttendance },
    { to: '/leader/leave', label: 'Leave Approvals', icon: IconLeave },
    { to: '/leader/team', label: 'Team', icon: IconTeam },
    { to: '/leader/my-attendance', label: 'My Attendance', icon: IconAttendance },
    { to: '/leader/my-pay', label: 'My Pay', icon: IconPayslips },
  ];

  return (
    <AppLayout
      theme="leader"
      roleCaption="Team Leader"
      navItems={navItems}
      profileTo="/leader/profile"
    />
  );
}
