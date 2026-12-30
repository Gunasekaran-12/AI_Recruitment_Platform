"use client";

import React, { useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Briefcase,
  Users,
  Upload,
  BarChart2,
  Settings,
  ChevronRight,
  X,
  UserCircle,
  LogOut,
  FileText,
  Calendar,
  Bell,
} from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useSidebarContext } from '@/components/LayoutWrapper';
import { useAuth } from '@/hooks/useAuth';

// ─── NAV CONFIG BY ROLE ───────────────────────────────────────────────────────
const getNavItemsForRole = (role?: string) => {
  const normalizedRole = role?.toLowerCase() ?? 'candidate';

  if (normalizedRole === 'admin') {
    return [
      { label: 'Dashboard', href: '/admin/dashboard', icon: LayoutDashboard, badge: null },
      { label: 'Users', href: '/admin/users', icon: Users, badge: null },
      { label: 'Candidates', href: '/candidates', icon: UserCircle, badge: null },
      { label: 'Companies', href: '/company/profile', icon: Briefcase, badge: null },
      { label: 'Jobs', href: '/jobs', icon: Briefcase, badge: null },
      { label: 'Applications', href: '/candidate/applications', icon: FileText, badge: null },
      { label: 'Interviews', href: '/recruiter/interviews', icon: Calendar, badge: null },
      { label: 'Analytics', href: '/analytics', icon: BarChart2, badge: null },
      { label: 'Audit Logs', href: '/admin/audit-logs', icon: Bell, badge: null },
    ];
  }

  if (normalizedRole === 'hr_manager') {
    return [
      { label: 'HR Pipeline', href: '/hr/dashboard', icon: LayoutDashboard, badge: null },
      { label: 'Jobs & Departments', href: '/jobs', icon: Briefcase, badge: null },
      { label: 'Candidates', href: '/candidates', icon: Users, badge: null },
      { label: 'Interviews & Approvals', href: '/recruiter/interviews', icon: Calendar, badge: null },
      { label: 'Analytics', href: '/analytics', icon: BarChart2, badge: null },
      { label: 'Notifications', href: '/candidate/notifications', icon: Bell, badge: null },
    ];
  }

  if (normalizedRole === 'hiring_manager') {
    return [
      { label: 'Hiring Workspace', href: '/hiring-manager/dashboard', icon: LayoutDashboard, badge: null },
      { label: 'Assigned Roles', href: '/jobs', icon: Briefcase, badge: null },
      { label: 'Shortlisted Talent', href: '/candidates', icon: Users, badge: null },
      { label: 'Interview Reports', href: '/recruiter/interviews', icon: Calendar, badge: null },
      { label: 'Notifications', href: '/candidate/notifications', icon: Bell, badge: null },
    ];
  }

  if (normalizedRole === 'recruiter') {
    return [
      { label: 'Dashboard', href: '/recruiter/dashboard', icon: LayoutDashboard, badge: null },
      { label: 'Jobs', href: '/jobs', icon: Briefcase, badge: null },
      { label: 'Candidates', href: '/candidates', icon: Users, badge: null },
      { label: 'Interviews', href: '/recruiter/interviews', icon: Calendar, badge: null },
      { label: 'Analytics', href: '/analytics', icon: BarChart2, badge: null },
    ];
  }

  return [
    { label: 'Dashboard', href: '/candidate/dashboard', icon: LayoutDashboard, badge: null },
    { label: 'Jobs', href: '/jobs', icon: Briefcase, badge: null },
    { label: 'My Applications', href: '/candidate/applications', icon: FileText, badge: null },
    { label: 'Interviews', href: '/candidate/interviews', icon: Calendar, badge: null },
    { label: 'Resume', href: '/upload', icon: Upload, badge: null },
    { label: 'Notifications', href: '/candidate/notifications', icon: Bell, badge: null },
  ];
};

const BOTTOM_ITEMS = [
  { label: 'Settings', href: '/settings', icon: Settings },
];

