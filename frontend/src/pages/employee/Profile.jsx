import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../api';
import { formatDate } from '../../utils/formatters';

export default function Profile() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [profile, setProfile] = useState(null);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiFetch('/employees/me');
      setProfile(res.data);
    } catch (err) {
      console.error('Failed to load profile:', err);
      setError(err.message || 'Could not load employee profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-48 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
        <div className="h-96 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-sm">
        <p className="text-base text-[#B71C1C] font-medium mb-4">{error}</p>
        <button
          onClick={fetchProfile}
          className="px-5 py-2.5 bg-[#B4531C] hover:bg-[#9A4213] text-white font-medium rounded-xl transition-colors duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-7 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-[#1F2933] tracking-tight">
          Profile
        </h1>
        <p className="text-sm text-[#5B6470] mt-1 font-normal">
          Your employee details
        </p>
      </div>

      {/* Profile Card */}
      <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-7 max-w-3xl shadow-sm">
        <div className="flex items-center gap-4 pb-6 border-b border-[#E8DCC4]">
          <div className="w-16 h-16 rounded-2xl bg-[#FDE8D7] text-[#B4531C] flex items-center justify-center text-xl font-bold">
            {profile?.full_name ? profile.full_name.charAt(0) : 'U'}
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#1F2933]">
              {profile?.full_name}
            </h2>
            <p className="text-xs text-[#5B6470] mt-0.5">
              {profile?.designation || 'Employee'} · {profile?.department_name || 'Engineering'}
            </p>
          </div>
        </div>

        {/* Read-only Profile Fields Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-6 gap-x-8 pt-6">
          {/* Email */}
          <div>
            <span className="block text-xs font-medium text-[#5B6470]">Email Address</span>
            <span className="block text-sm font-semibold text-[#1F2933] mt-1">
              {profile?.email}
            </span>
          </div>

          {/* Role */}
          <div>
            <span className="block text-xs font-medium text-[#5B6470]">Role</span>
            <span className="inline-block mt-1 px-3 py-1 rounded-full text-xs font-semibold bg-[#FDE8D7] text-[#7C2D12] border border-[#B4531C]/40 capitalize">
              {profile?.role}
            </span>
          </div>

          {/* Team */}
          <div>
            <span className="block text-xs font-medium text-[#5B6470]">Team</span>
            <span className="block text-sm font-semibold text-[#1F2933] mt-1">
              {profile?.team_name || '—'}
            </span>
          </div>

          {/* Department */}
          <div>
            <span className="block text-xs font-medium text-[#5B6470]">Department</span>
            <span className="block text-sm font-semibold text-[#1F2933] mt-1">
              {profile?.department_name || '—'}
            </span>
          </div>

          {/* Date of Joining */}
          <div>
            <span className="block text-xs font-medium text-[#5B6470]">Date of Joining</span>
            <span className="block text-sm font-semibold text-[#1F2933] mt-1">
              {formatDate(profile?.date_of_joining) || '—'}
            </span>
          </div>

          {/* Employment Status */}
          <div>
            <span className="block text-xs font-medium text-[#5B6470]">Employment Status</span>
            <span className="inline-block mt-1 px-3 py-1 rounded-full text-xs font-semibold bg-[#DDF0DF] text-[#1B5E20] border border-[#2E7D32]/30 capitalize">
              {profile?.employment_status || 'Active'}
            </span>
          </div>

          {/* Designation */}
          {profile?.designation && (
            <div>
              <span className="block text-xs font-medium text-[#5B6470]">Designation</span>
              <span className="block text-sm font-semibold text-[#1F2933] mt-1">
                {profile.designation}
              </span>
            </div>
          )}

          {/* Contact Number */}
          {profile?.contact_number && (
            <div>
              <span className="block text-xs font-medium text-[#5B6470]">Contact Number</span>
              <span className="block text-sm font-semibold text-[#1F2933] mt-1">
                {profile.contact_number}
              </span>
            </div>
          )}

          {/* Masked Bank Account */}
          <div className="sm:col-span-2 pt-2 border-t border-[#E8DCC4]">
            <span className="block text-xs font-medium text-[#5B6470]">Bank Account</span>
            <span className="block text-sm font-mono font-semibold text-[#1F2933] mt-1">
              {profile?.bank_account_masked || '—'}
            </span>
            <span className="block text-[11px] text-[#5B6470] mt-0.5">
              Account numbers are masked for your security.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
