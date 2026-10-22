import React from 'react';
import AppLayout, {
  IconDashboard,
  IconPayslips,
  IconLeave,
  IconAttendance,
  IconChat,
} from './AppLayout';

export default function EmployeeLayout() {
  const navItems = [
    { to: '/employee', label: 'Dashboard', icon: IconDashboard, end: true },
    { to: '/employee/payslips', label: 'Payslips', icon: IconPayslips },
    { to: '/employee/leave', label: 'Leave', icon: IconLeave },
    { to: '/employee/attendance', label: 'Attendance', icon: IconAttendance },
    { to: '/employee/chat', label: 'Chat Support', icon: IconChat },
  ];

  return (
    <AppLayout
      theme="employee"
      roleCaption="Employee"
      navItems={navItems}
      profileTo="/employee/profile"
    />
  );
}
