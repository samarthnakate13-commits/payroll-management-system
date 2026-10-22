import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  getOrganizationData,
  addDepartment,
  updateDepartmentHead,
  addTeam,
  addProject,
  assignLeader,
  linkProject,
  getPeople,
} from './adminApi';
import { formatCompactINR } from '../../utils/formatters';
import Button from '../../components/admin/ui/Button';
import Chip from '../../components/admin/ui/Chip';
import Card from '../../components/admin/ui/Card';
import PageHeader from '../../components/admin/ui/PageHeader';
import Modal from '../../components/admin/ui/Modal';
import Toast from '../../components/admin/ui/Toast';

export default function AdminOrganization() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [activePeople, setActivePeople] = useState([]);

  // Modals
  const [isAddDeptOpen, setIsAddDeptOpen] = useState(false);
  const [isAddTeamOpen, setIsAddTeamOpen] = useState(false);
  const [isAddProjectOpen, setIsAddProjectOpen] = useState(false);
  const [assignLeaderTeam, setAssignLeaderTeam] = useState(null);
  const [teamLeadersList, setTeamLeadersList] = useState([]);
  const [loadingLeaders, setLoadingLeaders] = useState(false);
  const [linkProjectTeam, setLinkProjectTeam] = useState(null);
  const [setHeadDept, setSetHeadDept] = useState(null);

  // Form states
  const [deptName, setDeptName] = useState('');
  const [deptHeadId, setDeptHeadId] = useState('');
  const [newHeadId, setNewHeadId] = useState('');
  const [teamName, setTeamName] = useState('');
  const [teamProjectId, setTeamProjectId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [projectBudget, setProjectBudget] = useState('');
  const [newLeaderId, setNewLeaderId] = useState('');
  const [newProjectId, setNewProjectId] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const fetchOrg = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [orgRes, peopleRes] = await Promise.all([
        getOrganizationData(),
        getPeople({ status: 'active', limit: 100 }),
      ]);
      if (orgRes && orgRes.data) {
        setData(orgRes.data);
      }
      if (peopleRes && peopleRes.data && peopleRes.data.people) {
        const nonAdminActive = [];
        let pIdx = 0;
        const allP = peopleRes.data.people;
        while (pIdx < allP.length) {
          const person = allP[pIdx];
          if (!person.isProtected) {
            nonAdminActive.push(person);
          }
          pIdx += 1;
        }
        setActivePeople(nonAdminActive);
      }
    } catch (err) {
      console.error('Failed to load organization:', err);
      let errMsg = 'Could not load organization data';
      if (err && err.message) {
        errMsg = err.message;
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrg();
  }, [fetchOrg]);

  // When assignLeaderTeam opens, load eligible active leaders in that team
  useEffect(() => {
    if (!assignLeaderTeam) {
      setTeamLeadersList([]);
      setNewLeaderId('');
      return;
    }
    let isCancelled = false;
    async function loadLeaders() {
      setLoadingLeaders(true);
      try {
        const res = await getPeople({
          team_id: assignLeaderTeam.id,
          role: 'leader',
          status: 'active',
          limit: 100,
        });
        if (!isCancelled) {
          let list = [];
          if (res && res.data && res.data.people) {
            list = res.data.people;
          }
          setTeamLeadersList(list);
          if (assignLeaderTeam.leader_id) {
            setNewLeaderId(String(assignLeaderTeam.leader_id));
          } else {
            setNewLeaderId('');
          }
        }
      } catch (e) {
        if (!isCancelled) {
          setTeamLeadersList([]);
        }
      } finally {
        if (!isCancelled) {
          setLoadingLeaders(false);
        }
      }
    }
    loadLeaders();
    return () => {
      isCancelled = true;
    };
  }, [assignLeaderTeam]);

  const handleCreateDept = async (e) => {
    e.preventDefault();
    if (!deptName) {
      return;
    }
    try {
      setIsSubmitting(true);
      let headVal = null;
      if (deptHeadId) {
        headVal = deptHeadId;
      }
      await addDepartment(deptName.trim(), headVal);
      setToastMessage('Department created successfully');
      setIsAddDeptOpen(false);
      setDeptName('');
      setDeptHeadId('');
      await fetchOrg();
    } catch (err) {
      console.error(err);
      let msg = 'Failed to create department';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetDepartmentHead = async (e) => {
    e.preventDefault();
    if (!setHeadDept) {
      return;
    }
    try {
      setIsSubmitting(true);
      let headVal = null;
      if (newHeadId) {
        headVal = newHeadId;
      }
      await updateDepartmentHead(setHeadDept.id, headVal);
      setToastMessage('Department head updated');
      setSetHeadDept(null);
      setNewHeadId('');
      await fetchOrg();
    } catch (err) {
      console.error(err);
      let msg = 'Failed to update department head';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    if (!teamName) {
      return;
    }
    try {
      setIsSubmitting(true);
      let projVal = null;
      if (teamProjectId) {
        projVal = teamProjectId;
      }
      await addTeam(teamName.trim(), projVal);
      setToastMessage('Team created successfully');
      setIsAddTeamOpen(false);
      setTeamName('');
      setTeamProjectId('');
      await fetchOrg();
    } catch (err) {
      console.error(err);
      let msg = 'Failed to create team';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!projectName || !projectBudget) {
      return;
    }
    try {
      setIsSubmitting(true);
      const budgetNum = parseFloat(projectBudget);
      await addProject(projectName.trim(), budgetNum);
      setToastMessage('Project created successfully');
      setIsAddProjectOpen(false);
      setProjectName('');
      setProjectBudget('');
      await fetchOrg();
    } catch (err) {
      console.error(err);
      let msg = 'Failed to create project';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssignLeader = async (e) => {
    e.preventDefault();
    if (!assignLeaderTeam) {
      return;
    }
    try {
      setIsSubmitting(true);
      let leadVal = null;
      if (newLeaderId) {
        leadVal = newLeaderId;
      }
      await assignLeader(assignLeaderTeam.id, leadVal);
      setToastMessage('Team leader updated for ' + assignLeaderTeam.name);
      setAssignLeaderTeam(null);
      setNewLeaderId('');
      await fetchOrg();
    } catch (err) {
      console.error(err);
      let msg = 'Failed to assign leader';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLinkProject = async (e) => {
    e.preventDefault();
    if (!linkProjectTeam) {
      return;
    }
    try {
      setIsSubmitting(true);
      let projVal = null;
      if (newProjectId) {
        projVal = newProjectId;
      }
      await linkProject(linkProjectTeam.id, projVal);
      setToastMessage('Project linked to ' + linkProjectTeam.name);
      setLinkProjectTeam(null);
      setNewProjectId('');
      await fetchOrg();
    } catch (err) {
      console.error(err);
      let msg = 'Failed to link project';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-14 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="h-80 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-80 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-80 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-xs">
        <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
        <Button onClick={fetchOrg} variant="primary">
          Retry
        </Button>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const { kpis, departments, teams, projects, needsAttention, projectMap } = data;

  let assignLeaderTitle = '';
  if (assignLeaderTeam) {
    assignLeaderTitle = 'Assign Leader - ' + assignLeaderTeam.name;
  }

  let linkProjectTitle = '';
  if (linkProjectTeam) {
    linkProjectTitle = 'Link Project - ' + linkProjectTeam.name;
  }

  let setHeadTitle = '';
  if (setHeadDept) {
    setHeadTitle = 'Set Department Head - ' + setHeadDept.name;
  }

  let needsAttentionContent = null;
  if (!needsAttention || needsAttention.length === 0) {
    needsAttentionContent = (
      <div className="py-2">
        <p className="text-sm text-[#5B6470]">
          All clear. Nothing needs attention right now.
        </p>
      </div>
    );
  } else {
    needsAttentionContent = (
      <div className="space-y-3 mt-1">
        {needsAttention.map((item) => (
          <div
            key={item.id}
            className="p-3.5 rounded-xl bg-[#FFF8F8] border border-[#C62828]/20 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#FBE0DD] text-[#C62828] flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div>
                <h5 className="text-xs font-bold text-[#1F2933]">
                  {item.issue}
                </h5>
                <span className="text-[11px] text-[#5B6470]">
                  Target entity: {item.target}
                </span>
              </div>
            </div>

            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (item.type === 'leader') {
                  let targetTeam = null;
                  let tIdx = 0;
                  while (tIdx < teams.length) {
                    if (teams[tIdx].id === item.target_id) {
                      targetTeam = teams[tIdx];
                    }
                    tIdx += 1;
                  }
                  if (targetTeam) {
                    setAssignLeaderTeam(targetTeam);
                  }
                } else if (item.type === 'department') {
                  let targetDept = null;
                  let dIdx = 0;
                  while (dIdx < departments.length) {
                    if (departments[dIdx].id === item.target_id) {
                      targetDept = departments[dIdx];
                    }
                    dIdx += 1;
                  }
                  if (targetDept) {
                    let curHeadId = '';
                    if (targetDept.head_id) {
                      curHeadId = String(targetDept.head_id);
                    }
                    setNewHeadId(curHeadId);
                    setSetHeadDept(targetDept);
                  }
                }
              }}
            >
              Fix
            </Button>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organization Hierarchy"
        subtitle="Department structures, operational teams, and budget assignments"
      />

      {/* 1. 4 KPI CARDS - From kpis */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px]">
          <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
            Departments
          </span>
          <div className="text-3xl font-bold text-[#1F2933] mt-2">
            {kpis.departmentsCount}
          </div>
          <span className="text-xs text-[#5B6470] mt-1">Core operational divisions</span>
        </div>

        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px]">
          <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
            Active Teams
          </span>
          <div className="text-3xl font-bold text-[#1F2933] mt-2">
            {kpis.teamsCount}
          </div>
          <span className="text-xs text-[#5B6470] mt-1">Squads delivering initiatives</span>
        </div>

        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px]">
          <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
            Projects
          </span>
          <div className="text-3xl font-bold text-[#1F2933] mt-2">
            {kpis.projectsCount}
          </div>
          <span className="text-xs text-[#5B6470] mt-1">Funded strategic initiatives</span>
        </div>

        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
              Gaps to Fix
            </span>
            <Chip variant="amber" className="h-5 text-[10px]">Actionable</Chip>
          </div>
          <div className="text-3xl font-bold text-[#B7791F] mt-2">
            {kpis.gapsCount}
          </div>
          <span className="text-xs text-[#5B6470] mt-1">Missing leaders or heads</span>
        </div>
      </div>

      {/* 2. THREE CARDS: DEPARTMENTS, TEAMS, PROJECTS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {/* Departments card */}
        <Card
          title="Departments"
          subtitle="Division headcounts and directors"
          actions={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setDeptName('');
                setDeptHeadId('');
                setIsAddDeptOpen(true);
              }}
            >
              + Add
            </Button>
          }
          className="h-full"
        >
          <div className="space-y-3 mt-1">
            {departments.map((dept) => {
              let headNode = null;
              if (dept.head) {
                headNode = (
                  <span className="text-xs font-semibold text-[#1F2933]">
                    {dept.head}
                  </span>
                );
              } else {
                headNode = (
                  <Chip variant="amber" className="h-5 text-[10px]">
                    No head
                  </Chip>
                );
              }

              return (
                <div
                  key={dept.id}
                  className="p-3 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4] space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-[#1F2933]">
                        {dept.name}
                      </h4>
                      <span className="text-xs text-[#5B6470]">
                        {dept.headcount} members
                      </span>
                    </div>
                    <div>{headNode}</div>
                  </div>
                  <div className="flex items-center justify-end pt-1 border-t border-[#E8DCC4]/50">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        let curHeadId = '';
                        if (dept.head_id) {
                          curHeadId = String(dept.head_id);
                        }
                        setNewHeadId(curHeadId);
                        setSetHeadDept(dept);
                      }}
                    >
                      Set head
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Teams card */}
        <Card
          title="Teams"
          subtitle="Operational squads and leaders"
          actions={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setTeamName('');
                setTeamProjectId('');
                setIsAddTeamOpen(true);
              }}
            >
              + Add
            </Button>
          }
          className="h-full"
        >
          <div className="space-y-3 mt-1">
            {teams.map((tm) => {
              let leaderNode = null;
              if (tm.leader) {
                leaderNode = (
                  <span className="text-xs font-bold text-[#1F2933]">
                    {tm.leader}
                  </span>
                );
              } else {
                leaderNode = (
                  <Chip variant="red" className="h-5 text-[10px]">
                    No leader
                  </Chip>
                );
              }

              let projectLabel = 'Unassigned';
              if (tm.project) {
                projectLabel = tm.project;
              }

              return (
                <div
                  key={tm.id}
                  className="p-3 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={'/admin/team/' + tm.id}
                        className="text-sm font-bold text-[#1F2933] hover:text-[#B4531C] hover:underline transition-colors block"
                      >
                        {tm.name}
                      </Link>
                      <p className="text-xs text-[#5B6470]">
                        Project: {projectLabel} • {tm.membersCount} members
                      </p>
                    </div>
                    <div>{leaderNode}</div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#E8DCC4]/50">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setAssignLeaderTeam(tm)}
                    >
                      Assign leader
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        let curPId = '';
                        if (tm.project_id) {
                          curPId = String(tm.project_id);
                        }
                        setNewProjectId(curPId);
                        setLinkProjectTeam(tm);
                      }}
                    >
                      Link to project
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Projects card */}
        <Card
          title="Projects"
          subtitle="Capital allocations and assigned squads"
          actions={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setProjectName('');
                setProjectBudget('');
                setIsAddProjectOpen(true);
              }}
            >
              + Add
            </Button>
          }
          className="h-full"
        >
          <div className="space-y-3 mt-1">
            {projects.map((proj) => {
              let barColor = 'bg-[#B4531C]';
              if (proj.usedPct >= 70) {
                barColor = 'bg-[#C62828]';
              }

              let teamsList = 'Unassigned';
              if (proj.teams && proj.teams.length > 0) {
                teamsList = proj.teams.join(', ');
              }

              return (
                <div
                  key={proj.id}
                  className="p-3 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#1F2933]">
                        {proj.name}
                      </h4>
                      <span className="text-xs text-[#5B6470]">
                        Teams: {teamsList}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-[#1F2933]">
                      {formatCompactINR(proj.budget)}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#5B6470]">
                        Used: {formatCompactINR(proj.used)}
                      </span>
                      <span className="font-semibold text-[#1F2933]">
                        {proj.usedPct}%
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#FBEADB] rounded-full overflow-hidden">
                      <div
                        className={'h-full rounded-full transition-all duration-500 ' + barColor}
                        style={{ width: proj.usedPct + '%' }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* 3. ROW: NEEDS ATTENTION + PROJECT TO TEAM MAP */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Needs attention card */}
        <Card
          title="Needs Attention"
          subtitle="Governance gaps requiring administrative resolution"
          className="h-full"
        >
          {needsAttentionContent}
        </Card>

        {/* Project to team map card */}
        <Card
          title="Project to Team Map"
          subtitle="Delivery alignment breakdown"
          className="h-full"
        >
          <div className="space-y-3 mt-1">
            {projectMap.map((mapping) => (
              <div
                key={mapping.project}
                className="p-3.5 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4] flex items-center justify-between gap-3"
              >
                <div>
                  <h5 className="text-sm font-bold text-[#1F2933]">
                    {mapping.project}
                  </h5>
                  <span className="text-xs text-[#5B6470]">
                    Direct deliverable
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {mapping.teams.map((t) => (
                    <Chip key={t} variant="peach">
                      {t}
                    </Chip>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Modal: Add Department */}
      <Modal
        isOpen={isAddDeptOpen}
        onClose={() => setIsAddDeptOpen(false)}
        title="Add Department"
        subtitle="Establish a new administrative business unit"
      >
        <form onSubmit={handleCreateDept} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Department Name *
            </label>
            <input
              type="text"
              required
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="e.g. Legal & Compliance"
              className="w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Department Head (Optional)
            </label>
            <select
              value={deptHeadId}
              onChange={(e) => setDeptHeadId(e.target.value)}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="">No head</option>
              {activePeople.map((p) => {
                let lbl = p.name;
                if (p.designation) {
                  lbl = p.name + ' (' + p.designation + ')';
                }
                return (
                  <option key={p.id} value={p.id}>
                    {lbl}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setIsAddDeptOpen(false)}
            >
              Cancel
            </Button>
            <Button size="md" variant="primary" type="submit" disabled={isSubmitting}>
              Save Department
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Set Department Head */}
      <Modal
        isOpen={Boolean(setHeadDept)}
        onClose={() => setSetHeadDept(null)}
        title={setHeadTitle}
        subtitle="Select a designated head for this department"
      >
        <form onSubmit={handleSetDepartmentHead} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Department Head
            </label>
            <select
              value={newHeadId}
              onChange={(e) => setNewHeadId(e.target.value)}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="">No head</option>
              {activePeople.map((p) => {
                let lbl = p.name;
                if (p.designation) {
                  lbl = p.name + ' (' + p.designation + ')';
                }
                return (
                  <option key={p.id} value={p.id}>
                    {lbl}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setSetHeadDept(null)}
            >
              Cancel
            </Button>
            <Button size="md" variant="primary" type="submit" disabled={isSubmitting}>
              Save Head
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Team */}
      <Modal
        isOpen={isAddTeamOpen}
        onClose={() => setIsAddTeamOpen(false)}
        title="Add Team"
        subtitle="Form an active squad for projects"
      >
        <form onSubmit={handleCreateTeam} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Team Name *
            </label>
            <input
              type="text"
              required
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="e.g. Team Delta"
              className="w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Assigned Project (Optional)
            </label>
            <select
              value={teamProjectId}
              onChange={(e) => setTeamProjectId(e.target.value)}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="">No project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setIsAddTeamOpen(false)}
            >
              Cancel
            </Button>
            <Button size="md" variant="primary" type="submit" disabled={isSubmitting}>
              Save Team
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Project */}
      <Modal
        isOpen={isAddProjectOpen}
        onClose={() => setIsAddProjectOpen(false)}
        title="Add Project"
        subtitle="Create funded strategic initiative"
      >
        <form onSubmit={handleCreateProject} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Project Name *
            </label>
            <input
              type="text"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Mobile App v2"
              className="w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Assigned Budget (INR) *
            </label>
            <input
              type="number"
              required
              value={projectBudget}
              onChange={(e) => setProjectBudget(e.target.value)}
              placeholder="e.g. 2500000"
              className="w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setIsAddProjectOpen(false)}
            >
              Cancel
            </Button>
            <Button size="md" variant="primary" type="submit" disabled={isSubmitting}>
              Save Project
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Assign Leader */}
      <Modal
        isOpen={Boolean(assignLeaderTeam)}
        onClose={() => setAssignLeaderTeam(null)}
        title={assignLeaderTitle}
        subtitle="Designate a team leader from the active leaders in this team"
      >
        <form onSubmit={handleAssignLeader} className="space-y-4">
          {loadingLeaders && (
            <div className="p-3 bg-[#FBF5E6]/60 rounded-xl text-xs text-[#5B6470]">
              Loading eligible team leaders...
            </div>
          )}
          {!loadingLeaders && teamLeadersList.length === 0 && (
            <div className="p-3 bg-[#FFF8F8] border border-[#C62828]/20 rounded-xl text-xs text-[#C62828] font-medium">
              No Leader in this team yet. In People, make someone a Leader and put them in this team.
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Team Leader
            </label>
            <select
              value={newLeaderId}
              onChange={(e) => setNewLeaderId(e.target.value)}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="">No leader</option>
              {teamLeadersList.map((p) => {
                let lbl = p.name;
                if (p.designation) {
                  lbl = p.name + ' (' + p.designation + ')';
                }
                return (
                  <option key={p.id} value={p.id}>
                    {lbl}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setAssignLeaderTeam(null)}
            >
              Cancel
            </Button>
            <Button size="md" variant="primary" type="submit" disabled={isSubmitting}>
              Update Leader
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Link to Project */}
      <Modal
        isOpen={Boolean(linkProjectTeam)}
        onClose={() => setLinkProjectTeam(null)}
        title={linkProjectTitle}
        subtitle="Associate this team with an active initiative"
      >
        <form onSubmit={handleLinkProject} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Project
            </label>
            <select
              value={newProjectId}
              onChange={(e) => setNewProjectId(e.target.value)}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="">No project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setLinkProjectTeam(null)}
            >
              Cancel
            </Button>
            <Button size="md" variant="primary" type="submit" disabled={isSubmitting}>
              Link Project
            </Button>
          </div>
        </form>
      </Modal>

      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
    </div>
  );
}
