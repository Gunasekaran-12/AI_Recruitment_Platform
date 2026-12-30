"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Briefcase, Search, Filter, Calendar, Clock, AlertCircle,
  CheckCircle2, X, ChevronLeft, ChevronRight, Ban, ArrowUpRight
} from "lucide-react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { Button } from "@/components/Button/Button";
import { JobApplicationService } from "@/services/job-application.service";

interface Toast {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}

export default function CandidateApplicationsPage() {
  const [applications, setApplications] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size] = useState(10);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sort, setSort] = useState("newest");
  const [order, setOrder] = useState("desc");
  const [searchQuery, setSearchQuery] = useState("");

  const [toasts, setToasts] = useState<Toast[]>([]);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);

  const addToast = useCallback((message: string, type: Toast["type"] = "success") => {
    const id = Date.now();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3000);
  }, []);

  const loadApplications = useCallback(async () => {
    try {
      setLoading(true);
      const res: any = await JobApplicationService.getMyApplications({
        page,
        size,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        sort,
        order,
      });

      const items = res.items || res.applications || [];
      setApplications(items);
      setTotal(res.total || items.length);
      setPages(res.pages || Math.ceil((res.total || items.length) / size) || 1);
    } catch (err: any) {
      console.error("Failed to load applications:", err);
      addToast(err.message || "Failed to load applications", "error");
    } finally {
      setLoading(false);
    }
  }, [page, size, statusFilter, sort, order, addToast]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const handleWithdraw = async (applicationId: string) => {
    if (!window.confirm("Are you sure you want to withdraw this application?")) return;
    try {
      setWithdrawingId(applicationId);
      await JobApplicationService.withdrawApplication(applicationId);
      addToast("Application withdrawn successfully", "success");
      await loadApplications();
    } catch (err: any) {
      addToast(err.message || "Failed to withdraw application", "error");
    } finally {
      setWithdrawingId(null);
    }
  };

  const filteredApplications = applications.filter((app) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const jobTitle = (app.job?.title || "").toLowerCase();
    const company = (app.job?.company?.name || app.job?.company_name || "").toLowerCase();
    return jobTitle.includes(q) || company.includes(q);
  });

  const getStatusBadge = (status: string) => {
    const st = (status || "").toUpperCase();
    if (st === "APPLIED") return "bg-blue-50 text-blue-700 border-blue-200";
    if (st === "REVIEWING") return "bg-purple-50 text-purple-700 border-purple-200";
    if (st === "SHORTLISTED") return "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (st === "INTERVIEW_SCHEDULED" || st === "INTERVIEWED") return "bg-amber-50 text-amber-700 border-amber-200";
    if (st === "OFFERED" || st === "HIRED") return "bg-emerald-100 text-emerald-800 border-emerald-300 font-black";
    if (st === "REJECTED") return "bg-rose-50 text-rose-700 border-rose-200";
    if (st === "WITHDRAWN") return "bg-slate-100 text-slate-500 border-slate-200";
    return "bg-slate-50 text-slate-700 border-slate-200";
  };

  return (
    <RoleGuard allowedRoles={["candidate", "recruiter", "admin"]}>
      <div className="min-h-screen bg-slate-50 py-8 px-6">
        
        {/* Toast Notifications */}
        <div className="fixed top-5 right-5 z-[100] flex flex-col gap-2">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`px-4 py-3 rounded-xl shadow-lg text-sm font-bold text-white ${
                toast.type === "success" ? "bg-emerald-500" : toast.type === "error" ? "bg-rose-500" : "bg-slate-800"
              }`}
            >
              {toast.message}
            </div>
          ))}
        </div>

        <div className="max-w-6xl mx-auto space-y-6">
          
          {/* Page Header */}
          <div data-tour="applications-list" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-black text-slate-900">My Applications</h1>
              <p className="text-sm text-slate-500 mt-1">Track and manage your submitted job applications.</p>
            </div>
            <Button onClick={() => window.location.href = "/jobs"} leftIcon={<Briefcase size={16} />}>
              Find More Jobs
            </Button>
          </div>

          {/* Filters & Controls */}
          <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm flex flex-col md:flex-row gap-4 justify-between items-center">
            <div className="flex-1 w-full md:w-auto flex items-center gap-2 border border-slate-200 rounded-xl px-4 py-2.5">
              <Search size={18} className="text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by job title or company..."
                className="w-full outline-none text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="flex items-center gap-2">
                <Filter size={15} className="text-slate-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 bg-white"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="APPLIED">Applied</option>
                  <option value="REVIEWING">Reviewing</option>
                  <option value="SHORTLISTED">Shortlisted</option>
                  <option value="INTERVIEW_SCHEDULED">Interview Scheduled</option>
                  <option value="OFFERED">Offered</option>
                  <option value="HIRED">Hired</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="WITHDRAWN">Withdrawn</option>
                </select>
              </div>

              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 bg-white"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="status">Status</option>
              </select>
            </div>
          </div>

          {/* Applications Table / Cards */}
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 bg-white rounded-2xl border border-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filteredApplications.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center flex flex-col items-center justify-center">
              <Briefcase size={48} className="text-slate-300 mb-3" />
              <h3 className="text-lg font-bold text-slate-700">No applications found</h3>
              <p className="text-sm text-slate-500 max-w-sm mt-1">
                {statusFilter !== "ALL" || searchQuery
                  ? "No applications match your selected filters."
                  : "You haven't submitted any job applications yet."}
              </p>
              <Button className="mt-5" onClick={() => window.location.href = "/jobs"}>
                Browse Openings
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredApplications.map((app) => (
                <div
                  key={app.id}
                  className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 hover:shadow-md transition-all"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 bg-violet-50 text-violet-700 rounded-xl flex items-center justify-center font-black text-lg shrink-0">
                      {app.job?.title?.substring(0, 1) || "J"}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">{app.job?.title || "Job Position"}</h3>
                      <p className="text-sm text-slate-500 font-medium">{app.job?.company?.name || app.job?.company_name || "Company"}</p>
                      
                      <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-slate-400">
                        <span className="flex items-center gap-1">
                          <Calendar size={13} />
                          Applied: {app.applied_at ? new Date(app.applied_at).toLocaleDateString() : "N/A"}
                        </span>
                        {app.updated_at && (
                          <span className="flex items-center gap-1">
                            <Clock size={13} />
                            Updated: {new Date(app.updated_at).toLocaleDateString()}
                          </span>
                        )}
                        {app.interview_date && (
                          <span className="flex items-center gap-1 text-amber-600 font-bold">
                            <Calendar size={13} />
                            Interview: {new Date(app.interview_date).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-4 border-t md:border-t-0 pt-4 md:pt-0 border-slate-100">
                    <span className={`px-4 py-1.5 text-xs font-bold rounded-full border ${getStatusBadge(app.status)}`}>
                      {app.status}
                    </span>

                    {app.status !== "WITHDRAWN" && app.status !== "REJECTED" && app.status !== "HIRED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={withdrawingId === app.id}
                        onClick={() => handleWithdraw(app.id)}
                        className="text-rose-600 border-rose-200 hover:bg-rose-50"
                      >
                        Withdraw
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {!loading && pages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 rounded-xl border border-slate-200 disabled:opacity-40"
              >
                <ChevronLeft size={18} />
              </button>
              <span className="text-sm font-bold text-slate-600 px-3">
                Page {page} of {pages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                disabled={page === pages}
                className="p-2 rounded-xl border border-slate-200 disabled:opacity-40"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          )}

        </div>
      </div>
    </RoleGuard>
  );
}