// ─── TOOLTIP WRAPPER ──────────────────────────────────────────────────────────
function Tooltip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="relative group/tooltip flex items-center">
      {children}
      <div className="
        absolute left-full ml-3 px-2.5 py-1.5 bg-slate-800 text-white text-xs font-semibold
        rounded-lg whitespace-nowrap pointer-events-none z-50
        opacity-0 group-hover/tooltip:opacity-100
        translate-x-1 group-hover/tooltip:translate-x-0
        transition-all duration-150
        shadow-lg
      ">
        {label}
        <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-slate-800" />
      </div>
    </div>
  );
}

// ─── NAV LINK ─────────────────────────────────────────────────────────────────
function NavItem({
  href, icon: Icon, label, badge, isActive, isCollapsed,
}: {
  href: string;
  icon: React.ElementType;
  label: string;
  badge?: string | null;
  isActive: boolean;
  isCollapsed: boolean;
}) {
  const linkContent = (
    <Link
      href={href}
      className={twMerge(
        clsx(
          'flex items-center gap-3 rounded-xl text-sm font-semibold transition-all duration-200 group relative',
          isCollapsed ? 'px-0 py-2.5 justify-center w-11 h-11 mx-auto' : 'px-3 py-2.5',
          isActive
            ? 'bg-violet-50 text-violet-700 shadow-sm border border-violet-100/60'
            : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 border border-transparent'
        )
      )}
    >
      {/* Active indicator */}
      {isActive && !isCollapsed && (
        <span className="absolute left-0 top-1/4 bottom-1/4 w-0.5 bg-violet-600 rounded-r-full" />
      )}

      {/* Icon */}
      <div className={twMerge(clsx(
        'flex items-center justify-center rounded-lg shrink-0 transition-all duration-200',
        isCollapsed ? 'w-8 h-8' : 'w-8 h-8',
        isActive
          ? 'bg-violet-100 text-violet-700'
          : 'text-slate-400 group-hover:bg-slate-100 group-hover:text-slate-700'
      ))}>
        <Icon size={17} strokeWidth={isActive ? 2.5 : 2} />
      </div>

      {/* Label & badge (hidden when collapsed) */}
      {!isCollapsed && (
        <>
          <span className="flex-1 truncate">{label}</span>
          {badge && (
            <span className="flex items-center justify-center min-w-[20px] h-5 px-1.5 bg-violet-100 text-violet-700 text-[10px] font-black rounded-full shrink-0">
              {badge}
            </span>
          )}
          {!isActive && (
            <ChevronRight size={13} className="text-slate-300 opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all shrink-0" />
          )}
        </>
      )}

      {/* Active dot when collapsed */}
      {isCollapsed && isActive && (
        <span className="absolute -right-0.5 top-1/2 -translate-y-1/2 w-1 h-5 bg-violet-600 rounded-l-full" />
      )}
    </Link>
  );

  if (isCollapsed) {
    return <Tooltip label={label}>{linkContent}</Tooltip>;
  }
  return linkContent;
}

