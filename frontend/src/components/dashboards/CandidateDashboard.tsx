"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase, CheckCircle2, X, TrendingUp, MapPin, 
  Building, Star, Users, User, ArrowUpRight, Calendar,
  Clock, FileText, Sparkles
} from "lucide-react";
import { Button } from "@/components/Button/Button";
import { DashboardService } from "@/services/dashboard.service";
import { useAuth } from "@/hooks/useAuth";

interface Toast {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}

function ToastContainer({ toasts, onRemove }: { toasts: Toast[]; onRemove: (id: number) => void }) {
  return (
    <div className="fixed top-20 right-4 z-[100] space-y-2">
      {toasts.map((t) => (
        <div key={t.id} className="flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border bg-white text-sm font-semibold animate-in slide-in-from-right-5">
          <CheckCircle2 size={16} className="text-emerald-500" />
          <span>{t.message}</span>
          <button onClick={() => onRemove(t.id)}>
            <X size={14} className="text-slate-400 hover:text-slate-700" />
          </button>
        </div>
      ))}
    </div>
  );
}

export default function CandidateDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [loading, setLoading] = useState(true);
  const [greeting, setGreeting] = useState("Good morning");
  const [data, setData] = useState<any>(null);

  const addToast = useCallback((message: string, type: Toast["type"] = "success") => {
    const id = Date.now();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3000);
  }, []);

  const removeToast = (id: number) => setToasts((t) => t.filter((x) => x.id !== id));

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 12 && hour < 17) setGreeting("Good afternoon");
    else if (hour >= 17) setGreeting("Good evening");

    const loadCandidateDashboard = async () => {
      try {
        setLoading(true);
        if (user?.id) {
          const res = await DashboardService.getCandidateDashboard(user.id);
          setData(res);
        }
      } catch (err) {
        console.error("Candidate dashboard error", err);
      } finally {
        setLoading(false);
      }
    };

    if (user?.id) {
      loadCandidateDashboard();
    }
  }, [user?.id]);

  const getStatusColor = (status: string) => {
    const st = (status || "").toUpperCase();
    if (st.includes("SHORTLISTED") || st.includes("HIRED") || st.includes("OFFER")) {
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    }
    if (st.includes("INTERVIEW")) {
      return "bg-blue-50 text-blue-700 border-blue-200";
    }
    if (st.includes("REJECTED")) {
      return "bg-rose-50 text-rose-700 border-rose-200";
    }
    if (st.includes("WITHDRAWN")) {
      return "bg-slate-100 text-slate-600 border-slate-200";
    }
    return "bg-amber-50 text-amber-700 border-amber-200";
  };

  return (
    <>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <div className="min-h-screen bg-slate-50">
        <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-8">
          
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-500">
                {greeting}, <span className="text-violet-700 font-bold ml-1">{user?.first_name || "Candidate"}</span> 👋
              </p>
              <h1 className="text-3xl font-black text-slate-900">Candidate Portal</h1>
              <p className="text-sm text-slate-500 mt-1">Track your job applications, interviews, and resume matches.</p>
            </div>
            <div className="flex gap-3">
              <Button onClick={() => router.push("/jobs")} leftIcon={<Briefcase size={15} />}>
                Browse Jobs
              </Button>
              <Button variant="outline" onClick={() => router.push("/upload")} leftIcon={<FileText size={15} />}>
                Manage Resume
              </Button>
            </div>
          </div>

          {/* Metric Cards */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-32 bg-slate-100 rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="bg-white rounded-2xl border border-slate-100 p-6 flex flex-col justify-between shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Profile Completion</p>
                  <div className="p-2 bg-violet-50 text-violet-600 rounded-xl"><User size={20} /></div>
                </div>
                <div className="flex items-baseline justify-between">
                  <h3 className="text-3xl font-black text-slate-900">{data?.profileCompleteness || 0}%</h3>
                  <span className="text-xs font-bold text-violet-600 capitalize">{data?.availabilityStatus || "Available"}</span>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-100 p-6 flex flex-col justify-between shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Applications Submitted</p>
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-xl"><Briefcase size={20} /></div>
                </div>
                <h3 className="text-3xl font-black text-slate-900">{data?.totalApplications || 0}</h3>
              </div>

              <div className="bg-white rounded-2xl border border-slate-100 p-6 flex flex-col justify-between shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Upcoming Interviews</p>
                  <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl"><Calendar size={20} /></div>
                </div>
                <h3 className="text-3xl font-black text-slate-900">{data?.interviews?.length || 0}</h3>
              </div>

              <div className="bg-white rounded-2xl border border-slate-100 p-6 flex flex-col justify-between shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Resume Score</p>
                  <div className="p-2 bg-amber-50 text-amber-600 rounded-xl"><Sparkles size={20} /></div>
                </div>
                <h3 className="text-3xl font-black text-slate-900">{data?.resumeScore || 0}<span className="text-base text-slate-400 font-medium">/100</span></h3>
              </div>
            </div>
          )}

          {/* Main Grid: Applications & Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            
            {/* Recent Applications */}
            <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 flex flex-col">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-slate-800">Recent Applications</h3>
                <button
                  onClick={() => router.push("/candidate/applications")}
                  className="text-xs font-bold text-violet-600 hover:text-violet-700 flex items-center gap-1 cursor-pointer"
                >
                  View All <ArrowUpRight size={14} />
                </button>
              </div>

              {loading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-20 bg-slate-100 rounded-xl animate-pulse" />
                  ))}
                </div>
              ) : !data?.applications || data.applications.length === 0 ? (
                <div className="flex flex-col items-center justify-center my-auto py-12 text-slate-400">
                  <Briefcase size={40} className="mb-2 text-slate-300" />
                  <p className="font-semibold text-slate-600">No applications yet</p>
                  <p className="text-sm">Explore open positions and submit your first application.</p>
                  <Button className="mt-4" size="sm" onClick={() => router.push("/jobs")}>
                    Find Jobs
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.applications.slice(0, 5).map((app: any) => (
                    <div key={app.id} className="p-4 rounded-xl border border-slate-100 flex items-center justify-between hover:border-slate-200 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-violet-50 text-violet-700 rounded-lg flex items-center justify-center font-bold">
                          {app.job?.title?.substring(0, 1) || "J"}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-800">{app.job?.title || "Position"}</p>
                          <p className="text-xs text-slate-500">{app.job?.company?.name || app.job?.company_name || "Company"}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className={`px-3 py-1 text-xs font-bold rounded-full border ${getStatusColor(app.status)}`}>
                          {app.status}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-1">
                          {app.applied_at ? new Date(app.applied_at).toLocaleDateString() : ""}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recommended Jobs */}
            <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 flex flex-col">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-slate-800">Recommended Jobs</h3>
                <button
                  onClick={() => router.push("/jobs")}
                  className="text-xs font-bold text-violet-600 hover:text-violet-700 flex items-center gap-1 cursor-pointer"
                >
                  Explore <ArrowUpRight size={14} />
                </button>
              </div>

              {loading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-20 bg-slate-100 rounded-xl animate-pulse" />
                  ))}
                </div>
              ) : !data?.recommendedJobs || data.recommendedJobs.length === 0 ? (
                <div className="flex flex-col items-center justify-center my-auto py-12 text-slate-400">
                  <Star size={40} className="mb-2 text-slate-300" />
                  <p className="font-semibold text-slate-600">No recommendations available</p>
                  <p className="text-sm text-center max-w-xs">Upload your resume and complete your profile to receive AI matched recommendations.</p>
                  <Button variant="outline" className="mt-4" size="sm" onClick={() => router.push("/profile")}>
                    Update Profile
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.recommendedJobs.slice(0, 5).map((job: any) => (
                    <div key={job.id || job.job_id} className="p-4 rounded-xl border border-slate-100 flex items-center justify-between hover:border-slate-200 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-indigo-50 text-indigo-700 rounded-lg flex items-center justify-center font-bold">
                          {job.title?.substring(0, 1) || "J"}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-800">{job.title}</p>
                          <p className="text-xs text-slate-500">{job.company_name || job.company?.name || job.location || "Remote"}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {job.match_score && (
                          <span className="px-2.5 py-1 bg-violet-100 text-violet-700 text-xs font-bold rounded-lg">
                            {Math.round(job.match_score)}% Match
                          </span>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => router.push(`/jobs`)}>
                          View
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* Upcoming Interviews Section */}
          {data?.interviews && data.interviews.length > 0 && (
            <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6">
              <h3 className="text-lg font-bold text-slate-800 mb-4">Upcoming Interviews</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {data.interviews.map((item: any) => (
                  <div key={item.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-violet-600 uppercase">{item.type || "Interview"}</span>
                      <span className="text-xs text-slate-400">{item.status}</span>
                    </div>
                    <p className="font-bold text-slate-800">{item.job_title || "Job Position"}</p>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Clock size={13} />
                      <span>{item.scheduled_at ? new Date(item.scheduled_at).toLocaleString() : "TBD"}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </>
  );
}
