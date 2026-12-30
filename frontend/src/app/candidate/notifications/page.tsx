"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCircle2,
  Calendar,
  Briefcase,
  FileText,
  AlertCircle,
  ExternalLink,
  CheckCheck,
  RefreshCw,
  Clock,
  Sparkles,
} from "lucide-react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { Button } from "@/components/Button/Button";
import { NotificationService, NotificationItem } from "@/services/notification.service";

export default function CandidateNotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"ALL" | "UNREAD" | "INTERVIEWS" | "APPLICATIONS">("ALL");
  const [actionLoading, setActionLoading] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const res: any = await NotificationService.getMyNotifications(1, 50);
      setNotifications(res?.items || []);
      setUnreadCount(res?.unread_count || 0);
    } catch (e) {
      console.warn("Could not load notifications", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const handleMarkAsRead = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await NotificationService.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.warn("Failed marking notification read", err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      setActionLoading(true);
      await NotificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.warn("Failed marking all read", err);
    } finally {
      setActionLoading(false);
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    if (filter === "UNREAD") return !n.is_read;
    if (filter === "INTERVIEWS") return n.type?.includes("INTERVIEW");
    if (filter === "APPLICATIONS") return n.type?.includes("APPLICATION");
    return true;
  });

  const getIconForType = (type: string) => {
    const t = (type || "").toUpperCase();
    if (t.includes("INVITATION") || t.includes("INTERVIEW")) {
      return <Calendar className="text-violet-600" size={18} />;
    }
    if (t.includes("APPLICATION") || t.includes("HIRED")) {
      return <Briefcase className="text-emerald-600" size={18} />;
    }
    if (t.includes("EVALUATION") || t.includes("SCORE")) {
      return <Sparkles className="text-amber-600" size={18} />;
    }
    return <Bell className="text-slate-600" size={18} />;
  };

  return (
    <RoleGuard allowedRoles={["candidate", "recruiter", "hr_manager", "hiring_manager", "admin"]}>
      <div className="min-h-screen bg-slate-50 py-8 px-6 font-sans">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-black text-slate-900 tracking-tight">Notifications</h1>
                {unreadCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-violet-600 text-white shadow-sm">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500 mt-1 font-medium">
                Stay updated on interview invitations, application stage changes, and AI evaluation feedback.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchNotifications}
                className="border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 text-xs font-bold"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
              </Button>
              {unreadCount > 0 && (
                <Button
                  size="sm"
                  onClick={handleMarkAllAsRead}
                  disabled={actionLoading}
                  className="bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <CheckCheck size={14} /> Mark all read
                </Button>
              )}
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3 text-xs font-bold">
            {(
              [
                { id: "ALL", label: `All (${notifications.length})` },
                { id: "UNREAD", label: `Unread (${unreadCount})` },
                { id: "INTERVIEWS", label: "Interviews" },
                { id: "APPLICATIONS", label: "Applications" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  filter === tab.id
                    ? "bg-violet-600 text-white shadow-sm"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* List Content */}
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 bg-white rounded-2xl border border-slate-200 animate-pulse" />
              ))}
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center flex flex-col items-center justify-center shadow-sm">
              <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400 mb-3">
                <Bell size={28} />
              </div>
              <h3 className="text-base font-bold text-slate-800">All caught up!</h3>
              <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
                {filter === "UNREAD"
                  ? "You have marked all notifications as read."
                  : "No alerts in this category yet. Important status updates and interview notifications will appear here."}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => !notif.is_read && handleMarkAsRead(notif.id)}
                  className={`p-5 rounded-2xl border transition-all flex items-start justify-between gap-4 shadow-sm cursor-pointer ${
                    notif.is_read
                      ? "bg-white border-slate-200 hover:border-slate-300 text-slate-700"
                      : "bg-violet-50/50 border-violet-200 hover:border-violet-300 text-slate-900"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`p-2.5 rounded-xl border mt-0.5 ${
                        notif.is_read
                          ? "bg-slate-100 border-slate-200"
                          : "bg-white border-violet-200 shadow-sm"
                      }`}
                    >
                      {getIconForType(notif.type)}
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-slate-900">{notif.title}</h4>
                        {!notif.is_read && (
                          <span className="w-2 h-2 rounded-full bg-violet-600 inline-block" />
                        )}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed max-w-xl">
                        {notif.message}
                      </p>
                      <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-400 font-medium">
                        <span className="flex items-center gap-1">
                          <Clock size={12} />
                          {new Date(notif.created_at).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {notif.link && (
                          <Link
                            href={notif.link}
                            className="text-violet-600 hover:text-violet-700 font-bold flex items-center gap-1 hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span>Open details</span>
                            <ExternalLink size={11} />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {!notif.is_read && (
                      <button
                        onClick={(e) => handleMarkAsRead(notif.id, e)}
                        className="text-[11px] font-bold text-violet-600 hover:text-violet-800 bg-white hover:bg-violet-50 px-2.5 py-1 rounded-lg border border-violet-200 transition-colors"
                        title="Mark as read"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}