// ─── SIDEBAR ──────────────────────────────────────────────────────────────────
export const Sidebar = () => {
  const pathname = usePathname();
  const { isCollapsed, isMobileOpen, closeMobile } = useSidebarContext();
  const { user, logout } = useAuth();
  const drawerRef = useRef<HTMLDivElement>(null);

  // Trap focus / close on Escape for mobile drawer
  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMobile();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isMobileOpen, closeMobile]);

  if (pathname === '/login' || pathname === '/register') return null;

  const fn = user?.first_name || user?.firstName || '';
  const ln = user?.last_name || user?.lastName || '';
  const initials = (fn || ln) ? `${fn[0] ?? ''}${ln[0] ?? ''}`.toUpperCase() : 'U';
  const fullName = `${fn} ${ln}`.trim() || user?.email || 'User';
  const role = user?.role?.toLowerCase() ?? 'candidate';

  const navItems = getNavItemsForRole(user?.role);

  const sidebarContent = (isMobile = false) => (
    <div className={clsx(
      'flex flex-col h-full bg-white border-r border-slate-100',
      !isMobile && 'transition-all duration-300 ease-in-out',
      !isMobile && (isCollapsed ? 'w-[72px]' : 'w-64'),
    )}>
      {/* Mobile header */}
      {isMobile && (
        <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100">
          <Link href="/dashboard" className="flex items-center gap-2.5" onClick={closeMobile}>
            <div className="h-8 w-8 bg-gradient-to-br from-violet-600 to-indigo-600 rounded-xl flex items-center justify-center shadow-md shadow-violet-500/20">
              <span className="text-white font-black text-xs tracking-tight">AI</span>
            </div>
            <span className="text-base font-black tracking-tight text-slate-800">
              Recruit<span className="text-violet-600">AI</span>
            </span>
          </Link>
          <button onClick={closeMobile} className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer">
            <X size={18} />
          </button>
        </div>
      )}

      {/* Nav items */}
      <div className={clsx(
        'flex-1 overflow-y-auto py-4 space-y-0.5',
        !isMobile && isCollapsed ? 'px-1.5' : 'px-3',
        isMobile && 'px-3',
      )}>
        {/* Section label */}
        {(!isCollapsed || isMobile) && (
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-3 mb-3">
            Navigation
          </p>
        )}
        {isCollapsed && !isMobile && <div className="h-4" />}

        {navItems.map((item) => {
          const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
          return (
            <NavItem
              key={item.href}
              href={item.href}
              icon={item.icon}
              label={item.label}
              badge={item.badge}
              isActive={isActive}
              isCollapsed={isCollapsed && !isMobile}
            />
          );
        })}

        {/* Divider */}
        <div className={clsx('my-2', (!isCollapsed || isMobile) ? 'mx-3 border-t border-slate-100' : 'mx-2 border-t border-slate-100')} />

        {BOTTOM_ITEMS.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
          return (
            <NavItem
              key={item.href}
              href={item.href}
              icon={item.icon}
              label={item.label}
              badge={null}
              isActive={isActive}
              isCollapsed={isCollapsed && !isMobile}
            />
          );
        })}
      </div>

      {/* User card at bottom */}
      <div className={clsx(
        'border-t border-slate-100 pb-4 pt-3',
        !isMobile && isCollapsed ? 'px-1.5' : 'px-3',
        isMobile && 'px-3',
      )}>
        {(!isCollapsed || isMobile) ? (
          // Expanded user card
          <div className="flex items-center gap-3 px-3 py-3 bg-slate-50 rounded-2xl border border-slate-100">
            <div className="relative shrink-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white font-black text-xs">
                {initials}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-700 truncate">{fullName}</p>
              <p className="text-[10px] text-slate-400 font-semibold truncate capitalize">{role}</p>
            </div>
            <button
              onClick={logout}
              title="Logout"
              className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <LogOut size={14} />
            </button>
          </div>
        ) : (
          // Collapsed avatar only
          <Tooltip label={fullName}>
            <div className="w-11 h-11 mx-auto rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white font-black text-xs relative cursor-default">
              {initials}
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white" />
            </div>
          </Tooltip>
        )}

        {/* Version */}
        {(!isCollapsed || isMobile) && (
          <p className="text-[10px] text-slate-300 font-semibold text-center pt-2">
            RecruitAI v2.0.0
          </p>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* ── Desktop sidebar ── */}
      <aside
        className={clsx(
          'hidden md:flex flex-col h-[calc(100vh-4rem)] sticky top-16 overflow-hidden',
          'transition-all duration-300 ease-in-out',
          isCollapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        {sidebarContent(false)}
      </aside>

      {/* ── Mobile drawer backdrop ── */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm md:hidden"
          onClick={closeMobile}
          aria-hidden="true"
        />
      )}

      {/* ── Mobile drawer ── */}
      <aside
        ref={drawerRef}
        className={clsx(
          'fixed top-0 left-0 h-full z-50 md:hidden w-72',
          'transform transition-transform duration-300 ease-in-out',
          isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full',
        )}
        aria-modal="true"
        role="dialog"
        aria-label="Navigation menu"
      >
        {sidebarContent(true)}
      </aside>
    </>
  );
};
