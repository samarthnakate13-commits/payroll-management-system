import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './AuthContext';
import ProtectedRoute from './ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import EmployeeLayout from './components/EmployeeLayout';
import Dashboard from './pages/employee/Dashboard';
import Payslips from './pages/employee/Payslips';
import Leave from './pages/employee/Leave';
import Attendance from './pages/employee/Attendance';
import ChatSupport from './pages/employee/ChatSupport';
import Profile from './pages/employee/Profile';
import LeaderLayout from './components/LeaderLayout';
import LeaderDashboard from './pages/leader/Dashboard';
import LeaderPresentee from './pages/leader/Presentee';
import LeaderLeave from './pages/leader/LeaveApprovals';
import LeaderTeam from './pages/leader/Team';
import HRLayout from './components/HRLayout';
import HRDashboard from './pages/hr/Dashboard';
import HREmployees from './pages/hr/Employees';
import HRSalary from './pages/hr/Salary';
import HRCorrections from './pages/hr/Corrections';
import HRInsight from './pages/hr/Insight';
import HRChat from './pages/hr/Chat';
import RolePlaceholder from './pages/RolePlaceholder';
import AdminLayout from './components/AdminLayout';
import AdminDashboard from './pages/admin/Dashboard';
import AdminPayroll from './pages/admin/Payroll';
import AdminAnomalies from './pages/admin/Anomalies';
import AdminOrganization from './pages/admin/Organization';
import AdminPeople from './pages/admin/People';
import AdminAnalytics from './pages/admin/Analytics';
import AdminAuditLog from './pages/admin/AuditLog';
import AdminTeamDetail from './pages/admin/TeamDetail';
import AdminProfile from './pages/admin/Profile';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Protected Employee Routes */}
          <Route
            path="/employee"
            element={
              <ProtectedRoute allow={['employee']}>
                <EmployeeLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="payslips" element={<Payslips />} />
            <Route path="leave" element={<Leave />} />
            <Route path="attendance" element={<Attendance />} />
            <Route path="chat" element={<ChatSupport />} />
            <Route path="profile" element={<Profile />} />
          </Route>

          {/* Protected Leader Routes */}
          <Route
            path="/leader"
            element={
              <ProtectedRoute allow={['leader']}>
                <LeaderLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<LeaderDashboard />} />
            <Route path="presentee" element={<LeaderPresentee />} />
            <Route path="leave" element={<LeaderLeave />} />
            <Route path="team" element={<LeaderTeam />} />
            <Route path="my-attendance" element={<Attendance showTodayCard={true} />} />
            <Route path="my-pay" element={<Payslips />} />
            <Route path="my-leave" element={<Leave />} />
            <Route path="profile" element={<Profile />} />
          </Route>
          {/* Protected HR Routes */}
          <Route
            path="/hr"
            element={
              <ProtectedRoute allow={['hr']}>
                <HRLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<HRDashboard />} />
            <Route path="employees" element={<HREmployees />} />
            <Route path="salary" element={<HRSalary />} />
            <Route path="corrections" element={<HRCorrections />} />
            <Route path="insight" element={<HRInsight />} />
            <Route path="chat" element={<HRChat />} />
            <Route path="my-attendance" element={<Attendance showTodayCard={true} />} />
            <Route path="my-pay" element={<Payslips />} />
            <Route path="my-leave" element={<Leave />} />
            <Route path="profile" element={<Profile />} />
          </Route>
          {/* Protected Admin Routes */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allow={['admin_manager']}>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="payroll" element={<AdminPayroll />} />
            <Route path="anomalies" element={<AdminAnomalies />} />
            <Route path="organization" element={<AdminOrganization />} />
            <Route path="people" element={<AdminPeople />} />
            <Route path="analytics" element={<AdminAnalytics />} />
            <Route path="audit" element={<AdminAuditLog />} />
            <Route path="team/:teamId" element={<AdminTeamDetail />} />
            <Route path="profile" element={<AdminProfile />} />
          </Route>

          {/* Unknown paths redirect to /login */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
