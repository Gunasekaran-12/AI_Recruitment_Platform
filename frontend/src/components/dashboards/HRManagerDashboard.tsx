"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase, Users, Calendar, BarChart3, CheckCircle2, Clock,
  ArrowUpRight, Bell, RefreshCw, Sparkles, Building2, ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/Button/Button";
import { api } from "@/services/api";
import { JobApplicationService } from "@/services/job-application.service";
import { InterviewService } from "@/services/interview.service";
import { useAuth } from "@/hooks/useAuth";

export default function HRManagerDashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [analytics, setAnalytics] = useState<any>({});
  const [interviews, setInterviews] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [analyticsRes, invRes, appRes]: [any, any, any] = await Promise.all([
        api.get("/analytics/recruiter").catch(() => ({})),
        InterviewService.getMyInterviews().catch(() => []),
        JobApplicationService.getApplications({ size: 25 }).catch(() => ({ items: [] })),
      ]);
      setAnalytics(analyticsRes?.data || analyticsRes || {});
      setInterviews(Array.isArray(invRes) ? invRes : invRes?.items || []);
      setApplications(appRes?.items || appRes?.data?.items || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const pendingApprovals = applications.filter((a) =>
    ["INTERVIEWED", "SHORTLISTED", "OFFERED"].includes((a.status || "").toUpperCase())
  );

  return (
    <div data-tour="hr-workspace" className="min-h-screen bg-slate-50 py-8 px-6 font-sans">
      <div className="max-w-[1440px] mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-violet-600 text-xs font-bold uppercase tracking-wider">
              <Building2 size={14} /> HR Operations & Pipeline Governance
            </div>
            <h1 className="text-3xl font-black text-slate-900 mt-1">
              HR Manager Workspace
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Welcome, {user?.first_name || "HR Manager"}. Oversee recruitment velocity, interview stages, and final hiring approvals.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={loadData} leftIcon={<RefreshCw size={14} className={loading ? "animate-spin" : ""} />}>
              Refresh
            </Button>
            <Button size="sm" onClick={() => router.push("/analytics")} leftIcon={<BarChart3 size={14} />}>
              Pipeline Analytics
            </Button>
          </div>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Active Requisitions</p>
            <p className="text-3xl font-black text-slate-900 mt-2">{analytics.published_jobs ?? analytics.active_jobs ?? 0}</p>
            <p className="text-xs text-slate-500 mt-1">{analytics.total_jobs ?? 0} total roles</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Pipeline Applications</p>
            <p className="text-3xl font-black text-slate-900 mt-2">{applications.length}</p>
            <p className="text-xs text-slate-500 mt-1">Active across teams</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-violet-600">Scheduled Interviews</p>
            <p className="text-3xl font-black text-violet-700 mt-2">{interviews.filter((i) => ["INVITED", "SCHEDULED", "IN_PROGRESS"].includes((i.interview_status || "").toUpperCase())).length}</p>
            <p className="text-xs text-slate-500 mt-1">{interviews.filter((i) => (i.interview_status || "").toUpperCase() === "COMPLETED").length} completed</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Awaiting HR Approval</p>
            <p className="text-3xl font-black text-emerald-700 mt-2">{pendingApprovals.length}</p>
            <p className="text-xs text-slate-500 mt-1">Shortlisted / Interviewed</p>
          </div>
        </div>

        {/* Hiring Approvals & Interview Oversight */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Candidates Pending Approval</h2>
              <button onClick={() => router.push("/candidates")} className="text-xs font-bold text-violet-600 flex items-center gap-1 cursor-pointer">
                Directory <ArrowUpRight size={14} />
              </button>
            </div>
            {pendingApprovals.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">No candidates currently awaiting HR approval.</div>
            ) : (
              <div className="space-y-3">
                {pendingApprovals.slice(0, 6).map((app) => (
                  <div key={app.id} className="p-4 rounded-xl border border-slate-100 flex items-center justify-between gap-4 hover:bg-slate-50">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {app.candidate ? `${app.candidate.first_name} ${app.candidate.last_name}` : "Candidate"}
                      </p>
                      <p className="text-xs text-slate-500">{app.job?.title || "Position"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-violet-50 text-violet-700 border border-violet-200">
                        {app.status}
                      </span>
                      <Button size="sm" variant="outline" onClick={() => router.push("/recruiter/interviews")}>
                        Review
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Completed AI Evaluations</h2>
              <button onClick={() => router.push("/recruiter/interviews")} className="text-xs font-bold text-violet-600 flex items-center gap-1 cursor-pointer">
                All Interviews <ArrowUpRight size={14} />
              </button>
            </div>
            {interviews.filter((i) => (i.interview_status || "").toUpperCase() === "COMPLETED").length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">No completed AI interview evaluations yet.</div>
            ) : (
              <div className="space-y-3">
                {interviews
                  .filter((i) => (i.interview_status || "").toUpperCase() === "COMPLETED")
                  .slice(0, 6)
                  .map((inv) => (
                    <div key={inv.id} className="p-4 rounded-xl border border-slate-100 flex items-center justify-between gap-4 hover:bg-slate-50">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {inv.candidate ? `${inv.candidate.first_name} ${inv.candidate.last_name}` : "Candidate"}
                        </p>
                        <p className="text-xs text-slate-500">{inv.job?.title || "Role"} • Score: {inv.overall_score ?? "N/A"}/100</p>
                      </div>
                      <Button size="sm" onClick={() => router.push(`/recruiter/interviews/${inv.id}`)}>
                        Inspect Report
                      </Button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
