"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase, Users, Calendar, CheckCircle2, ArrowUpRight,
  RefreshCw, FileText, ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/Button/Button";
import { JobService } from "@/services/job.service";
import { JobApplicationService } from "@/services/job-application.service";
import { InterviewService } from "@/services/interview.service";
import { useAuth } from "@/hooks/useAuth";

export default function HiringManagerDashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<any[]>([]);
  const [shortlisted, setShortlisted] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<any[]>([]);

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      const [jobsRes, appsRes, invRes]: [any, any, any] = await Promise.all([
        JobService.getJobs({ page: 1, size: 12 }).catch(() => ({ items: [] })),
        JobApplicationService.getApplications({ size: 30 }).catch(() => ({ items: [] })),
        InterviewService.getMyInterviews().catch(() => []),
      ]);
      setJobs(jobsRes?.items || jobsRes?.data?.items || []);
      const allApps = appsRes?.items || appsRes?.data?.items || [];
      setShortlisted(allApps.filter((a: any) => ["SHORTLISTED", "INTERVIEW_SCHEDULED", "INTERVIEWED"].includes((a.status || "").toUpperCase())));
      setInterviews(Array.isArray(invRes) ? invRes : invRes?.items || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  return (
    <div data-tour="hm-workspace" className="min-h-screen bg-slate-50 py-8 px-6 font-sans">
      <div className="max-w-[1440px] mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 text-xs font-bold uppercase tracking-wider">
              <ShieldCheck size={14} /> Hiring Manager Review Workspace
            </div>
            <h1 className="text-3xl font-black text-slate-900 mt-1">
              Hiring Manager Portal
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Welcome, {user?.first_name || "Hiring Manager"}. Review assigned openings, shortlisted resumes, and AI interview scorecards.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={loadWorkspace} leftIcon={<RefreshCw size={14} className={loading ? "animate-spin" : ""} />}>
            Refresh
          </Button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Open Roles</p>
            <p className="text-3xl font-black text-slate-900 mt-2">{jobs.length}</p>
            <p className="text-xs text-slate-500 mt-1">Active team requisitions</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-violet-600">Shortlisted Candidates</p>
            <p className="text-3xl font-black text-violet-700 mt-2">{shortlisted.length}</p>
            <p className="text-xs text-slate-500 mt-1">Ready for feedback or decision</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Interview Reports Ready</p>
            <p className="text-3xl font-black text-emerald-700 mt-2">
              {interviews.filter((i) => (i.interview_status || "").toUpperCase() === "COMPLETED").length}
            </p>
            <p className="text-xs text-slate-500 mt-1">Pending hiring sign-off</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Shortlisted Candidates */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Shortlisted Applicants</h2>
              <button onClick={() => router.push("/candidates")} className="text-xs font-bold text-violet-600 flex items-center gap-1 cursor-pointer">
                View Candidates <ArrowUpRight size={14} />
              </button>
            </div>
            {shortlisted.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">No shortlisted candidates yet.</div>
            ) : (
              <div className="space-y-3">
                {shortlisted.slice(0, 6).map((app) => (
                  <div key={app.id} className="p-4 rounded-xl border border-slate-100 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {app.candidate ? `${app.candidate.first_name} ${app.candidate.last_name}` : "Candidate"}
                      </p>
                      <p className="text-xs text-slate-500">{app.job?.title || "Position"}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {app.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Interview Evaluations */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Interview Reports & Decisions</h2>
              <button onClick={() => router.push("/recruiter/interviews")} className="text-xs font-bold text-violet-600 flex items-center gap-1 cursor-pointer">
                Open Console <ArrowUpRight size={14} />
              </button>
            </div>
            {interviews.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">No interview sessions assigned yet.</div>
            ) : (
              <div className="space-y-3">
                {interviews.slice(0, 6).map((inv) => (
                  <div key={inv.id} className="p-4 rounded-xl border border-slate-100 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {inv.candidate ? `${inv.candidate.first_name} ${inv.candidate.last_name}` : "Candidate"}
                      </p>
                      <p className="text-xs text-slate-500">{inv.job?.title || "Role"} • Status: {inv.interview_status}</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => router.push(`/recruiter/interviews/${inv.id}`)}>
                      Review & Decide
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
