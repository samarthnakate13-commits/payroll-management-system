import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  getPeople,
  createPerson,
  movePerson,
  changePersonRole,
  resetPersonPassword,
  togglePersonStatus,
  getOrganizationData,
} from './adminApi';
import Button from '../../components/admin/ui/Button';
import Chip from '../../components/admin/ui/Chip';
import Card from '../../components/admin/ui/Card';
import PageHeader from '../../components/admin/ui/PageHeader';
import Modal from '../../components/admin/ui/Modal';
import Toast from '../../components/admin/ui/Toast';

export default function AdminPeople() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [people, setPeople] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  });

  // Organization structures for filter selects
  const [orgTeams, setOrgTeams] = useState([]);
  const [orgDepts, setOrgDepts] = useState([]);

  // Filter input states
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [teamFilter, setTeamFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState(null);
  const [changeRoleTarget, setChangeRoleTarget] = useState(null);
  const [resetPassTarget, setResetPassTarget] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);

  // Form states
  const [createName, setCreateName] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createRole, setCreateRole] = useState('employee');
  const [createTeamId, setCreateTeamId] = useState('none');
  const [createDeptId, setCreateDeptId] = useState('none');
  const [createDesignation, setCreateDesignation] = useState('');
  const [createTempPass, setCreateTempPass] = useState('');
  const [createPassError, setCreatePassError] = useState('');

  const [moveTeamId, setMoveTeamId] = useState('none');
  const [moveDeptId, setMoveDeptId] = useState('none');

  const [newRole, setNewRole] = useState('employee');

  const [resetTempPass, setResetTempPass] = useState('');
  const [resetPassError, setResetPassError] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Debounce search input by 300ms
  const searchTimeoutRef = useRef(null);
  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchInput(val);
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      setDebouncedSearch(val);
      setPage(1);
    }, 300);
  };

  // Load organization data once for team/department select options
  useEffect(() => {
    let isCancelled = false;
    async function loadOrgData() {
      try {
        const res = await getOrganizationData();
        if (!isCancelled && res && res.data) {
          if (res.data.teams) {
            setOrgTeams(res.data.teams);
          }
          if (res.data.departments) {
            setOrgDepts(res.data.departments);
          }
        }
      } catch (err) {
        console.error('Failed to load org structures:', err);
      }
    }
    loadOrgData();
    return () => {
      isCancelled = true;
    };
  }, []);

  const fetchPeopleList = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {
        search: debouncedSearch,
        role: roleFilter,
        team_id: teamFilter,
        department_id: deptFilter,
        status: statusFilter,
        page: page,
        limit: 25,
      };
      const res = await getPeople(params);
      if (res && res.data) {
        let pList = [];
        if (res.data.people) {
          pList = res.data.people;
        } else if (Array.isArray(res.data)) {
          pList = res.data;
        }
        setPeople(pList);
        setPagination({
          total: res.data.total || pList.length,
          page: res.data.page || page,
          limit: res.data.limit || 25,
          totalPages: res.data.totalPages || 1,
        });
      }
    } catch (err) {
      console.error('Failed to load people:', err);
      let errMsg = 'Could not load people records';
      if (err && err.message) {
        errMsg = err.message;
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, roleFilter, teamFilter, deptFilter, statusFilter, page]);

  useEffect(() => {
    fetchPeopleList();
  }, [fetchPeopleList]);

  const handleResetFilters = () => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    setSearchInput('');
    setDebouncedSearch('');
    setRoleFilter('All');
    setTeamFilter('All');
    setDeptFilter('All');
    setStatusFilter('All');
    setPage(1);
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    if (!createName || !createEmail || !createTempPass) {
      return;
    }
    if (createTempPass.length < 8) {
      setCreatePassError('Password must be at least 8 characters');
      return;
    }
    setCreatePassError('');

    try {
      setIsSubmitting(true);
      await createPerson({
        full_name: createName.trim(),
        email: createEmail.trim(),
        role: createRole,
        team_id: createTeamId,
        department_id: createDeptId,
        designation: createDesignation.trim(),
        temp_password: createTempPass,
      });
      setToastMessage('Account created for ' + createName);
      setIsCreateOpen(false);
      setCreateName('');
      setCreateEmail('');
      setCreateRole('employee');
      setCreateTeamId('none');
      setCreateDeptId('none');
      setCreateDesignation('');
      setCreateTempPass('');
      await fetchPeopleList();
    } catch (err) {
      console.error(err);
      let msg = 'Failed to create account';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMoveSubmit = async (e) => {
    e.preventDefault();
    if (!moveTarget) {
      return;
    }
    try {
      setIsSubmitting(true);
      await movePerson(moveTarget.id, {
        team_id: moveTeamId,
        department_id: moveDeptId,
      });
      setToastMessage('Department/Team updated for ' + moveTarget.name);
      setMoveTarget(null);
      await fetchPeopleList();
    } catch (err) {
      console.error(err);
      let msg = 'Failed to move person';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangeRoleSubmit = async (e) => {
    e.preventDefault();
    if (!changeRoleTarget) {
      return;
    }
    try {
      setIsSubmitting(true);
      await changePersonRole(changeRoleTarget.id, newRole);
      setToastMessage('Role updated to ' + newRole + ' for ' + changeRoleTarget.name);
      setChangeRoleTarget(null);
      await fetchPeopleList();
    } catch (err) {
      console.error(err);
      let msg = 'Failed to update role';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!resetPassTarget || !resetTempPass) {
      return;
    }
    if (resetTempPass.length < 8) {
      setResetPassError('Password must be at least 8 characters');
      return;
    }
    setResetPassError('');

    try {
      setIsSubmitting(true);
      await resetPersonPassword(resetPassTarget.id, resetTempPass);
      setToastMessage('Password reset successfully for ' + resetPassTarget.name);
      setResetPassTarget(null);
      setResetTempPass('');
    } catch (err) {
      console.error(err);
      let msg = 'Failed to reset password';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeactivateSubmit = async () => {
    if (!deactivateTarget) {
      return;
    }
    try {
      setIsSubmitting(true);
      await togglePersonStatus(deactivateTarget.id, 'inactive');
      setToastMessage(deactivateTarget.name + ' has been deactivated');
      setDeactivateTarget(null);
      await fetchPeopleList();
    } catch (err) {
      console.error(err);
      let msg = 'Failed to deactivate account';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleActivate = async (person) => {
    try {
      setIsSubmitting(true);
      await togglePersonStatus(person.id, 'active');
      setToastMessage(person.name + ' has been activated');
      await fetchPeopleList();
    } catch (err) {
      console.error(err);
      let msg = 'Failed to activate account';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Pagination calculation
  let startRange = 0;
  let endRange = 0;
  if (pagination.total > 0) {
    startRange = (pagination.page - 1) * pagination.limit + 1;
    endRange = Math.min(pagination.page * pagination.limit, pagination.total);
  }

  let moveModalTitle = '';
  if (moveTarget) {
    moveModalTitle = 'Move ' + moveTarget.name;
  }

  let roleModalTitle = '';
  if (changeRoleTarget) {
    roleModalTitle = 'Change Role - ' + changeRoleTarget.name;
  }

  let resetModalTitle = '';
  if (resetPassTarget) {
    resetModalTitle = 'Reset Password - ' + resetPassTarget.name;
  }

  let deactivateModalTitle = '';
  if (deactivateTarget) {
    deactivateModalTitle = 'Deactivate ' + deactivateTarget.name;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="People & Access"
        subtitle="Manage employee records, roles, departmental assignments, and authentication status"
        actions={
          <Button
            onClick={() => {
              setCreateName('');
              setCreateEmail('');
              setCreateRole('employee');
              setCreateTeamId('none');
              setCreateDeptId('none');
              setCreateDesignation('');
              setCreateTempPass('');
              setCreatePassError('');
              setIsCreateOpen(true);
            }}
            variant="primary"
          >
            + Create Account
          </Button>
        }
      />

      {/* FILTERS TOOLBAR */}
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <input
              type="text"
              placeholder="Search name or email..."
              value={searchInput}
              onChange={handleSearchChange}
              className="w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            />
          </div>

          <div>
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="All">All roles</option>
              <option value="employee">Employee</option>
              <option value="leader">Leader</option>
              <option value="hr">HR</option>
              <option value="admin_manager">Admin</option>
            </select>
          </div>

          <div>
            <select
              value={teamFilter}
              onChange={(e) => {
                setTeamFilter(e.target.value);
                setPage(1);
              }}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="All">All teams</option>
              <option value="none">No team</option>
              {orgTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value);
                setPage(1);
              }}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="All">All departments</option>
              <option value="none">No department</option>
              {orgDepts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="All">All status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="on-leave">On-leave</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between mt-3 pt-3 border-t border-[#E8DCC4]/50">
          <span className="text-xs text-[#5B6470]">
            Showing {startRange}-{endRange} of {pagination.total}
          </span>
          <Button onClick={handleResetFilters} variant="ghost" size="sm">
            Reset
          </Button>
        </div>
      </Card>

      {/* SKELETON / ERROR / TABLE */}
      {loading && (
        <div className="space-y-4">
          <div className="h-64 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
      )}

      {error && !loading && (
        <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-6 shadow-xs">
          <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
          <Button onClick={fetchPeopleList} variant="primary">
            Retry
          </Button>
        </div>
      )}

      {!loading && !error && (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E8DCC4] text-xs font-semibold text-[#5B6470] uppercase tracking-wider bg-[#FBF5E6]/40">
                  <th className="py-3 px-4">Name & Designation</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Team</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCC4]">
                {people.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-[#5B6470]">
                      No personnel records match the selected filters.
                    </td>
                  </tr>
                )}
                {people.map((person) => {
                  let statusVariant = 'green';
                  let statusLabel = 'Active';
                  if (person.status === 'inactive') {
                    statusVariant = 'red';
                    statusLabel = 'Inactive';
                  } else if (person.status === 'on-leave') {
                    statusVariant = 'amber';
                    statusLabel = 'On-leave';
                  }

                  let roleVariant = 'gray';
                  if (person.role === 'admin_manager') {
                    roleVariant = 'admin';
                  } else if (person.role === 'leader') {
                    roleVariant = 'peach';
                  } else if (person.role === 'hr') {
                    roleVariant = 'terracotta';
                  }

                  let teamLabel = 'No team';
                  if (person.team) {
                    teamLabel = person.team;
                  }

                  let deptLabel = 'No department';
                  if (person.department) {
                    deptLabel = person.department;
                  }

                  return (
                    <tr
                      key={person.id}
                      className="hover:bg-[#FBF5E6]/30 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#1F2933]">
                          {person.name}
                        </div>
                        {person.designation && (
                          <div className="text-xs text-[#5B6470]">
                            {person.designation}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#5B6470] text-xs font-mono">
                        {person.email}
                      </td>
                      <td className="py-3 px-4">
                        <Chip variant={roleVariant}>{person.role}</Chip>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#1F2933]">
                        {teamLabel}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#1F2933]">
                        {deptLabel}
                      </td>
                      <td className="py-3 px-4">
                        <Chip variant={statusVariant}>{statusLabel}</Chip>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {person.isProtected && (
                          <span className="text-xs text-[#5B6470] italic">
                            Protected: company Admin
                          </span>
                        )}
                        {!person.isProtected && (
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                let initTeam = 'none';
                                if (person.team_id) {
                                  initTeam = String(person.team_id);
                                }
                                let initDept = 'none';
                                if (person.department_id) {
                                  initDept = String(person.department_id);
                                }
                                setMoveTeamId(initTeam);
                                setMoveDeptId(initDept);
                                setMoveTarget(person);
                              }}
                            >
                              Move
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setNewRole(person.role || 'employee');
                                setChangeRoleTarget(person);
                              }}
                            >
                              Role
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setResetTempPass('');
                                setResetPassError('');
                                setResetPassTarget(person);
                              }}
                            >
                              Reset Pass
                            </Button>
                            {person.status === 'active' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setDeactivateTarget(person)}
                              >
                                Deactivate
                              </Button>
                            )}
                            {person.status !== 'active' && (
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => handleActivate(person)}
                              >
                                Activate
                              </Button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* PAGINATION CONTROLS */}
          <div className="flex items-center justify-between p-4 border-t border-[#E8DCC4]">
            <span className="text-xs text-[#5B6470]">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={pagination.page <= 1}
                onClick={() => setPage(pagination.page - 1)}
              >
                Prev
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage(pagination.page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* MODAL: CREATE ACCOUNT */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create Account"
        subtitle="Provision access for employee, leader, or HR role"
      >
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={createName}
              onChange={(e) => setCreateName(e.target.value)}
              placeholder="e.g. Ramesh Patel"
              className="w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={createEmail}
              onChange={(e) => setCreateEmail(e.target.value)}
              placeholder="e.g. ramesh.patel@yori.com"
              className="w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
                Role *
              </label>
              <select
                value={createRole}
                onChange={(e) => setCreateRole(e.target.value)}
                className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
              >
                <option value="employee">Employee</option>
                <option value="leader">Leader</option>
                <option value="hr">HR</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
                Designation
              </label>
              <input
                type="text"
                value={createDesignation}
                onChange={(e) => setCreateDesignation(e.target.value)}
                placeholder="e.g. Software Engineer"
                className="w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
                Team
              </label>
              <select
                value={createTeamId}
                onChange={(e) => setCreateTeamId(e.target.value)}
                className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
              >
                <option value="none">No team</option>
                {orgTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
                Department
              </label>
              <select
                value={createDeptId}
                onChange={(e) => setCreateDeptId(e.target.value)}
                className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
              >
                <option value="none">No department</option>
                {orgDepts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Temporary Password * (min 8 chars)
            </label>
            <input
              type="password"
              required
              value={createTempPass}
              onChange={(e) => {
                setCreateTempPass(e.target.value);
                if (e.target.value.length >= 8) {
                  setCreatePassError('');
                }
              }}
              placeholder="Minimum 8 characters"
              className="w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            />
            {createPassError && (
              <p className="text-xs text-[#C62828] font-medium mt-1">
                {createPassError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setIsCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button size="md" variant="primary" type="submit" disabled={isSubmitting}>
              Create Account
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: MOVE PERSON */}
      <Modal
        isOpen={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        title={moveModalTitle}
        subtitle="Update squad and departmental assignments"
      >
        <form onSubmit={handleMoveSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Team
            </label>
            <select
              value={moveTeamId}
              onChange={(e) => setMoveTeamId(e.target.value)}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="none">No team</option>
              {orgTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Department
            </label>
            <select
              value={moveDeptId}
              onChange={(e) => setMoveDeptId(e.target.value)}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="none">No department</option>
              {orgDepts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setMoveTarget(null)}
            >
              Cancel
            </Button>
            <Button size="md" variant="primary" type="submit" disabled={isSubmitting}>
              Confirm Move
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: CHANGE ROLE */}
      <Modal
        isOpen={Boolean(changeRoleTarget)}
        onClose={() => setChangeRoleTarget(null)}
        title={roleModalTitle}
        subtitle="Modify system permissions level"
      >
        <form onSubmit={handleChangeRoleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              New Role *
            </label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="employee">Employee</option>
              <option value="leader">Leader</option>
              <option value="hr">HR</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setChangeRoleTarget(null)}
            >
              Cancel
            </Button>
            <Button size="md" variant="primary" type="submit" disabled={isSubmitting}>
              Update Role
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: RESET PASSWORD */}
      <Modal
        isOpen={Boolean(resetPassTarget)}
        onClose={() => setResetPassTarget(null)}
        title={resetModalTitle}
        subtitle="Assign a temporary credential for account recovery"
      >
        <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Temporary Password * (min 8 chars)
            </label>
            <input
              type="password"
              required
              value={resetTempPass}
              onChange={(e) => {
                setResetTempPass(e.target.value);
                if (e.target.value.length >= 8) {
                  setResetPassError('');
                }
              }}
              placeholder="Minimum 8 characters"
              className="w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            />
            {resetPassError && (
              <p className="text-xs text-[#C62828] font-medium mt-1">
                {resetPassError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setResetPassTarget(null)}
            >
              Cancel
            </Button>
            <Button size="md" variant="primary" type="submit" disabled={isSubmitting}>
              Reset Password
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: DEACTIVATE CONFIRM */}
      <Modal
        isOpen={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        title={deactivateModalTitle}
        subtitle="Confirm account deactivation"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#1F2933]">
            Are you sure you want to deactivate{' '}
            <strong className="font-semibold">
              {deactivateTarget && deactivateTarget.name}
            </strong>
            ? They will lose access to the system.
          </p>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setDeactivateTarget(null)}
            >
              Cancel
            </Button>
            <Button
              size="md"
              variant="danger"
              disabled={isSubmitting}
              onClick={handleDeactivateSubmit}
            >
              Deactivate Account
            </Button>
          </div>
        </div>
      </Modal>

      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
    </div>
  );
}
