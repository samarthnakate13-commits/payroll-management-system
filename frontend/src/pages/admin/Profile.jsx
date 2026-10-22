import React, { useState, useEffect, useCallback } from 'react';
import { getAdminProfile } from './adminApi';
import Card from '../../components/admin/ui/Card';
import Chip from '../../components/admin/ui/Chip';
import Button from '../../components/admin/ui/Button';
import PageHeader from '../../components/admin/ui/PageHeader';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function formatDate(isoStr) {
  if (!isoStr) {
    return 'N/A';
  }
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) {
      return isoStr;
    }
    const day = d.getDate();
    const month = MONTH_NAMES[d.getMonth()];
    const year = d.getFullYear();
    return String(day) + ' ' + month + ' ' + String(year);
  } catch (e) {
    return isoStr;
  }
}

export default function AdminProfile() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [profile, setProfile] = useState(null);

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getAdminProfile();
      if (res && res.data) {
        setProfile(res.data);
      }
    } catch (err) {
      console.error('Failed to load profile:', err);
      let errMsg = 'Could not load admin profile';
      if (err && err.message) {
        errMsg = err.message;
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-14 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        <div className="max-w-2xl">
          <div className="h-80 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Admin Profile"
          subtitle="Primary administrator and organization owner account"
        />
        <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-6 shadow-xs">
          <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
          <Button onClick={fetchProfile} variant="primary">
            Retry
          </Button>
        </div>
      </div>
    );
  }

  let name = 'Admin User';
  if (profile && profile.full_name) {
    name = profile.full_name;
  }

  let email = 'admin@yori.com';
  if (profile && profile.email) {
    email = profile.email;
  }

  let designation = 'Administrator';
  if (profile && profile.designation) {
    designation = profile.designation;
  }

  let joined = 'N/A';
  if (profile && profile.date_of_joining) {
    joined = formatDate(profile.date_of_joining);
  }

  let contact = 'Not provided';
  if (profile && profile.contact_number) {
    contact = profile.contact_number;
  }

  let bankAccount = 'Not provided';
  if (profile && profile.bank_account_masked) {
    bankAccount = profile.bank_account_masked;
  }

  let initialLetter = 'A';
  if (name.length > 0) {
    initialLetter = name.charAt(0);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Profile"
        subtitle="Primary administrator and organization owner account"
      />

      <div className="max-w-2xl">
        <Card title="Account Overview">
          <div className="space-y-5 mt-2">
            <div className="flex items-center gap-4 pb-5 border-b border-[#E8DCC4]">
              <div className="w-16 h-16 rounded-2xl bg-[#2F3A45] text-white flex items-center justify-center font-bold text-2xl shadow-xs">
                {initialLetter}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-[#1F2933]">{name}</h2>
                  <Chip variant="admin">Admin</Chip>
                </div>
                <p className="text-sm text-[#5B6470] mt-0.5">{email}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="p-4 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4]">
                <p className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                  Role
                </p>
                <p className="text-sm font-bold text-[#1F2933] mt-1">
                  Company Owner (Admin)
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4]">
                <p className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                  Designation
                </p>
                <p className="text-sm font-bold text-[#1F2933] mt-1">
                  {designation}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4]">
                <p className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                  Joined Date
                </p>
                <p className="text-sm font-bold text-[#1F2933] mt-1">
                  {joined}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4]">
                <p className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                  Contact Number
                </p>
                <p className="text-sm font-bold text-[#1F2933] mt-1">
                  {contact}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4]">
                <p className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                  Team
                </p>
                <p className="text-sm font-bold text-[#1F2933] mt-1">
                  None (owner)
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4]">
                <p className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                  Payroll
                </p>
                <p className="text-sm font-bold text-[#1F2933] mt-1">
                  Outside employee payroll
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#FBF5E6]/60 border border-[#E8DCC4]">
              <p className="text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
                Bank Account
              </p>
              <p className="text-sm font-bold text-[#1F2933] mt-1 font-mono">
                {bankAccount}
              </p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
