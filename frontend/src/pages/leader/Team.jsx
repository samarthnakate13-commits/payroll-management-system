import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../api';
import { formatDate } from '../../utils/formatters';

function getInitials(name) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export default function Team() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiFetch('/employees');
      setEmployees(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to load team:', err);
      setError(err.message || 'Could not load team members');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header */}
      <div>
        <h1 className="text-3xl font-bold text-[#1F2933] tracking-tight">
          Team Members
        </h1>
        <p className="text-sm text-[#5B6470] mt-1 font-normal">
          Direct colleagues and personnel within your team
        </p>
      </div>

      {/* 2. Content */}
      {loading ? (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-8 space-y-4 shadow-xs">
          <div className="h-10 bg-[#FBF5E6] rounded-xl animate-skeleton" />
          <div className="h-10 bg-[#FBF5E6] rounded-xl animate-skeleton" />
          <div className="h-10 bg-[#FBF5E6] rounded-xl animate-skeleton" />
        </div>
      ) : error ? (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-8 text-center text-[#C62828] shadow-xs">
          <p className="font-semibold">{error}</p>
          <button
            onClick={fetchEmployees}
            className="mt-3 px-4 py-2 bg-[#B4531C] text-white text-xs font-semibold rounded-xl"
          >
            Retry
          </button>
        </div>
      ) : employees.length === 0 ? (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-12 text-center text-[#5B6470] shadow-xs">
          No team members found.
        </div>
      ) : (
        <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FBF5E6] border-b border-[#E8DCC4] text-[11px] font-semibold text-[#5B6470] uppercase tracking-wider">
                  <th className="py-3.5 px-4">Name</th>
                  <th className="py-3.5 px-3">Designation</th>
                  <th className="py-3.5 px-3">Department</th>
                  <th className="py-3.5 px-3">Contact</th>
                  <th className="py-3.5 px-3">Joined</th>
                  <th className="py-3.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCC4]/60 text-sm">
                {employees.map((emp) => {
                  const isActive = emp.employment_status === 'active';
                  return (
                    <tr
                      key={emp.employee_id}
                      className="hover:bg-[#FBF5E6]/40 transition-colors"
                    >
                      {/* Name */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-[#FBEADB] text-[#B4531C] font-semibold text-xs flex items-center justify-center flex-shrink-0">
                            {getInitials(emp.full_name)}
                          </div>
                          <span className="font-bold text-[#1F2933]">
                            {emp.full_name}
                          </span>
                        </div>
                      </td>

                      {/* Designation */}
                      <td className="py-3.5 px-3 text-[#1F2933]">
                        {emp.designation || '—'}
                      </td>

                      {/* Department */}
                      <td className="py-3.5 px-3 text-[#5B6470]">
                        {emp.department_name || '—'}
                      </td>

                      {/* Contact */}
                      <td className="py-3.5 px-3 text-[#5B6470]">
                        {emp.contact_number || '—'}
                      </td>

                      {/* Joined */}
                      <td className="py-3.5 px-3 text-[#5B6470]">
                        {emp.date_of_joining ? formatDate(emp.date_of_joining) : '—'}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-right">
                        <span
                          className={`inline-block px-2.5 py-1 text-xs font-semibold rounded-full capitalize ${
                            isActive
                              ? 'bg-[#DDF0DF] border border-[#2E7D32] text-[#2E7D32]'
                              : 'bg-[#F1F3F5] border border-[#D0D7DE] text-[#5B6470]'
                          }`}
                        >
                          {emp.employment_status || 'Active'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
