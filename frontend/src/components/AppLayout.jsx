import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';

export function IconDashboard({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

export function IconPayslips({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="16" y2="17" />
    </svg>
  );
}

export function IconLeave({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

export function IconAttendance({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

export function IconTeam({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function IconPayroll({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="1" x2="12" y2="23" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  );
}

export function IconAnomalies({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

export function IconChat({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

export function IconInsight({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3z" />
    </svg>
  );
}

export function IconApprovals({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  );
}

export function IconOrganization({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
      <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
    </svg>
  );
}

export function IconPeople({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function IconAnalytics({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6" y1="20" x2="6" y2="14" />
    </svg>
  );
}

export function IconAuditLog({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <line x1="10" y1="9" x2="8" y2="9" />
    </svg>
  );
}

export function IconProfile({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

export function IconLogout({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

export function IconMenu({ className = 'w-6 h-6' }) {
  return (
    <svg className={className} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  );
}

export function IconClose({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

/**
 * Shared AppLayout component.
 * Supports both Employee (blue/white) and Leader (charcoal/terracotta/cream) themes.
 */
export default function AppLayout({
  theme = 'employee',
  roleCaption = null,
  navItems = [],
  profileTo = '/employee/profile',
}) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isLeader = theme === 'leader';

  const handleLogout = () => {
    logout();
    navigate('/login', { viewTransition: true });
  };

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between select-none">
      {/* Top Header & Navigation */}
      <div>
        {/* Brand */}
        {/* Brand */}
        <div className="h-[84px] px-6 flex items-center justify-between border-b border-[rgba(255,255,255,0.14)]">
          <div>
            <span className="text-[28px] font-bold tracking-tight block text-[#B4531C]">
              Yori
            </span>
            {roleCaption && (
              <span className="text-xs block -mt-1 font-medium text-[#9AA5B1]">
                {roleCaption}
              </span>
            )}
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-[#CBD5E1] hover:bg-white/10 transition-colors"
            aria-label="Close menu"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>

        {/* Nav Items */}
        <nav className="p-3 space-y-1">
          {navItems.map((item, index) => (
            <React.Fragment key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                viewTransition
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between px-4 py-2.5 text-[14px] font-medium transition-colors duration-150 rounded-xl ${
                    isActive
                      ? 'bg-[#B4531C] text-white shadow-xs'
                      : 'text-[#CBD5E1] hover:text-white hover:bg-white/10'
                  }`
                }
              >
                <div className="flex items-center gap-3">
                  {item.icon && <item.icon className="w-5 h-5 flex-shrink-0" />}
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && item.badge !== null && item.badge > 0 && (
                  <span className="inline-flex items-center justify-center text-xs font-bold rounded-full min-w-5 h-5 px-1.5 bg-white text-[#1F2933]">
                    {item.badge}
                  </span>
                )}
              </NavLink>
              {/* Divider between every nav item */}
              {index < navItems.length - 1 && (
                <div className="h-[1px] my-1 mx-2 bg-[rgba(255,255,255,0.14)]" />
              )}
            </React.Fragment>
          ))}
        </nav>
      </div>

      {/* Pinned Bottom Items */}
      <div className="p-3 border-t border-[rgba(255,255,255,0.14)]">
        <NavLink
          to={profileTo}
          viewTransition
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 px-4 py-2.5 text-[14px] font-medium transition-colors duration-150 rounded-xl ${
              isActive
                ? 'bg-[#B4531C] text-white shadow-xs'
                : 'text-[#CBD5E1] hover:text-white hover:bg-white/10'
            }`
          }
        >
          <IconProfile className="w-5 h-5 flex-shrink-0" />
          <span>Profile</span>
        </NavLink>

        <div className="h-[1px] my-1 mx-2 bg-[rgba(255,255,255,0.14)]" />

        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-4 py-2.5 text-[14px] font-medium rounded-xl text-[#CBD5E1] hover:text-[#FBE0DD] hover:bg-white/10 transition-colors duration-150"
        >
          <IconLogout className="w-5 h-5 flex-shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FBF5E6] text-[#1F2933]">
      {/* Mobile Header (<768px) */}
      <div className="md:hidden sticky top-0 z-30 flex items-center justify-between h-16 px-5 border-b bg-[#2F3A45] border-[rgba(255,255,255,0.14)] text-white">
        <div>
          <span className="text-2xl font-bold text-[#B4531C]">
            Yori
          </span>
          {roleCaption && (
            <span className="text-xs ml-2 font-medium text-[#CBD5E1]">
              {roleCaption}
            </span>
          )}
        </div>
        <button
          onClick={() => setMobileOpen(true)}
          className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors"
          aria-label="Open sidebar"
        >
          <IconMenu className="w-6 h-6" />
        </button>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/40 backdrop-blur-xs transition-opacity duration-200"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile Drawer Sidebar */}
      <div
        className={`md:hidden fixed inset-y-0 left-0 z-50 w-[248px] bg-[#2F3A45] border-r border-[rgba(255,255,255,0.14)] transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </div>

      {/* Desktop Fixed Sidebar (>=768px) - FIXED to viewport, only main area scrolls */}
      <aside
        className="hidden md:block fixed top-0 left-0 bottom-0 w-[248px] h-screen bg-[#2F3A45] border-r border-[rgba(255,255,255,0.14)] z-20 overflow-y-auto"
        aria-label="Sidebar navigation"
      >
        {sidebarContent}
      </aside>

      {/* Main Content Area - Only this area scrolls! */}
      <main
        key={location.pathname}
        className="md:ml-[248px] min-h-screen p-6 sm:p-8 lg:p-10 animate-page-enter"
      >
        <div className="max-w-[1240px] mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
