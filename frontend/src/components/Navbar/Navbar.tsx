"use client";

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell, Search, User as UserIcon, LogOut, X, CheckCheck,
  Briefcase, Calendar, Star, FileText, ChevronDown, PanelLeftClose, PanelLeftOpen, Sparkles,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useSidebarContext } from '@/components/LayoutWrapper';
import { NotificationService, type NotificationItem } from '@/services/notification.service';

interface NavNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  isRead: boolean;
  link?: string;
  icon: React.ElementType;
  iconBg: string;
}

const mapNotificationItem = (item: NotificationItem): NavNotification => {
  const t = (item.type || "").toUpperCase();
  let icon: React.ElementType = Bell;
  let iconBg = "bg-slate-100 text-slate-600";
  if (t.includes("INVITATION") || t.includes("INTERVIEW")) {
    icon = Calendar;
    iconBg = "bg-violet-100 text-violet-600";
  } else if (t.includes("APPLICATION") || t.includes("SHORTLISTED") || t.includes("HIRED") || t.includes("OFFER")) {
    icon = Briefcase;
    iconBg = "bg-emerald-100 text-emerald-600";
  } else if (t.includes("EVALUATION") || t.includes("SCORE")) {
    icon = Sparkles;
    iconBg = "bg-amber-100 text-amber-600";
  }
  const timeStr = item.created_at
    ? new Date(item.created_at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : "Just now";
  return {
    id: item.id,
    title: item.title,
    message: item.message,
    time: timeStr,
    isRead: item.is_read,
    link: item.link,
    icon,
    iconBg,
  };
};

export const Navbar = () => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [notifications, setNotifications] = useState<NavNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const pathname = usePathname();
  const router = useRouter();
  const { logout, user, isAuthenticated } = useAuth();
  const { isCollapsed, toggleCollapsed, toggleMobile } = useSidebarContext();

  const loadNotifications = useCallback(async () => {
    if (!isAuthenticated || !user?.id) return;
    try {
      const res: any = await NotificationService.getMyNotifications(1, 15);
      const items: NotificationItem[] = res?.items || [];
      setNotifications(items.map(mapNotificationItem));
      setUnreadCount(res?.unread_count ?? items.filter((i) => !i.is_read).length);
    } catch {
      // Silently ignore transient polling failures
    }
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, [loadNotifications]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (pathname === '/login' || pathname === '/register') return null;

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    const roleLower = String(user?.role || "").toLowerCase();
    const targetBase = ["recruiter", "hr_manager", "hiring_manager", "admin"].includes(roleLower)
      ? "/candidates"
      : "/jobs";
    if (!q) {
      router.push(targetBase);
      return;
    }
    const param = targetBase === "/candidates" ? "search" : "keyword";
    router.push(`${targetBase}?${param}=${encodeURIComponent(q)}`);
    searchInputRef.current?.blur();
  };

  const markAllRead = async () => {
    try {
      await NotificationService.markAllAsRead();
      setNotifications((ns) => ns.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {}
  };
  const markRead = async (id: string, link?: string) => {
    try {
      await NotificationService.markAsRead(id);
      setNotifications((ns) => ns.map((n) => n.id === id ? { ...n, isRead: true } : n));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {}
    if (link) {
      setIsNotifOpen(false);
      router.push(link);
    }
  };
  const dismissNotif = (id: string) => setNotifications((ns) => ns.filter((n) => n.id !== id));
  const closeAll = () => { setIsNotifOpen(false); setIsProfileOpen(false); };

  const firstName = user?.first_name || user?.firstName || "";
  const lastName = user?.last_name || user?.lastName || "";
  const initials = user ? `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase() : "JD";
  const fullName = user ? `${firstName} ${lastName}`.trim() : "John Doe";

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-sm border-b border-slate-100 shadow-sm">
      <div className="flex h-16 items-center px-4 md:px-5 w-full justify-between gap-4">

        {/* Left: Sidebar toggle + Logo */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Desktop collapse toggle */}
          <button
            id="sidebar-toggle-desktop"
            onClick={toggleCollapsed}
            className="hidden md:flex p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-800 rounded-xl transition-all duration-200 cursor-pointer focus:outline-none"
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed
              ? <PanelLeftOpen size={20} />
              : <PanelLeftClose size={20} />
            }
          </button>

          {/* Mobile hamburger */}
          <button
            id="sidebar-toggle-mobile"
            onClick={toggleMobile}
            className="flex md:hidden p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-800 rounded-xl transition-colors cursor-pointer"
            aria-label="Open menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>

          {/* Logo */}
          <Link href="/dashboard" className="flex items-center gap-2.5 group ml-1">
            <div className="h-9 w-9 bg-gradient-to-br from-violet-600 to-indigo-600 rounded-xl flex items-center justify-center shadow-md shadow-violet-500/20 transition-transform group-hover:scale-105 shrink-0">
              <span className="text-white font-black text-sm tracking-tight">AI</span>
            </div>
            <span className="text-lg font-black tracking-tight text-slate-800 hidden sm:inline-block">
              Recruit<span className="text-violet-600">AI</span>
            </span>
          </Link>
        </div>

        {/* Search Bar */}
        <form
          onSubmit={handleGlobalSearchSubmit}
          className={`flex-1 max-w-md hidden md:flex items-center relative transition-all duration-200 ${isSearchFocused ? "max-w-lg" : ""}`}
        >
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
          <input
            ref={searchInputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search jobs or candidates... (Press Enter)"
            aria-label="Global search"
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            className={`w-full h-10 pl-10 pr-12 rounded-full bg-slate-50 border transition-all text-sm text-slate-800 placeholder:text-slate-400 outline-none font-medium
              ${isSearchFocused ? "bg-white border-violet-400 ring-4 ring-violet-500/10 shadow-sm" : "border-transparent hover:bg-slate-100"}`}
          />
          <span className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none transition-opacity ${isSearchFocused || searchTerm ? "opacity-0" : "opacity-100"}`}>
            ⌘K
          </span>
        </form>

        {/* Right Actions */}
        <div className="flex items-center gap-2">

          {/* Notifications */}
          <div className="relative">
            <button
              id="notifications-btn"
              onClick={() => { setIsNotifOpen((v) => !v); setIsProfileOpen(false); }}
              className="p-2.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800 rounded-xl relative transition-colors focus:outline-none cursor-pointer"
            >
              <Bell size={20} />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 bg-red-500 rounded-full ring-2 ring-white flex items-center justify-center px-1">
                  <span className="text-[9px] font-black text-white leading-none">{unreadCount}</span>
                </span>
              )}
            </button>

            {isNotifOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={closeAll} />
                <div className="absolute right-0 mt-3 w-96 bg-white rounded-2xl shadow-xl border border-slate-100 z-50 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-50 bg-white">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-800">Notifications</h3>
                      {unreadCount > 0 && (
                        <span className="px-2 py-0.5 bg-violet-100 text-violet-700 text-[10px] font-black rounded-full">{unreadCount} new</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button onClick={markAllRead} className="text-[11px] font-bold text-violet-600 hover:text-violet-800 cursor-pointer flex items-center gap-1">
                          <CheckCheck size={12} />Mark all read
                        </button>
                      )}
                      <button onClick={() => setIsNotifOpen(false)} className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer"><X size={14} /></button>
                    </div>
                  </div>

                  <div className="max-h-96 overflow-y-auto divide-y divide-slate-50">
                    {notifications.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12 text-center">
                        <Bell size={32} className="text-slate-200 mb-3" />
                        <p className="text-sm font-bold text-slate-400">All caught up!</p>
                        <p className="text-xs text-slate-300 font-medium">No notifications to show</p>
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => markRead(n.id, n.link)}
                          className={`flex items-start gap-3 px-4 py-3.5 cursor-pointer transition-colors hover:bg-slate-50 group ${!n.isRead ? "bg-violet-50/40" : ""}`}
                        >
                          <div className={`w-9 h-9 ${n.iconBg} rounded-xl flex items-center justify-center shrink-0 mt-0.5`}>
                            <n.icon size={15} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className={`text-xs font-bold text-slate-800 leading-snug ${!n.isRead ? "text-violet-900" : ""}`}>{n.title}</p>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {!n.isRead && <div className="w-1.5 h-1.5 bg-violet-500 rounded-full shrink-0" />}
                                <button
                                  onClick={(e) => { e.stopPropagation(); dismissNotif(n.id); }}
                                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-slate-200 text-slate-400 transition-all cursor-pointer"
                                >
                                  <X size={10} />
                                </button>
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-snug">{n.message}</p>
                            <p className="text-[10px] text-slate-400 font-bold mt-1.5">{n.time}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="border-t border-slate-50 px-4 py-2.5">
                    <button
                      onClick={() => { setIsNotifOpen(false); router.push("/settings"); }}
                      className="text-xs font-bold text-violet-600 hover:text-violet-800 cursor-pointer flex items-center justify-center gap-1 w-full py-1"
                    >
                      Notification Settings
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="h-6 w-px bg-slate-100 hidden sm:block" />

          {/* Profile Dropdown — My Account / Notifications / Logout only */}
          <div className="relative">
            <button
              id="profile-dropdown-btn"
              onClick={() => { setIsProfileOpen((v) => !v); setIsNotifOpen(false); }}
              className="flex items-center gap-2 p-1 pl-1 pr-2 rounded-full hover:bg-slate-50 transition-all focus:outline-none cursor-pointer border border-transparent hover:border-slate-100"
            >
              <div className="h-8 w-8 bg-gradient-to-br from-violet-600 to-indigo-600 rounded-full overflow-hidden flex items-center justify-center text-white font-bold text-xs shrink-0">
                {user?.avatar_url ? (
                  <img src={user.avatar_url} alt={fullName} className="h-full w-full object-cover" />
                ) : (
                  initials
                )}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-bold text-slate-700 leading-none">{fullName}</p>
                <p className="text-[10px] text-slate-400 font-semibold mt-0.5 capitalize">{user?.role?.toLowerCase() ?? 'candidate'}</p>
              </div>
              <ChevronDown size={12} className={`hidden sm:block text-slate-400 transition-transform duration-200 ${isProfileOpen ? "rotate-180" : ""}`} />
            </button>

            {isProfileOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={closeAll} />
                <div className="absolute right-0 mt-3 w-52 bg-white rounded-2xl shadow-xl border border-slate-100 py-1.5 z-50">
                  {/* User info header */}
                  <div
                    onClick={() => {
                      closeAll();
                      const role = user?.role?.toLowerCase();
                      if (role === "admin") router.push("/admin/profile");
                      else if (role === "recruiter") router.push("/company/profile");
                      else router.push("/profile");
                    }}
                    className="px-4 py-3 border-b border-slate-50 cursor-pointer hover:bg-slate-50/80 transition-colors select-none group"
                  >
                    <p className="text-sm font-bold text-slate-800 group-hover:text-violet-600 transition-colors">{fullName}</p>
                    <p className="text-xs text-slate-400 font-medium truncate mt-0.5">{user?.email || 'john.doe@company.com'}</p>
                    {(() => {
                      const role = user?.role?.toLowerCase();
                      const status = user?.availability_status;

                      if (role === "admin") {
                        return (
                          <span className="inline-flex items-center mt-2 px-2 py-0.5 bg-red-50 border border-red-100 text-[10px] font-bold text-red-700 rounded-full uppercase tracking-wide">
                            Administrator
                          </span>
                        );
                      }

                      if (role === "recruiter") {
                        const isHiring = status === "hiring";
                        return (
                          <span className={`inline-flex items-center mt-2 px-2 py-0.5 border text-[10px] font-bold rounded-full uppercase tracking-wide ${
                            isHiring 
                              ? "bg-emerald-50 border-emerald-100 text-emerald-700" 
                              : "bg-slate-50 border-slate-100 text-slate-500"
                          }`}>
                            {isHiring ? "Hiring" : "Not Hiring"}
                          </span>
                        );
                      }

                      const label = status === "available" ? "Open to Work" : status === "open_to_offers" ? "Open to Offers" : "Unavailable";
                      const colorClass = status === "available" ? "bg-emerald-50 border-emerald-100 text-emerald-700" : status === "open_to_offers" ? "bg-blue-50 border-blue-100 text-blue-700" : "bg-slate-50 border-slate-100 text-slate-500";
                      return (
                        <span className={`inline-flex items-center mt-2 px-2 py-0.5 border text-[10px] font-bold rounded-full uppercase tracking-wide ${colorClass}`}>
                          {label}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="py-1.5 space-y-0.5">
                    {/* My Profile */}
                    <Link
                      href={(() => {
                        const role = user?.role?.toLowerCase();
                        if (role === "admin") return "/admin/profile";
                        if (role === "recruiter") return "/company/profile";
                        return "/profile";
                      })()}
                      onClick={closeAll}
                      className="flex items-center px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 hover:text-violet-700 font-semibold transition-colors gap-2.5"
                    >
                      <UserIcon size={15} className="text-slate-400" /> My Profile
                    </Link>

                    {/* Notifications */}
                    <button
                      onClick={() => { closeAll(); router.push("/candidate/notifications"); }}
                      className="w-full flex items-center px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 hover:text-violet-700 font-semibold transition-colors gap-2.5 cursor-pointer text-left"
                    >
                      <Bell size={15} className="text-slate-400" />
                      Notifications
                      {unreadCount > 0 && (
                        <span className="ml-auto text-[10px] font-black text-white bg-red-500 px-1.5 py-0.5 rounded-full leading-none">{unreadCount}</span>
                      )}
                    </button>
                  </div>

                  <div className="border-t border-slate-50 pt-1.5">
                    <button
                      id="logout-btn"
                      onClick={() => { closeAll(); logout(); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 font-semibold transition-colors text-left cursor-pointer"
                    >
                      <LogOut size={15} className="text-red-400" /> Logout
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
