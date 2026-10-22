import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getTeamDetail } from './adminApi';
import { formatINR, formatCompactINR } from '../../utils/formatters';
import Button from '../../components/admin/ui/Button';
import Chip from '../../components/admin/ui/Chip';
import Card from '../../components/admin/ui/Card';
import PageHeader from '../../components/admin/ui/PageHeader';

export default function AdminTeamDetail() {
  const { teamId } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [team, setTeam] = useState(null);

  const fetchDetail = useCallback(async () => {
    if (!teamId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const res = await getTeamDetail(teamId);
      if (res && res.success && res.data) {
        setTeam(res.data);
      } else {
        setTeam(null);
      }
    } catch (err) {
      console.error('Failed to load team details:', err);
      let errMsg = 'Could not load team detail';
      if (err && err.message) {
        errMsg = err.message;
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-6 w-36 bg-[#E8DCC4]/50 rounded animate-pulse" />
        <div className="h-14 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
          <div className="h-28 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
        <div className="h-96 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-xs">
        <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
        <Button onClick={fetchDetail} variant="primary">
          Retry
        </Button>
      </div>
    );
  }

  if (!team) {
    return (
      <div className="p-12 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-md mx-auto mt-12 shadow-xs space-y-3">
        <div className="w-12 h-12 rounded-full bg-[#FBEADB] text-[#B4531C] flex items-center justify-center mx-auto">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h3 className="text-lg font-bold text-[#1F2933]">Team Not Found</h3>
        <p className="text-sm text-[#5B6470]">
          The requested team record could not be identified in the organization directory.
        </p>
        <div className="pt-2">
          <Link
            to="/admin/organization"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B4531C] hover:underline"
          >
            ← Return to Organization
          </Link>
        </div>
      </div>
    );
  }

  let projectSubtitle = 'No project linked';
  if (team.project) {
    projectSubtitle = 'Initiative: ' + team.project;
  }

  let payrollCardTitle = 'Monthly payroll (gross)';
  if (team.latestMonthLabel && team.latestMonthLabel !== 'N/A') {
    payrollCardTitle = team.latestMonthLabel + ' payroll (gross)';
  }

  let spendSubtext = 'No project linked';
  let budgetPct = 0;
  if (team.project && team.projectBudget > 0) {
    budgetPct = Math.round((team.teamSpend / team.projectBudget) * 100);
    spendSubtext = 'Project budget ' + formatCompactINR(team.projectBudget);
    if (team.projectTeamCount > 1) {
      spendSubtext = spendSubtext + ' (shared with other teams)';
    }
  }

  let budgetBarColor = 'bg-[#B4531C]';
  if (budgetPct >= 70) {
    budgetBarColor = 'bg-[#C62828]';
  }

  let leaderEmailText = 'No email configured';
  if (team.leaderEmail) {
    leaderEmailText = team.leaderEmail;
  }

  let barWidthStyle = '0%';
  if (team.projectBudget > 0) {
    barWidthStyle = Math.min(budgetPct, 100) + '%';
  }

  return (
    <div className="space-y-6">
      {/* Back Link to Organization */}
      <div>
        <Link
          to="/admin/organization"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B4531C] hover:text-[#974214] transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Organization
        </Link>
      </div>

      <PageHeader
        title={team.teamName}
        subtitle={projectSubtitle}
        badge={<Chip variant="peach">Active Squad</Chip>}
      />

      {/* 4 KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Team Leader */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px]">
          <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
            Team Leader
          </span>
          <div className="text-xl font-bold text-[#1F2933] mt-2 truncate">
            {team.leader}
          </div>
          <span className="text-xs text-[#5B6470] mt-1 truncate">
            {leaderEmailText}
          </span>
        </div>

        {/* 2. Members */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px]">
          <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
            Members
          </span>
          <div className="text-3xl font-bold text-[#1F2933] mt-2">
            {team.membersCount}
          </div>
          <span className="text-xs text-[#5B6470] mt-1">Full-time personnel</span>
        </div>

        {/* 3. Monthly payroll (gross) */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px]">
          <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
            {payrollCardTitle}
          </span>
          <div className="text-2xl font-bold text-[#B4531C] mt-2">
            {formatINR(team.monthlyPayroll || 0)}
          </div>
          <span className="text-xs text-[#5B6470] mt-1">Gross salary allocation</span>
        </div>

        {/* 4. Team spend to date */}
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[110px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
              Team spend to date
            </span>
            {team.projectBudget > 0 && (
              <span className="text-xs font-bold text-[#1F2933]">{budgetPct}%</span>
            )}
          </div>
          <div className="text-xl font-bold text-[#1F2933] mt-1">
            {formatCompactINR(team.teamSpend || 0)}
          </div>
          <span className="text-xs text-[#5B6470] mt-1 truncate">
            {spendSubtext}
          </span>
          <div className="h-1.5 w-full bg-[#FBEADB] rounded-full overflow-hidden mt-2">
            <div
              className={'h-full rounded-full transition-all duration-500 ' + budgetBarColor}
              style={{ width: barWidthStyle }}
            />
          </div>
        </div>
      </div>

      {/* MEMBERS TABLE */}
      <Card
        title="Team Members Directory"
        subtitle="Individual contributors assigned to this operational squad"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E8DCC4] text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Designation</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC4]">
              {team.members.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#5B6470]">
                    No members currently assigned to this team.
                  </td>
                </tr>
              )}
              {team.members.map((m) => {
                let statusVariant = 'green';
                let statusText = 'Active';
                if (m.status && m.status.toLowerCase() === 'inactive') {
                  statusVariant = 'red';
                  statusText = 'Inactive';
                } else if (m.status && m.status.toLowerCase() === 'on-leave') {
                  statusVariant = 'amber';
                  statusText = 'On-leave';
                }

                let roleVariant = 'gray';
                if (m.role === 'Team Leader') {
                  roleVariant = 'peach';
                }

                let desig = '-';
                if (m.designation) {
                  desig = m.designation;
                }

                return (
                  <tr key={m.id} className="hover:bg-[#FBF5E6]/40 transition-colors">
                    <td className="py-3 px-4 font-bold text-[#1F2933]">
                      {m.name}
                    </td>
                    <td className="py-3 px-4">
                      <Chip variant={roleVariant}>{m.role}</Chip>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5B6470]">
                      {desig}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Chip variant={statusVariant}>{statusText}</Chip>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
