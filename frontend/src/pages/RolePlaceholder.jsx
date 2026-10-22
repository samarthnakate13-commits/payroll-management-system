import React from 'react';
import { useAuth } from '../AuthContext';

export default function RolePlaceholder({ roleName }) {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl text-center space-y-6">
        <div className="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 text-sm font-semibold tracking-wide uppercase">
          Portal: {roleName}
        </div>

        <div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight mb-2">
            {roleName} Dashboard
          </h1>
          <p className="text-sm text-slate-400">
            This is the authorized placeholder route for role: <span className="font-semibold text-slate-200">{roleName}</span>
          </p>
        </div>

        <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 text-left font-mono text-xs space-y-1.5 text-slate-300">
          <div><span className="text-slate-500">user_id:</span> {user?.user_id}</div>
          <div><span className="text-slate-500">employee_id:</span> {user?.employee_id}</div>
          <div><span className="text-slate-500">role:</span> <span className="text-emerald-400 font-semibold">{user?.role}</span></div>
        </div>

        <div>
          <button
            id="logout-btn"
            onClick={logout}
            className="w-full sm:w-auto px-6 py-2.5 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white font-medium rounded-lg text-sm shadow-md transition duration-150 cursor-pointer"
          >
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}
