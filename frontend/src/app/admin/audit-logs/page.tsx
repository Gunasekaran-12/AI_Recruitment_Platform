"use client";

import React, { useState, useEffect, useCallback } from "react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { AuditLogService, AuditLogItem } from "@/services/audit.service";
import {
  Shield,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  User,
  Activity,
  FileText
} from "lucide-react";
import { Button } from "@/components/Button/Button";

export default function AdminAuditLogsPage() {
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size] = useState(10);
  const [search, setSearch] = useState("");

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await AuditLogService.getLogs({
        page,
        size,
        search: search || undefined,
      });
      setLogs(res.items || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      console.error("Failed to load audit logs:", err);
    } finally {
      setLoading(false);
    }
  }, [page, size, search]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const totalPages = Math.max(1, Math.ceil(total / size));

  const getActionBadge = (action: string) => {
    const act = (action || "").toUpperCase();
    if (act.includes("SUSPEND")) return "bg-red-100 text-red-700 border-red-200";
    if (act.includes("ACTIVAT")) return "bg-emerald-100 text-emerald-700 border-emerald-200";
    if (act.includes("PUBLISH")) return "bg-violet-100 text-violet-700 border-violet-200";
    if (act.includes("LOGIN")) return "bg-blue-100 text-blue-700 border-blue-200";
    return "bg-slate-100 text-slate-700 border-slate-200";
  };

  return (
    <RoleGuard allowedRoles={["admin"]}>
      <div className="min-h-screen bg-slate-50/70 py-8 font-sans">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          
          {/* HEADER */}
          <div data-tour="admin-audit" className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-800 text-white shadow-2xl relative overflow-hidden">
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-violet-300 bg-white/10 px-3.5 py-1.5 rounded-full border border-white/15 w-fit mb-3 backdrop-blur-md">
                  <Shield size={14} className="text-violet-400" />
                  Security Governance & System Audit
                </div>
                <h1 className="text-3xl font-black text-white">Platform System Audit Logs</h1>
                <p className="text-sm font-medium text-slate-300 mt-1">
                  Real-time security event log history persisted in MySQL database.
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
                isLoading={loading}
                onClick={fetchLogs}
                leftIcon={<RefreshCw size={14} />}
                className="bg-white/10 border-white/20 text-white hover:bg-white/20 text-xs font-bold backdrop-blur-md"
              >
                Refresh Audit Logs
              </Button>
            </div>
          </div>

          {/* SEARCH & FILTERS */}
          <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm flex flex-col sm:flex-row gap-4 items-center justify-between">
            <div className="relative w-full sm:w-96">
              <Search size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search audit trail by user, action, or resource..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
              />
            </div>

            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <Activity size={15} className="text-violet-600" />
              <span>Total Audit Records: <strong>{total}</strong></span>
            </div>
          </div>

          {/* AUDIT LOGS TABLE */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-4 px-6">Timestamp</th>
                    <th className="py-4 px-6">User / Actor</th>
                    <th className="py-4 px-6">Action</th>
                    <th className="py-4 px-6">Target Resource</th>
                    <th className="py-4 px-6">Details</th>
                    <th className="py-4 px-6 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm font-medium text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <RefreshCw size={24} className="mx-auto mb-2 animate-spin text-violet-600" />
                        Loading real-time audit log history from MySQL...
                      </td>
                    </tr>
                  ) : logs.length > 0 ? (
                    logs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-4 px-6 text-xs font-semibold text-slate-500 whitespace-nowrap">
                          {log.created_at ? new Date(log.created_at).toLocaleString() : "N/A"}
                        </td>
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-2">
                            <User size={14} className="text-slate-400 shrink-0" />
                            <span className="font-bold text-slate-800">{log.user_email || log.user_id || "System"}</span>
                          </div>
                        </td>
                        <td className="py-4 px-6">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold border ${getActionBadge(log.action)}`}>
                            {log.action}
                          </span>
                        </td>
                        <td className="py-4 px-6 font-semibold text-slate-700">
                          {log.resource}
                        </td>
                        <td className="py-4 px-6 text-xs text-slate-600 max-w-xs truncate">
                          {log.details || "—"}
                        </td>
                        <td className="py-4 px-6 text-right">
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            {log.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <FileText size={32} className="mx-auto mb-2 text-slate-300" />
                        <p className="font-bold">No audit logs recorded yet.</p>
                        <p className="text-xs text-slate-400 mt-1">Audit events accumulate in real-time as users and admins perform system actions.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* PAGINATION */}
            {totalPages > 1 && (
              <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-500">
                <p>Page {page} of {totalPages} ({total} Audit Logs)</p>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>

        </div>
      </div>
    </RoleGuard>
  );
}
