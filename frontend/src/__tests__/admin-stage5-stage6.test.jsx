// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { apiFetch } from '../api';
import {
  getOrganizationData,
  addDepartment,
  updateDepartmentHead,
  addTeam,
  assignLeader,
  linkProject,
  addProject,
  getPeople,
  createPerson,
  movePerson,
  changePersonRole,
  resetPersonPassword,
  togglePersonStatus,
  getAuditLogs,
  exportAuditCsv,
  getAdminProfile,
  getTeamDetail,
} from '../pages/admin/adminApi';
import AdminOrganization from '../pages/admin/Organization';
import AdminPeople from '../pages/admin/People';
import AdminAuditLog from '../pages/admin/AuditLog';
import AdminTeamDetail from '../pages/admin/TeamDetail';

vi.mock('../api', () => ({
  apiFetch: vi.fn(),
  default: vi.fn(),
}));

describe('Admin Stage 5, 6, 7 & 9 - Real API Wiring Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  describe('1. adminApi Function URL, Method & Body Verifications', () => {
    it('addDepartment sends POST to /admin/departments with department_name and department_head_id', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true, data: { id: 10 } });
      const res = await addDepartment('Engineering', '2');
      expect(res.success).toBe(true);
      expect(apiFetch).toHaveBeenCalledWith('/admin/departments', {
        method: 'POST',
        body: {
          department_name: 'Engineering',
          department_head_id: 2,
        },
      });
    });

    it('updateDepartmentHead sends PATCH to /admin/departments/:id with department_head_id', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true });
      await updateDepartmentHead(3, 5);
      expect(apiFetch).toHaveBeenCalledWith('/admin/departments/3', {
        method: 'PATCH',
        body: {
          department_head_id: 5,
        },
      });
    });

    it('addTeam sends POST to /admin/teams with team_name and project_id (no leader)', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true });
      await addTeam('Platform Squad', 4);
      expect(apiFetch).toHaveBeenCalledWith('/admin/teams', {
        method: 'POST',
        body: {
          team_name: 'Platform Squad',
          project_id: 4,
        },
      });
    });

    it('assignLeader sends PATCH to /admin/teams/:id/leader with leader_id', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true });
      await assignLeader(2, 7);
      expect(apiFetch).toHaveBeenCalledWith('/admin/teams/2/leader', {
        method: 'PATCH',
        body: {
          leader_id: 7,
        },
      });
    });

    it('linkProject sends PATCH to /teams/:id/project with project_id', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true });
      await linkProject(2, 9);
      expect(apiFetch).toHaveBeenCalledWith('/teams/2/project', {
        method: 'PATCH',
        body: {
          project_id: 9,
        },
      });
    });

    it('addProject sends POST to /projects with project_name and assigned_budget', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true });
      await addProject('Alpha Initiative', 1500000);
      expect(apiFetch).toHaveBeenCalledWith('/projects', {
        method: 'POST',
        body: {
          project_name: 'Alpha Initiative',
          assigned_budget: 1500000,
        },
      });
    });

    it('getPeople sends GET to /admin/people with all filters encoded', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({
        success: true,
        data: {
          people: [],
          pagination: { total: 0, page: 2, limit: 25, totalPages: 1 },
        },
      });
      await getPeople({
        search: 'Rahul',
        role: 'leader',
        team_id: '1',
        department_id: 'none',
        status: 'active',
        page: 2,
        limit: 25,
      });
      expect(apiFetch).toHaveBeenCalledWith(
        expect.stringContaining('/admin/people?')
      );
      const callArg = vi.mocked(apiFetch).mock.calls[0][0];
      expect(callArg).toContain('search=Rahul');
      expect(callArg).toContain('role=leader');
      expect(callArg).toContain('team_id=1');
      expect(callArg).toContain('department_id=none');
      expect(callArg).toContain('status=active');
      expect(callArg).toContain('page=2');
      expect(callArg).toContain('limit=25');
    });

    it('createPerson sends POST to /admin/people with designation and temp_password', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true });
      await createPerson({
        full_name: 'Suresh Kumar',
        email: 'suresh@yori.com',
        role: 'employee',
        team_id: '3',
        department_id: 'none',
        designation: 'Architect',
        temp_password: 'Password123!',
      });
      expect(apiFetch).toHaveBeenCalledWith('/admin/people', {
        method: 'POST',
        body: {
          full_name: 'Suresh Kumar',
          email: 'suresh@yori.com',
          role: 'employee',
          team_id: 3,
          department_id: null,
          designation: 'Architect',
          temp_password: 'Password123!',
        },
      });
    });

    it('movePerson sends PATCH to /admin/people/:id/move with both keys', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true });
      await movePerson(12, { team_id: 'none', department_id: '2' });
      expect(apiFetch).toHaveBeenCalledWith('/admin/people/12/move', {
        method: 'PATCH',
        body: {
          team_id: null,
          department_id: 2,
        },
      });
    });

    it('changePersonRole sends PATCH to /admin/people/:id/role with role', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true });
      await changePersonRole(15, 'leader');
      expect(apiFetch).toHaveBeenCalledWith('/admin/people/15/role', {
        method: 'PATCH',
        body: {
          role: 'leader',
        },
      });
    });

    it('resetPersonPassword sends POST to /admin/people/:id/reset-password', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true });
      await resetPersonPassword(15, 'NewSecurePass123!');
      expect(apiFetch).toHaveBeenCalledWith('/admin/people/15/reset-password', {
        method: 'POST',
        body: {
          temp_password: 'NewSecurePass123!',
        },
      });
    });

    it('togglePersonStatus sends PATCH to /admin/people/:id/status with employment_status', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true });
      await togglePersonStatus(15, 'inactive');
      expect(apiFetch).toHaveBeenCalledWith('/admin/people/15/status', {
        method: 'PATCH',
        body: {
          employment_status: 'inactive',
        },
      });
    });

    it('getAdminProfile sends GET to /employees/me', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({
        success: true,
        data: { full_name: 'Admin Owner' },
      });
      const res = await getAdminProfile();
      expect(res.data.full_name).toBe('Admin Owner');
      expect(apiFetch).toHaveBeenCalledWith('/employees/me');
    });

    it('exportAuditCsv calls fetch with Authorization header and correct query params', async () => {
      localStorage.setItem('token', 'sample-jwt-token');
      const mockBlob = new Blob(['sample,csv'], { type: 'text/csv' });
      const globalFetchMock = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(mockBlob),
      });
      window.fetch = globalFetchMock;
      window.URL.createObjectURL = vi.fn(() => 'blob:mock');
      window.URL.revokeObjectURL = vi.fn();

      await exportAuditCsv({
        from: '2026-10-01',
        to: '2026-10-18',
        source: 'employee',
        search: 'Rahul',
      });

      expect(globalFetchMock).toHaveBeenCalled();
      const fetchUrl = globalFetchMock.mock.calls[0][0];
      const fetchOpts = globalFetchMock.mock.calls[0][1];
      expect(fetchUrl).toContain('/admin/audit/export?');
      expect(fetchUrl).toContain('from=2026-10-01');
      expect(fetchUrl).toContain('to=2026-10-18');
      expect(fetchUrl).toContain('source=employee');
      expect(fetchUrl).toContain('search=Rahul');
      expect(fetchOpts.headers.Authorization).toBe('Bearer sample-jwt-token');
    });
  });

  describe('2. Data Adapters & Shape Transformations', () => {
    it('getOrganizationData computes needsAttention and projectMap correctly', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint) => {
        const clean = endpoint.replace(/^\/+/, '');
        if (clean === 'admin/organization') {
          return Promise.resolve({
            success: true,
            data: {
              kpis: { departmentsCount: 2, teamsCount: 2, projectsCount: 1, gapsCount: 2 },
              departments: [
                { id: 1, name: 'Engineering', head_id: 1, head: 'Rahul', active_headcount: 5 },
                { id: 2, name: 'Design', head_id: null, head: null, active_headcount: 2 },
              ],
              teams: [
                { id: 1, name: 'Frontend', project_id: 1, project: 'Alpha', leader_id: 1, leader: 'Rahul', has_leader: true, active_member_count: 3 },
                { id: 2, name: 'Mobile', project_id: null, project: null, leader_id: null, leader: null, has_leader: false, active_member_count: 2 },
              ],
              projects: [
                { id: 1, name: 'Alpha', assigned_budget: 1000000, assigned_teams: ['Frontend'] },
              ],
            },
          });
        }
        if (clean === 'admin/summary') {
          return Promise.resolve({
            success: true,
            data: {
              budget_vs_actual: [
                { project_id: 1, used: 250000, used_percent: 25 },
              ],
            },
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      const res = await getOrganizationData();
      expect(res.success).toBe(true);
      const data = res.data;
      expect(data.departments.length).toBe(2);
      expect(data.teams.length).toBe(2);
      expect(data.projects[0].used).toBe(250000);
      expect(data.projects[0].usedPct).toBe(25);

      // Check needsAttention
      expect(data.needsAttention.length).toBe(2);
      expect(data.needsAttention[0].type).toBe('department');
      expect(data.needsAttention[0].issue).toBe('Design has no department head');
      expect(data.needsAttention[0].target_id).toBe(2);

      expect(data.needsAttention[1].type).toBe('leader');
      expect(data.needsAttention[1].issue).toBe('Mobile has no assigned leader');
      expect(data.needsAttention[1].target_id).toBe(2);

      // Check projectMap
      expect(data.projectMap.length).toBe(1);
      expect(data.projectMap[0].project).toBe('Alpha');
      expect(data.projectMap[0].teams).toEqual(['Frontend']);
    });

    it('getPeople maps employee row fields, designation, and protected flag', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({
        success: true,
        data: {
          people: [
            {
              employee_id: 1,
              user_id: 10,
              full_name: 'Rahul Verma',
              email: 'rahul@yori.com',
              role: 'leader',
              is_admin: false,
              team_id: 2,
              team_name: 'Core Ops',
              department_id: 1,
              department_name: 'Engineering',
              employment_status: 'active',
              date_of_joining: '2023-01-15',
              designation: 'Tech Lead',
            },
            {
              employee_id: 21,
              user_id: 21,
              full_name: 'Admin Manager',
              email: 'admin@yori.com',
              role: 'admin_manager',
              is_admin: true,
              team_id: null,
              team_name: null,
              department_id: null,
              department_name: null,
              employment_status: 'active',
              date_of_joining: '2022-01-01',
              designation: 'Director',
            },
          ],
          pagination: { total: 2, page: 1, limit: 25, totalPages: 1 },
        },
      });

      const res = await getPeople();
      expect(res.success).toBe(true);
      const people = res.data.people;
      expect(people.length).toBe(2);

      expect(people[0].id).toBe(1);
      expect(people[0].name).toBe('Rahul Verma');
      expect(people[0].designation).toBe('Tech Lead');
      expect(people[0].team).toBe('Core Ops');
      expect(people[0].isProtected).toBe(false);

      expect(people[1].id).toBe(21);
      expect(people[1].isProtected).toBe(true);
    });

    it('getAuditLogs humanizes actions and handles fallback humanization', async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({
        success: true,
        data: {
          rows: [
            {
              when: '2026-10-18T10:00:00Z',
              source: 'employee',
              action: 'department_created',
              actor_name: 'Admin User',
              actor_role: 'admin_manager',
              subject_employee_name: null,
              detail: 'Created Engineering',
            },
            {
              when: '2026-10-18T11:00:00Z',
              source: 'custom_source',
              action: 'custom_compliance_trigger',
              actor_name: 'System',
              actor_role: null,
              subject_employee_name: 'Priya',
              detail: 'Custom event',
            },
          ],
          pagination: { total: 2, page: 1, limit: 25, totalPages: 1 },
        },
      });

      const res = await getAuditLogs();
      expect(res.success).toBe(true);
      const rows = res.data.rows;
      expect(rows.length).toBe(2);
      expect(rows[0].action).toBe('Department Created');
      expect(rows[0].key).toBe('1-0');
      expect(rows[1].action).toBe('Custom Compliance Trigger');
      expect(rows[1].key).toBe('1-1');
    });

    it('getTeamDetail builds team details with project info and leader email', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint) => {
        const clean = endpoint.replace(/^\/+/, '');
        if (clean === 'admin/organization') {
          return Promise.resolve({
            success: true,
            data: {
              teams: [
                { id: 1, name: 'Frontend', project_id: 10, project: 'Alpha', leader_id: 5, leader: 'Amit Shah' },
              ],
              projects: [
                { id: 10, name: 'Alpha', assigned_budget: 800000, assigned_teams: ['Frontend', 'Backend'] },
              ],
            },
          });
        }
        if (clean.startsWith('admin/people?team_id=1')) {
          return Promise.resolve({
            success: true,
            data: {
              people: [
                { employee_id: 5, full_name: 'Amit Shah', email: 'amit@yori.com', role: 'leader', designation: 'Lead' },
                { employee_id: 6, full_name: 'Kavita Das', email: 'kavita@yori.com', role: 'employee', designation: 'Frontend Dev' },
              ],
            },
          });
        }
        if (clean.startsWith('projects/team-summary?team_id=1')) {
          return Promise.resolve({
            success: true,
            data: {
              project_id: 10,
              project_name: 'Alpha',
              assigned_budget: 800000,
              used: 200000,
              latest_month: { month: 10, year: 2026, gross_total: 95000 },
            },
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      const res = await getTeamDetail(1);
      expect(res.success).toBe(true);
      const detail = res.data;
      expect(detail.teamName).toBe('Frontend');
      expect(detail.leader).toBe('Amit Shah');
      expect(detail.leaderEmail).toBe('amit@yori.com');
      expect(detail.membersCount).toBe(2);
      expect(detail.members[0].role).toBe('Team Leader');
      expect(detail.members[1].role).toBe('employee');
      expect(detail.latestMonthLabel).toBe('Oct 2026');
      expect(detail.monthlyPayroll).toBe(95000);
      expect(detail.teamSpend).toBe(200000);
      expect(detail.projectBudget).toBe(800000);
      expect(detail.projectTeamCount).toBe(2);
    });

    it('getTeamDetail gracefully handles a team with no project', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint) => {
        const clean = endpoint.replace(/^\/+/, '');
        if (clean === 'admin/organization') {
          return Promise.resolve({
            success: true,
            data: {
              teams: [
                { id: 2, name: 'Mobile', project_id: null, project: null, leader_id: null, leader: null },
              ],
              projects: [],
            },
          });
        }
        if (clean.startsWith('admin/people?team_id=2')) {
          return Promise.resolve({
            success: true,
            data: { people: [] },
          });
        }
        if (clean.startsWith('projects/team-summary?team_id=2')) {
          return Promise.resolve({
            success: true,
            data: { project_id: null, project_name: null, assigned_budget: 0, used: 0 },
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      const res = await getTeamDetail(2);
      expect(res.success).toBe(true);
      const detail = res.data;
      expect(detail.teamName).toBe('Mobile');
      expect(detail.project).toBeNull();
      expect(detail.projectBudget).toBe(0);
      expect(detail.teamSpend).toBe(0);
      expect(detail.projectTeamCount).toBe(0);
    });
  });

  describe('3. UI Page Behaviors', () => {
    it('Organization: clicking Fix on leader gap opens Assign Leader modal', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint) => {
        const clean = endpoint.replace(/^\/+/, '');
        if (clean === 'admin/organization') {
          return Promise.resolve({
            success: true,
            data: {
              kpis: { departmentsCount: 1, teamsCount: 1, projectsCount: 0, gapsCount: 1 },
              departments: [{ id: 1, name: 'Engineering', head_id: 1, head: 'Rahul', active_headcount: 3 }],
              teams: [{ id: 1, name: 'Frontend', project_id: null, project: null, leader_id: null, leader: null, has_leader: false, active_member_count: 2 }],
              projects: [],
            },
          });
        }
        if (clean.startsWith('admin/people')) {
          return Promise.resolve({
            success: true,
            data: { people: [] },
          });
        }
        if (clean === 'admin/summary') {
          return Promise.resolve({ success: true, data: { budget_vs_actual: [] } });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <AdminOrganization />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Organization Hierarchy')).toBeTruthy();
      });

      const fixButton = screen.getByRole('button', { name: /^Fix$/i });
      fireEvent.click(fixButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeTruthy();
      });
      expect(screen.getByText('Assign Leader - Frontend')).toBeTruthy();
    });

    it('People: reset password modal validates min 8 chars before submission', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint) => {
        const clean = endpoint.replace(/^\/+/, '');
        if (clean === 'admin/organization') {
          return Promise.resolve({ success: true, data: { teams: [], departments: [] } });
        }
        if (clean.startsWith('admin/people')) {
          return Promise.resolve({
            success: true,
            data: {
              people: [
                {
                  employee_id: 5,
                  full_name: 'Test Contributor',
                  email: 'test@yori.com',
                  role: 'employee',
                  employment_status: 'active',
                  is_admin: false,
                },
              ],
              pagination: { total: 1, page: 1, limit: 25, totalPages: 1 },
            },
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter>
          <AdminPeople />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Test Contributor')).toBeTruthy();
      });

      const resetBtn = screen.getByRole('button', { name: /Reset Pass/i });
      fireEvent.click(resetBtn);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeTruthy();
      });

      // Type 4 characters
      const passInput = screen.getByPlaceholderText(/Minimum 8 characters/i);
      fireEvent.change(passInput, { target: { value: '1234' } });

      const submitBtn = screen.getByRole('button', { name: /^Reset Password$/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText(/Password must be at least 8 characters/i)).toBeTruthy();
      });
    });

    it('TeamDetail: renders friendly Not Found state when team does not exist', async () => {
      vi.mocked(apiFetch).mockImplementation((endpoint) => {
        const clean = endpoint.replace(/^\/+/, '');
        if (clean === 'admin/organization') {
          return Promise.resolve({
            success: true,
            data: { teams: [], projects: [] },
          });
        }
        return Promise.resolve({ success: true, data: {} });
      });

      render(
        <MemoryRouter initialEntries={['/admin/team/999']}>
          <Routes>
            <Route path="/admin/team/:teamId" element={<AdminTeamDetail />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Team Not Found')).toBeTruthy();
      });
      expect(screen.getByText(/Return to Organization/i)).toBeTruthy();
    });
  });
});
