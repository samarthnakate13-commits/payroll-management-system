import React, { useState, useEffect, useMemo } from 'react';
import { apiFetch } from '../../api';
import { useAuth } from '../../AuthContext';
import { formatINR, formatDate, formatDateRange, formatTime, formatMonthYear } from '../../utils/formatters';
import StatusChip from '../../components/StatusChip';
import CustomSelect from '../../components/CustomSelect';

export default function HREmployees() {
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [employees, setEmployees] = useState([]);
  const [teams, setTeams] = useState([]);
  const [anomaliesHeld, setAnomaliesHeld] = useState([]);

  // Search & Filters
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Selected Employee Drawer
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [editFormData, setEditFormData] = useState({});
  const [newBankInput, setNewBankInput] = useState('');
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(null);

  // Leave & Audit log for selected employee
  const [leaveHistory, setLeaveHistory] = useState([]);
  const [leaveLoading, setLeaveLoading] = useState(false);
  const [auditLog, setAuditLog] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const [departments, setDepartments] = useState([]);

  // Add User Drawer
  const [showAddUserDrawer, setShowAddUserDrawer] = useState(false);
  const [addUserData, setAddUserData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'employee',
    team_id: '',
    department_id: '',
  });
  const [addUserLoading, setAddUserLoading] = useState(false);
  const [addUserError, setAddUserError] = useState(null);
  const [addUserSuccess, setAddUserSuccess] = useState(null);

  // Set Salary Drawer
  const [salaryDrawerEmployee, setSalaryDrawerEmployee] = useState(null);
  const [salaryData, setSalaryData] = useState({
    basic_pay: '',
    hra: '',
    da: '',
    other_allowances: '',
    effective_from: '',
  });
  const [salaryLoading, setSalaryLoading] = useState(false);
  const [salaryError, setSalaryError] = useState(null);
  const [salarySuccess, setSalarySuccess] = useState(null);

  // Reset Password Drawer
  const [resetPwdEmployee, setResetPwdEmployee] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState(null);
  const [resetSuccess, setResetSuccess] = useState(null);

  const fetchEmployeesData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [empRes, teamsRes, anomaliesRes, deptsRes] = await Promise.all([
        apiFetch('/employees'),
        apiFetch('/teams').catch(() => ({ data: [] })),
        apiFetch('/anomalies').catch(() => ({ data: [] })),
        apiFetch('/departments').catch(() => ({ data: [] })),
      ]);

      const empList = Array.isArray(empRes?.data) ? empRes.data : [];
      setEmployees(empList);

      const tList = Array.isArray(teamsRes?.data) ? teamsRes.data : [];
      setTeams(tList);
      if (tList.length > 0 && !addUserData.team_id) {
        setAddUserData((prev) => ({ ...prev, team_id: String(tList[0].team_id) }));
      }

      let dList = [];
      if (deptsRes && Array.isArray(deptsRes.data)) {
        dList = deptsRes.data;
      }
      setDepartments(dList);

      const rawAnomalies = Array.isArray(anomaliesRes?.data) ? anomaliesRes.data : [];
      setAnomaliesHeld(rawAnomalies.filter((a) => a.payment_status === 'held'));
    } catch (err) {
      console.error('Failed to load employees:', err);
      setError(err.message || 'Could not load employees directory');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployeesData();
  }, []);

  // When an employee is selected for the detail drawer, populate initial edit state and fetch leave/audit
  const handleOpenEmployee = async (emp) => {
    setSelectedEmployee(emp);
    setSaveError(null);
    setSaveSuccess(null);
    setNewBankInput('');

    // Format initial edit form data
    const dobStr = emp.date_of_birth ? String(emp.date_of_birth).slice(0, 10) : '';
    setEditFormData({
      full_name: emp.full_name || '',
      designation: emp.designation || '',
      date_of_birth: dobStr,
      contact_number: emp.contact_number || '',
      address: emp.address || '',
      bank_ifsc: emp.bank_ifsc || '',
      employment_status: emp.employment_status || 'active',
      team_id: emp.team_id ? String(emp.team_id) : '',
    });

    // Fetch leave history
    setLeaveLoading(true);
    try {
      const leaveRes = await apiFetch(`/leave?employee_id=${emp.employee_id}`);
      const leaves = Array.isArray(leaveRes?.data) ? leaveRes.data : [];
      setLeaveHistory(leaves.slice(0, 5));
    } catch (err) {
      console.error('Error fetching employee leaves:', err);
      setLeaveHistory([]);
    } finally {
      setLeaveLoading(false);
    }

    // Fetch audit log
    setAuditLoading(true);
    try {
      const auditRes = await apiFetch(`/employees/${emp.employee_id}/audit`);
      const audits = Array.isArray(auditRes?.data) ? auditRes.data : [];
      setAuditLog(audits);
    } catch (err) {
      console.error('Error fetching employee audit log:', err);
      setAuditLog([]);
    } finally {
      setAuditLoading(false);
    }
  };

  // Close selected employee drawer
  const handleCloseEmployee = () => {
    setSelectedEmployee(null);
    setSaveError(null);
    setSaveSuccess(null);
    setLeaveHistory([]);
    setAuditLog([]);
  };

  // Save changes to employee details (sends ONLY changed fields)
  const handleSaveEmployeeDetails = async (e) => {
    e.preventDefault();
    if (!selectedEmployee) return;

    setSaveError(null);
    setSaveSuccess(null);

    const changes = {};

    if (editFormData.full_name !== selectedEmployee.full_name) {
      changes.full_name = editFormData.full_name.trim();
    }
    if ((editFormData.designation || '') !== (selectedEmployee.designation || '')) {
      changes.designation = editFormData.designation.trim();
    }

    const currentDobStr = selectedEmployee.date_of_birth
      ? String(selectedEmployee.date_of_birth).slice(0, 10)
      : '';
    if (editFormData.date_of_birth !== currentDobStr) {
      changes.date_of_birth = editFormData.date_of_birth || null;
    }

    if ((editFormData.contact_number || '') !== (selectedEmployee.contact_number || '')) {
      changes.contact_number = editFormData.contact_number.trim();
    }

    if ((editFormData.address || '') !== (selectedEmployee.address || '')) {
      changes.address = editFormData.address.trim();
    }

    if (newBankInput.trim()) {
      changes.bank_account_number = newBankInput.trim();
    }

    if ((editFormData.bank_ifsc || '').toUpperCase() !== (selectedEmployee.bank_ifsc || '').toUpperCase()) {
      changes.bank_ifsc = editFormData.bank_ifsc.trim().toUpperCase();
    }

    if (editFormData.employment_status !== selectedEmployee.employment_status) {
      changes.employment_status = editFormData.employment_status;
    }

    const currentTeamIdStr = selectedEmployee.team_id ? String(selectedEmployee.team_id) : '';
    if (editFormData.team_id !== currentTeamIdStr) {
      changes.team_id = editFormData.team_id ? parseInt(editFormData.team_id, 10) : null;
    }

    if (Object.keys(changes).length === 0) {
      setSaveError('No changes detected to save.');
      return;
    }

    try {
      setSaveLoading(true);
      const res = await apiFetch(`/employees/${selectedEmployee.employee_id}`, {
        method: 'PATCH',
        body: changes,
      });

      setSaveSuccess('Employee details updated successfully!');
      // Update locally
      const updated = res.data;
      setEmployees((prev) =>
        prev.map((emp) => (emp.employee_id === updated.employee_id ? { ...emp, ...updated } : emp))
      );
      setSelectedEmployee((prev) => ({ ...prev, ...updated }));
      setNewBankInput('');

      // Refresh audit log
      const auditRes = await apiFetch(`/employees/${selectedEmployee.employee_id}/audit`);
      setAuditLog(Array.isArray(auditRes?.data) ? auditRes.data : []);
    } catch (err) {
      console.error('Update employee error:', err);
      setSaveError(err.message || 'Failed to update employee details');
    } finally {
      setSaveLoading(false);
    }
  };

  // Add User Submission
  const handleAddUserSubmit = async (e) => {
    e.preventDefault();
    setAddUserError(null);
    setAddUserSuccess(null);

    if (!addUserData.name.trim()) {
      setAddUserError('Name is required');
      return;
    }
    if (!addUserData.email.trim()) {
      setAddUserError('Email is required');
      return;
    }
    if (!addUserData.password || addUserData.password.length < 8) {
      setAddUserError('Password must be at least 8 characters long');
      return;
    }
    if (addUserData.role === 'leader' && !addUserData.team_id) {
      setAddUserError('Team is required for Team Leader role');
      return;
    }

    try {
      setAddUserLoading(true);
      const payload = {
        name: addUserData.name.trim(),
        email: addUserData.email.trim(),
        password: addUserData.password,
        role: addUserData.role,
      };
      if (addUserData.team_id) {
        payload.team_id = parseInt(addUserData.team_id, 10);
      }
      if (addUserData.department_id) {
        payload.department_id = parseInt(addUserData.department_id, 10);
      }

      await apiFetch('/users', {
        method: 'POST',
        body: payload,
      });

      setAddUserSuccess(`User ${addUserData.name} created successfully!`);
      let defaultTeamId = '';
      if (teams.length > 0 && teams[0]) {
        defaultTeamId = String(teams[0].team_id);
      }
      setAddUserData({
        name: '',
        email: '',
        password: '',
        role: 'employee',
        team_id: defaultTeamId,
        department_id: '',
      });

      // Refresh employee list
      fetchEmployeesData();
      window.dispatchEvent(new Event('hr-badge-refresh'));

      setTimeout(() => {
        setShowAddUserDrawer(false);
        setAddUserSuccess(null);
      }, 1500);
    } catch (err) {
      setAddUserError(err.message || 'Failed to create user');
    } finally {
      setAddUserLoading(false);
    }
  };

  // Set Salary Submission
  const handleSetSalarySubmit = async (e) => {
    e.preventDefault();
    if (!salaryDrawerEmployee) return;

    setSalaryError(null);
    setSalarySuccess(null);

    if (!salaryData.basic_pay || Number(salaryData.basic_pay) <= 0) {
      setSalaryError('Basic pay must be greater than 0');
      return;
    }
    if (!salaryData.effective_from) {
      setSalaryError('Effective from date is required');
      return;
    }

    try {
      setSalaryLoading(true);
      await apiFetch('/salary', {
        method: 'POST',
        body: {
          employee_id: salaryDrawerEmployee.employee_id,
          basic_pay: Number(salaryData.basic_pay),
          hra: Number(salaryData.hra || 0),
          da: Number(salaryData.da || 0),
          other_allowances: Number(salaryData.other_allowances || 0),
          effective_from: salaryData.effective_from,
        },
      });

      setSalarySuccess('Salary structure created successfully!');
      fetchEmployeesData();

      setTimeout(() => {
        setSalaryDrawerEmployee(null);
        setSalarySuccess(null);
        setSalaryData({ basic_pay: '', hra: '', da: '', other_allowances: '', effective_from: '' });
      }, 1500);
    } catch (err) {
      // Show 400 and 409 text as is!
      setSalaryError(err.message || 'Failed to set salary structure');
    } finally {
      setSalaryLoading(false);
    }
  };

  // Reset Password Submission
  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!resetPwdEmployee) return;

    setResetError(null);
    setResetSuccess(null);

    if (!newPassword || newPassword.length < 8) {
      setResetError('Password must be at least 8 characters long');
      return;
    }

    try {
      setResetLoading(true);
      const res = await apiFetch(`/users/${resetPwdEmployee.employee_id}/reset-password`, {
        method: 'POST',
        body: { new_password: newPassword },
      });

      setResetSuccess(res.message || `Password reset successfully for ${resetPwdEmployee.email}`);
      setNewPassword('');

      setTimeout(() => {
        setResetPwdEmployee(null);
        setResetSuccess(null);
      }, 2000);
    } catch (err) {
      setResetError(err.message || 'Failed to reset password');
    } finally {
      setResetLoading(false);
    }
  };

  // Filtered & Paginated Employees
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      // Search
      if (search.trim()) {
        const query = search.trim().toLowerCase();
        const nameMatch = emp.full_name?.toLowerCase().includes(query);
        const emailMatch = emp.email?.toLowerCase().includes(query);
        if (!nameMatch && !emailMatch) return false;
      }

      // Team Filter
      if (teamFilter !== 'all') {
        if (String(emp.team_id) !== String(teamFilter)) return false;
      }

      // Status Filter
      if (statusFilter !== 'all') {
        if (emp.employment_status !== statusFilter) return false;
      }

      // Role Filter
      if (roleFilter !== 'all') {
        if (emp.role !== roleFilter) return false;
      }

      return true;
    });
  }, [employees, search, teamFilter, statusFilter, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / rowsPerPage));
  const paginatedEmployees = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredEmployees.slice(start, start + rowsPerPage);
  }, [filteredEmployees, currentPage, rowsPerPage]);

  const liveSalaryTotal =
    Number(salaryData.basic_pay || 0) +
    Number(salaryData.hra || 0) +
    Number(salaryData.da || 0) +
    Number(salaryData.other_allowances || 0);

  // Check if selected employee is self (Divya)
  const isSelfRecord = selectedEmployee && user && selectedEmployee.employee_id === user.employee_id;
  const isLeaderOrAdminRecord = selectedEmployee && selectedEmployee.role && selectedEmployee.role !== 'employee';

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-14 w-full bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
        <div className="h-20 w-full bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
        <div className="h-96 w-full bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl animate-skeleton" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12">
        <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
        <button
          onClick={fetchEmployeesData}
          className="px-5 py-2.5 bg-[#B4531C] hover:bg-[#9A4213] text-white font-medium rounded-xl transition-colors duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 select-none">
      {/* Header with Title and Add User */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-1 border-b border-[#E8DCC4]/60">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2933]">
            Employees
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[#5B6470] mt-0.5">
            Directory and account management ({filteredEmployees.length} total)
          </p>
        </div>

        <button
          onClick={() => setShowAddUserDrawer(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#B4531C] text-white hover:bg-[#974214] transition-colors duration-150 shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          <span>Add User</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
          {/* Search */}
          <div className="lg:col-span-2 relative">
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by name or email..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] placeholder-[#5B6470] focus:outline-none focus:border-[#B4531C] transition-colors"
            />
            {search && (
              <button
                onClick={() => {
                  setSearch('');
                  setCurrentPage(1);
                }}
                className="absolute right-3 top-2.5 text-[#5B6470] hover:text-[#1F2933]"
              >
                ✕
              </button>
            )}
          </div>

          {/* Team Filter */}
          <div>
            <CustomSelect
              variant="filter"
              className="w-full"
              value={teamFilter}
              onChange={(e) => {
                setTeamFilter(e.target.value);
                setCurrentPage(1);
              }}
              options={[
                { value: 'all', label: 'All Teams' },
                ...teams.map((t) => ({ value: String(t.team_id), label: t.team_name })),
              ]}
            />
          </div>

          {/* Status Filter */}
          <div>
            <CustomSelect
              variant="filter"
              className="w-full"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
                { value: 'on-leave', label: 'On-leave' },
              ]}
            />
          </div>

          {/* Role Filter */}
          <div>
            <CustomSelect
              variant="filter"
              className="w-full"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setCurrentPage(1);
              }}
              options={[
                { value: 'all', label: 'All Roles' },
                { value: 'employee', label: 'Employee' },
                { value: 'leader', label: 'Team Leader' },
                { value: 'hr', label: 'HR' },
                { value: 'admin_manager', label: 'Admin Manager' },
              ]}
            />
          </div>
        </div>

        {/* Rows per page & Results Count */}
        <div className="flex items-center justify-between text-xs text-[#5B6470] pt-2 border-t border-[#E8DCC4]/50">
          <span>
            Showing {filteredEmployees.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} to{' '}
            {Math.min(currentPage * rowsPerPage, filteredEmployees.length)} of {filteredEmployees.length}
          </span>
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <CustomSelect
              variant="filter"
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              options={[
                { value: 10, label: '10' },
                { value: 25, label: '25' },
                { value: 50, label: '50' },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Employees Table */}
      <div className="bg-[#FFFBF1] border border-[#E8DCC4] rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E8DCC4] bg-[#FBF5E6]/70 text-[11px] font-bold text-[#5B6470] uppercase tracking-wider">
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-3">Team</th>
                <th className="py-3 px-3">Department</th>
                <th className="py-3 px-3">Job title</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC4]/60 text-xs text-[#1F2933]">
              {paginatedEmployees.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-[#5B6470]">
                    No employees match your search criteria.
                  </td>
                </tr>
              ) : (
                paginatedEmployees.map((emp) => {
                  const isHeld = anomaliesHeld.some((a) => a.employee_id === emp.employee_id);

                  return (
                    <tr
                      key={emp.employee_id}
                      className="hover:bg-[#FBF5E6]/40 transition-colors"
                    >
                      {/* Name & Email */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-sm text-[#1F2933]">
                          {emp.full_name}
                        </div>
                        <div className="text-[11px] text-[#5B6470]">
                          {emp.email}
                        </div>
                        {isHeld && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 text-[10px] font-bold rounded bg-[#FBE0DD] text-[#C62828] border border-[#C62828]">
                            Payment held
                          </span>
                        )}
                      </td>

                      {/* Team */}
                      <td className="py-3.5 px-3 font-medium">
                        {emp.team_name || '—'}
                      </td>

                      {/* Department */}
                      <td className="py-3.5 px-3 font-medium text-[#5B6470]">
                        {emp.department_name || '—'}
                      </td>

                      {/* Job Title */}
                      <td className="py-3.5 px-3 font-medium">
                        {emp.designation || '—'}
                      </td>

                      {/* Role */}
                      <td className="py-3.5 px-3">
                        <span className="capitalize font-semibold text-[#5B6470]">
                          {emp.role === 'admin_manager' ? 'Admin' : emp.role || 'Employee'}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3">
                        <StatusChip status={emp.employment_status} />
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => handleOpenEmployee(emp)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] hover:border-[#B4531C] hover:text-[#B4531C] transition-colors duration-150 cursor-pointer shadow-xs"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-[#E8DCC4] bg-[#FBF5E6]/40 text-xs">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 rounded-lg border border-[#E8DCC4] bg-[#FFFDF8] font-semibold text-[#1F2933] disabled:opacity-40 hover:border-[#B4531C] transition-colors cursor-pointer"
            >
              Previous
            </button>

            <span className="font-medium text-[#5B6470]">
              Page {currentPage} of {totalPages}
            </span>

            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1.5 rounded-lg border border-[#E8DCC4] bg-[#FFFDF8] font-semibold text-[#1F2933] disabled:opacity-40 hover:border-[#B4531C] transition-colors cursor-pointer"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 1. Employee Detail Right Drawer */}
      {/* ========================================================================= */}
      {selectedEmployee && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="fixed inset-0 bg-black/40 transition-opacity"
            onClick={handleCloseEmployee}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-xl bg-[#FFFBF1] border-l border-[#E8DCC4] shadow-2xl flex flex-col justify-between p-6 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-y-auto">
              <div className="space-y-6">
                {/* Header */}
                <div className="flex items-start justify-between pb-4 border-b border-[#E8DCC4]">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl font-bold text-[#1F2933]">
                        {selectedEmployee.full_name}
                      </h2>
                      <StatusChip status={selectedEmployee.employment_status} />
                    </div>
                    <p className="text-xs text-[#5B6470] mt-1 font-medium">
                      {selectedEmployee.designation || 'No designation'} • {selectedEmployee.team_name || 'No team'} • {selectedEmployee.role}
                    </p>
                  </div>
                  <button
                    onClick={handleCloseEmployee}
                    className="p-1.5 rounded-lg text-[#5B6470] hover:bg-[#E8DCC4]/40 transition-colors cursor-pointer"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {/* Payment on hold notice if applicable */}
                {(() => {
                  const heldItem = anomaliesHeld.find(
                    (a) => a.employee_id === selectedEmployee.employee_id
                  );
                  if (heldItem) {
                    return (
                      <div className="p-3.5 rounded-xl bg-[#FBE0DD] border border-[#C62828] text-xs text-[#C62828] space-y-1">
                        <div className="font-bold flex items-center gap-1.5">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                            <circle cx="12" cy="12" r="10" />
                            <line x1="12" y1="8" x2="12" y2="12" />
                            <line x1="12" y1="16" x2="12.01" y2="16" />
                          </svg>
                          <span>Payment on hold</span>
                        </div>
                        <div>
                          Month: {formatMonthYear(heldItem.month, heldItem.year)} • Deviation: {heldItem.deviation_percent > 0 ? `+${heldItem.deviation_percent}%` : `${heldItem.deviation_percent}%`}
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Quick Action Buttons: Set Salary & Reset Password */}
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      setSalaryDrawerEmployee(selectedEmployee);
                      setSalaryData({
                        basic_pay: '',
                        hra: '',
                        da: '',
                        other_allowances: '',
                        effective_from: new Date().toISOString().slice(0, 10),
                      });
                      setSalaryError(null);
                      setSalarySuccess(null);
                    }}
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-xl bg-[#B4531C] text-white hover:bg-[#974214] transition-colors cursor-pointer shadow-xs text-center"
                  >
                    Set salary
                  </button>

                  <button
                    onClick={() => {
                      setResetPwdEmployee(selectedEmployee);
                      setNewPassword('');
                      setResetError(null);
                      setResetSuccess(null);
                    }}
                    className="flex-1 py-2 px-3 text-xs font-semibold rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] hover:border-[#B4531C] transition-colors cursor-pointer shadow-xs text-center"
                  >
                    Reset password
                  </button>
                </div>

                {/* Permission Warning if Self or Restricted Role */}
                {isSelfRecord && (
                  <div className="p-3 rounded-xl bg-[#FBE0DD] border border-[#C62828] text-xs font-semibold text-[#C62828]">
                    Forbidden: HR cannot edit their own employee record
                  </div>
                )}

                {/* Edit Details Form */}
                <div className="bg-white/70 border border-[#E8DCC4] rounded-2xl p-4 space-y-4">
                  <h3 className="text-xs font-bold text-[#5B6470] uppercase tracking-wider">
                    Edit details
                  </h3>

                  {saveError && (
                    <div className="p-3 rounded-xl bg-[#FBE0DD] border border-[#C62828] text-xs font-semibold text-[#C62828]">
                      {saveError}
                    </div>
                  )}

                  {saveSuccess && (
                    <div className="p-3 rounded-xl bg-[#DDF0DF] border border-[#2E7D32] text-xs font-semibold text-[#2E7D32]">
                      {saveSuccess}
                    </div>
                  )}

                  <form onSubmit={handleSaveEmployeeDetails} className="space-y-3.5">
                    {/* Full Name */}
                    <div>
                      <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        disabled={isSelfRecord}
                        value={editFormData.full_name || ''}
                        onChange={(e) => setEditFormData({ ...editFormData, full_name: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-xs text-[#1F2933] focus:outline-none focus:border-[#B4531C] disabled:opacity-60"
                      />
                    </div>

                    {/* Job Title (designation) */}
                    <div>
                      <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                        Job title
                      </label>
                      <input
                        type="text"
                        disabled={isSelfRecord}
                        value={editFormData.designation || ''}
                        onChange={(e) => setEditFormData({ ...editFormData, designation: e.target.value })}
                        placeholder="e.g. Senior Software Engineer"
                        className="w-full px-3 py-2 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-xs text-[#1F2933] focus:outline-none focus:border-[#B4531C] disabled:opacity-60"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {/* Date of Birth */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                          Date of birth
                        </label>
                        <input
                          type="date"
                          disabled={isSelfRecord}
                          value={editFormData.date_of_birth || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, date_of_birth: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-xs text-[#1F2933] focus:outline-none focus:border-[#B4531C] disabled:opacity-60"
                        />
                      </div>

                      {/* Contact Number */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                          Contact number
                        </label>
                        <input
                          type="text"
                          disabled={isSelfRecord}
                          value={editFormData.contact_number || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, contact_number: e.target.value })}
                          placeholder="9876543210"
                          className="w-full px-3 py-2 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-xs text-[#1F2933] focus:outline-none focus:border-[#B4531C] disabled:opacity-60"
                        />
                      </div>
                    </div>

                    {/* Address */}
                    <div>
                      <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                        Address
                      </label>
                      <input
                        type="text"
                        disabled={isSelfRecord}
                        value={editFormData.address || ''}
                        onChange={(e) => setEditFormData({ ...editFormData, address: e.target.value })}
                        placeholder="Residential address"
                        className="w-full px-3 py-2 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-xs text-[#1F2933] focus:outline-none focus:border-[#B4531C] disabled:opacity-60"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {/* Bank Account Number (Masked, only sent if user types new) */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                          Bank account number
                        </label>
                        <input
                          type="text"
                          disabled={isSelfRecord}
                          value={newBankInput}
                          onChange={(e) => setNewBankInput(e.target.value)}
                          placeholder={
                            selectedEmployee.bank_account_number
                              ? `•••• •••• ${String(selectedEmployee.bank_account_number).slice(-4)}`
                              : 'Enter new account number'
                          }
                          className="w-full px-3 py-2 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-xs text-[#1F2933] focus:outline-none focus:border-[#B4531C] disabled:opacity-60"
                        />
                        <span className="text-[10px] text-[#5B6470] mt-0.5 block">
                          Leave blank to keep existing
                        </span>
                      </div>

                      {/* Bank IFSC */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                          Bank IFSC
                        </label>
                        <input
                          type="text"
                          disabled={isSelfRecord}
                          value={editFormData.bank_ifsc || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, bank_ifsc: e.target.value.toUpperCase() })}
                          placeholder="HDFC0001234"
                          className="w-full px-3 py-2 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-xs text-[#1F2933] focus:outline-none focus:border-[#B4531C] disabled:opacity-60 uppercase"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {/* Employment Status */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                          Employment status
                        </label>
                        <CustomSelect
                          variant="form"
                          disabled={isSelfRecord}
                          value={editFormData.employment_status || 'active'}
                          onChange={(e) => setEditFormData({ ...editFormData, employment_status: e.target.value })}
                          options={[
                            { value: 'active', label: 'Active' },
                            { value: 'inactive', label: 'Inactive' },
                            { value: 'on-leave', label: 'On-leave' },
                          ]}
                        />
                      </div>

                      {/* Team */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                          Team
                        </label>
                        <CustomSelect
                          variant="form"
                          disabled={isSelfRecord}
                          value={editFormData.team_id || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, team_id: e.target.value })}
                          options={teams.map((t) => ({
                            value: String(t.team_id),
                            label: t.team_name,
                          }))}
                        />
                        {isLeaderOrAdminRecord && (
                          <span className="text-[10px] text-[#5B6470] mt-0.5 block">
                            Changing team of leader/admin requires Admin Manager
                          </span>
                        )}
                      </div>
                    </div>

                    {!isSelfRecord && (
                      <div className="pt-2">
                        <button
                          type="submit"
                          disabled={saveLoading}
                          className="w-full py-2.5 px-4 rounded-xl bg-[#B4531C] text-white font-semibold text-xs hover:bg-[#974214] transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
                        >
                          {saveLoading ? 'Saving changes...' : 'Save changes'}
                        </button>
                      </div>
                    )}
                  </form>
                </div>

                {/* Section: Leave history (last 5) */}
                <div className="bg-white/70 border border-[#E8DCC4] rounded-2xl p-4 space-y-3">
                  <h3 className="text-xs font-bold text-[#5B6470] uppercase tracking-wider">
                    Leave history (last 5)
                  </h3>

                  {leaveLoading ? (
                    <div className="h-12 bg-[#E8DCC4]/30 rounded-xl animate-skeleton" />
                  ) : leaveHistory.length === 0 ? (
                    <div className="py-2.5 px-3 text-xs text-[#5B6470] bg-[#FFFDF8] rounded-xl border border-[#E8DCC4]/50">
                      No leave records for this employee.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {leaveHistory.map((l) => (
                        <div
                          key={l.leave_id}
                          className="p-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4]/60 flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-bold text-[#1F2933]">
                              {formatDateRange(l.start_date, l.end_date)}
                            </div>
                            <div className="text-[11px] text-[#5B6470] mt-0.5">
                              <span className="capitalize">{l.leave_type}</span> • {l.reason || 'No reason'}
                            </div>
                          </div>
                          <StatusChip status={l.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Section: Change log (audit) */}
                <div className="bg-white/70 border border-[#E8DCC4] rounded-2xl p-4 space-y-3">
                  <h3 className="text-xs font-bold text-[#5B6470] uppercase tracking-wider">
                    Change log
                  </h3>

                  {auditLoading ? (
                    <div className="h-12 bg-[#E8DCC4]/30 rounded-xl animate-skeleton" />
                  ) : auditLog.length === 0 ? (
                    <div className="py-2.5 px-3 text-xs text-[#5B6470] bg-[#FFFDF8] rounded-xl border border-[#E8DCC4]/50">
                      No changes recorded in audit log.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {auditLog.map((log) => (
                        <div
                          key={log.audit_id}
                          className="p-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4]/60 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between font-bold text-[#1F2933]">
                            <span className="capitalize">{log.field?.replace(/_/g, ' ')}</span>
                            <span className="text-[11px] text-[#5B6470] font-normal">
                              {log.changed_at ? formatDate(String(log.changed_at).slice(0, 10)) : ''}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#5B6470] flex items-center gap-1.5">
                            <span className="line-through text-[#C62828]">
                              {log.old_value !== null ? String(log.old_value) : 'None'}
                            </span>
                            <span>→</span>
                            <span className="text-[#2E7D32] font-semibold">
                              {log.new_value !== null ? String(log.new_value) : 'None'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. Add User Drawer */}
      {/* ========================================================================= */}
      {showAddUserDrawer && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="fixed inset-0 bg-black/40 transition-opacity"
            onClick={() => setShowAddUserDrawer(false)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-[#FFFBF1] border-l border-[#E8DCC4] shadow-2xl flex flex-col justify-between p-6 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-y-auto">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[#E8DCC4]">
                  <div>
                    <h3 className="text-lg font-bold text-[#1F2933]">
                      Add New User
                    </h3>
                    <p className="text-xs text-[#5B6470] mt-0.5">
                      HR may create employee or leader accounts
                    </p>
                  </div>
                  <button
                    onClick={() => setShowAddUserDrawer(false)}
                    className="p-1.5 rounded-lg text-[#5B6470] hover:bg-[#E8DCC4]/40 transition-colors cursor-pointer"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {addUserError && (
                  <div className="mt-4 p-3 rounded-xl bg-[#FBE0DD] border border-[#C62828] text-xs font-semibold text-[#C62828]">
                    {addUserError}
                  </div>
                )}

                {addUserSuccess && (
                  <div className="mt-4 p-3 rounded-xl bg-[#DDF0DF] border border-[#2E7D32] text-xs font-semibold text-[#2E7D32]">
                    {addUserSuccess}
                  </div>
                )}

                <form onSubmit={handleAddUserSubmit} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={addUserData.name}
                      onChange={(e) => setAddUserData({ ...addUserData, name: e.target.value })}
                      placeholder="e.g. Meera Joshi"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={addUserData.email}
                      onChange={(e) => setAddUserData({ ...addUserData, email: e.target.value })}
                      placeholder="meera@payroll.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Password (min 8 characters) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={addUserData.password}
                      onChange={(e) => setAddUserData({ ...addUserData, password: e.target.value })}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Role *
                    </label>
                    <CustomSelect
                      variant="form"
                      value={addUserData.role}
                      onChange={(e) => setAddUserData({ ...addUserData, role: e.target.value })}
                      options={[
                        { value: 'employee', label: 'Employee' },
                        { value: 'leader', label: 'Team Leader' },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Team {addUserData.role === 'leader' ? '*' : '(Optional)'}
                    </label>
                    <CustomSelect
                      variant="form"
                      value={addUserData.team_id}
                      onChange={(e) => setAddUserData({ ...addUserData, team_id: e.target.value })}
                      options={[
                        { value: '', label: 'Select a team...' },
                        ...teams.map((t) => ({
                          value: String(t.team_id),
                          label: t.team_name,
                        })),
                      ]}
                    />
                    {addUserData.role === 'leader' && !addUserData.team_id && (
                      <p className="text-xs text-[#C62828] mt-1 font-medium">
                        Team is required for Team Leader role
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Department (Optional)
                    </label>
                    <CustomSelect
                      variant="form"
                      value={addUserData.department_id}
                      onChange={(e) => {
                        let val = e;
                        if (e && e.target && e.target.value !== undefined) {
                          val = e.target.value;
                        }
                        setAddUserData({ ...addUserData, department_id: val });
                      }}
                      options={[
                        { value: '', label: 'Select a department...' },
                        ...departments.map((d) => ({
                          value: String(d.department_id),
                          label: d.department_name,
                        })),
                      ]}
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={addUserLoading}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#B4531C] text-white font-semibold text-sm hover:bg-[#974214] transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
                    >
                      {addUserLoading ? 'Creating user...' : 'Create User'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. Set Salary Drawer */}
      {/* ========================================================================= */}
      {salaryDrawerEmployee && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="fixed inset-0 bg-black/40 transition-opacity"
            onClick={() => setSalaryDrawerEmployee(null)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-[#FFFBF1] border-l border-[#E8DCC4] shadow-2xl flex flex-col justify-between p-6 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-y-auto">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[#E8DCC4]">
                  <div>
                    <h3 className="text-lg font-bold text-[#1F2933]">
                      Set Salary Structure
                    </h3>
                    <p className="text-xs text-[#5B6470] mt-0.5">
                      {salaryDrawerEmployee.full_name} ({salaryDrawerEmployee.team_name || 'No team'})
                    </p>
                  </div>
                  <button
                    onClick={() => setSalaryDrawerEmployee(null)}
                    className="p-1.5 rounded-lg text-[#5B6470] hover:bg-[#E8DCC4]/40 transition-colors cursor-pointer"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {salaryError && (
                  <div className="mt-4 p-3 rounded-xl bg-[#FBE0DD] border border-[#C62828] text-xs font-semibold text-[#C62828]">
                    {salaryError}
                  </div>
                )}

                {salarySuccess && (
                  <div className="mt-4 p-3 rounded-xl bg-[#DDF0DF] border border-[#2E7D32] text-xs font-semibold text-[#2E7D32]">
                    {salarySuccess}
                  </div>
                )}

                <form onSubmit={handleSetSalarySubmit} className="mt-5 space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Basic Pay (₹) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={salaryData.basic_pay}
                      onChange={(e) => setSalaryData({ ...salaryData, basic_pay: e.target.value })}
                      placeholder="e.g. 50000"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      HRA (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={salaryData.hra}
                      onChange={(e) => setSalaryData({ ...salaryData, hra: e.target.value })}
                      placeholder="e.g. 20000"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      DA (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={salaryData.da}
                      onChange={(e) => setSalaryData({ ...salaryData, da: e.target.value })}
                      placeholder="e.g. 10000"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Other Allowances (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={salaryData.other_allowances}
                      onChange={(e) => setSalaryData({ ...salaryData, other_allowances: e.target.value })}
                      placeholder="e.g. 5000"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                      Effective From *
                    </label>
                    <input
                      type="date"
                      required
                      value={salaryData.effective_from}
                      onChange={(e) => setSalaryData({ ...salaryData, effective_from: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                    />
                  </div>

                  {/* Live Total Box */}
                  <div className="p-3.5 rounded-xl bg-[#FBF5E6] border border-[#E8DCC4] flex items-center justify-between">
                    <span className="text-xs font-bold text-[#5B6470] uppercase">
                      Total Monthly Salary:
                    </span>
                    <span className="text-base font-bold text-[#1F2933]">
                      {formatINR(liveSalaryTotal)}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#5B6470] italic">
                    Adds a new revision; history is never overwritten.
                  </p>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={salaryLoading}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#B4531C] text-white font-semibold text-sm hover:bg-[#974214] transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
                    >
                      {salaryLoading ? 'Saving structure...' : 'Save Salary Structure'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. Reset Password Drawer */}
      {/* ========================================================================= */}
      {resetPwdEmployee && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="fixed inset-0 bg-black/40 transition-opacity"
            onClick={() => setResetPwdEmployee(null)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-[#FFFBF1] border-l border-[#E8DCC4] shadow-2xl flex flex-col justify-between p-6 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[#E8DCC4]">
                  <div>
                    <h3 className="text-lg font-bold text-[#1F2933]">
                      Reset Password
                    </h3>
                    <p className="text-xs text-[#5B6470] mt-0.5">
                      Account: {resetPwdEmployee.email}
                    </p>
                  </div>
                  <button
                    onClick={() => setResetPwdEmployee(null)}
                    className="p-1.5 rounded-lg text-[#5B6470] hover:bg-[#E8DCC4]/40 transition-colors cursor-pointer"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {resetError && (
                  <div className="mt-4 p-3 rounded-xl bg-[#FBE0DD] border border-[#C62828] text-xs font-semibold text-[#C62828]">
                    {resetError}
                  </div>
                )}

                {resetSuccess && (
                  <div className="mt-4 p-3 rounded-xl bg-[#DDF0DF] border border-[#2E7D32] text-xs font-semibold text-[#2E7D32]">
                    {resetSuccess}
                  </div>
                )}

                {!resetSuccess && (
                  <form onSubmit={handleResetPasswordSubmit} className="mt-5 space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#1F2933] mb-1">
                        New Password (min 8 characters) *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] focus:outline-none focus:border-[#B4531C]"
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={resetLoading}
                        className="w-full py-2.5 px-4 rounded-xl bg-[#B4531C] text-white font-semibold text-sm hover:bg-[#974214] transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
                      >
                        {resetLoading ? 'Resetting password...' : 'Update Password'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="pt-4 border-t border-[#E8DCC4] text-center text-xs text-[#5B6470]">
                HR may reset employee and leader account passwords only.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
