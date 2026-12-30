"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Clock,
  Video,
  CheckCircle2,
  AlertCircle,
  Search,
  Filter,
  Plus,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  BarChart3,
  User,
  Briefcase,
  RefreshCw,
  Eye,
  Radio,
  Sparkles,
} from "lucide-react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { Button } from "@/components/Button/Button";
import { useAuth } from "@/hooks/useAuth";
import { InterviewService } from "@/services/interview.service";
import { JobService } from "@/services/job.service";
import { CandidateService } from "@/services/candidate.service";

export default function RecruiterInterviewsPage() {
  const router = useRouter();
  const { user } = useAuth();

  const [interviews, setInterviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Reassign Modal State
  const [selectedInterview, setSelectedInterview] = useState<any | null>(null);
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [reassignDate, setReassignDate] = useState("");
  const [reassignTime, setReassignTime] = useState("10:00");
  const [reassignRound, setReassignRound] = useState("TECHNICAL");
  const [reassignNotes, setReassignNotes] = useState("");
  const [submittingReassign, setSubmittingReassign] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const fetchInterviews = useCallback(async () => {
    if (!user?.id) return;
    try {
      setLoading(true);
      setError("");
      const res: any = await InterviewService.getRecruiterInterviews(user.id);
      const items = Array.isArray(res) ? res : res?.items || [];
      setInterviews(items);
    } catch (err: any) {
      console.warn("Failed fetching recruiter interviews", err);
      setError(err?.message || "Failed to load interviews");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchInterviews();
  }, [fetchInterviews]);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleOpenReassign = (interview: any) => {
    setSelectedInterview(interview);
    const dateStr = interview.scheduled_date
      ? new Date(interview.scheduled_date).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0];
    setReassignDate(dateStr);
    setReassignRound(interview.interview_round || "TECHNICAL");
    setReassignNotes(interview.recruiter_notes || "");
    setShowReassignModal(true);
  };

  const handleConfirmReassign = async () => {
    if (!selectedInterview || !reassignDate) return;
    try {
      setSubmittingReassign(true);
      const datetimeStr = `${reassignDate}T${reassignTime}:00Z`;
      await InterviewService.reassignInterview(selectedInterview.id, {
        scheduled_date: datetimeStr,
        interview_round: reassignRound,
        interview_type: "VIDEO",
        notes: reassignNotes,
      });
      showToast("Interview rescheduled successfully! Candidate notified.", "success");
      setShowReassignModal(false);
      fetchInterviews();
    } catch (e: any) {
      showToast(e?.message || "Failed to reschedule interview", "error");
    } finally {
      setSubmittingReassign(false);
    }
  };

  const filteredInterviews = interviews.filter((item) => {
    const st = (item.interview_status || item.status || "").toUpperCase();
    if (statusFilter !== "ALL" && st !== statusFilter) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const candName = `${item.candidate?.first_name || ""} ${item.candidate?.last_name || ""}`.toLowerCase();
    const candEmail = (item.candidate?.email || "").toLowerCase();
    const jobTitle = (item.job?.title || item.job_title || "").toLowerCase();
    return candName.includes(q) || candEmail.includes(q) || jobTitle.includes(q);
  });

  const stats = {
    total: interviews.length,
    scheduled: interviews.filter((i) => ["SCHEDULED", "WAITING", "IN_PROGRESS"].includes((i.interview_status || "").toUpperCase())).length,
    completed: interviews.filter((i) => (i.interview_status || "").toUpperCase() === "COMPLETED").length,
    invited: interviews.filter((i) => (i.interview_status || "").toUpperCase() === "INVITED").length,
  };

  const getStatusBadge = (status: string) => {
    const st = (status || "").toUpperCase();
    if (st === "COMPLETED") return "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (st === "SCHEDULED" || st === "WAITING") return "bg-blue-50 text-blue-700 border-blue-200";
    if (st === "IN_PROGRESS") return "bg-amber-50 text-amber-700 border-amber-200 animate-pulse";
    if (st === "INVITED") return "bg-violet-50 text-violet-700 border-violet-200";
    if (st === "DECLINED" || st === "CANCELLED") return "bg-rose-50 text-rose-700 border-rose-200";
    return "bg-slate-50 text-slate-700 border-slate-200";
  };

  return (
    <RoleGuard allowedRoles={["recruiter", "hr_manager", "hiring_manager", "admin"]}>
      <div data-tour="recruiter-interviews" className="min-h-screen bg-slate-50 py-8 px-6 font-sans">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Toast Notification */}
          {toastMsg && (
            <div
              className={`fixed top-20 right-6 z-50 px-4 py-3 rounded-xl border shadow-lg text-xs font-bold flex items-center gap-2 animate-in slide-in-from-top-2 ${
                toastMsg.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-rose-50 text-rose-800 border-rose-200"
              }`}
            >
              <CheckCircle2 size={16} />
              <span>{toastMsg.text}</span>
            </div>
          )}

          {/* Top Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-violet-600 text-xs font-bold uppercase tracking-wider">
                <Sparkles size={14} /> AI Interview Management
              </div>
              <h1 className="text-3xl font-black text-slate-900 tracking-tight mt-0.5">
                Interview Operations Console
              </h1>
              <p className="text-sm text-slate-500 font-medium">
                Monitor live AI voice interviews, review multi-metric scorecards, and manage candidate invitations.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchInterviews}
                className="border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 text-xs font-bold"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
              </Button>
              <Button
                onClick={() => router.push("/candidates")}
                className="bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-sm"
              >
                <Plus size={16} /> Schedule / Invite Candidate
              </Button>
            </div>
          </div>

          {/* Quick Metrics Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Sessions</span>
              <div className="text-2xl font-black text-slate-900 mt-1">{stats.total}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
              <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">Active / Scheduled</span>
              <div className="text-2xl font-black text-blue-700 mt-1">{stats.scheduled}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
              <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Completed</span>
              <div className="text-2xl font-black text-emerald-700 mt-1">{stats.completed}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
              <span className="text-xs font-bold text-violet-600 uppercase tracking-wider">Pending Invites</span>
              <div className="text-2xl font-black text-violet-700 mt-1">{stats.invited}</div>
            </div>
          </div>

          {/* Filters & Search */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="relative w-full md:w-80">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search candidate, role, or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-violet-500"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap w-full md:w-auto text-xs font-bold">
              {[
                { id: "ALL", label: "All" },
                { id: "SCHEDULED", label: "Scheduled" },
                { id: "INVITED", label: "Invited" },
                { id: "COMPLETED", label: "Completed" },
                { id: "CANCELLED", label: "Cancelled" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    statusFilter === tab.id
                      ? "bg-violet-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Error Notice */}
          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-2xl text-xs font-semibold flex items-center gap-2">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Interviews Grid / List */}
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200 animate-pulse" />
              ))}
            </div>
          ) : filteredInterviews.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center flex flex-col items-center justify-center shadow-sm">
              <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400 mb-3">
                <Calendar size={28} />
              </div>
              <h3 className="text-base font-bold text-slate-800">No interviews match criteria</h3>
              <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
                Try selecting a different filter or schedule a new AI interview from the Candidates directory.
              </p>
              <Button
                onClick={() => router.push("/candidates")}
                className="mt-4 bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold rounded-xl"
              >
                Browse Candidates
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredInterviews.map((item) => {
                const candName = item.candidate
                  ? `${item.candidate.first_name} ${item.candidate.last_name}`.trim()
                  : "Candidate";
                const candEmail = item.candidate?.email || "No email available";
                const jobTitle = item.job?.title || item.job_title || "Job Position";
                const statusStr = (item.interview_status || item.status || "SCHEDULED").toUpperCase();
                const roundText = item.interview_round || "TECHNICAL";
                const dateObj = item.scheduled_date ? new Date(item.scheduled_date) : null;
                const dateFormatted = dateObj
                  ? dateObj.toLocaleDateString(undefined, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  : "TBD";
                const timeFormatted = dateObj
                  ? dateObj.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  : "";

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-4 hover:shadow-md transition-shadow"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                      <div className="flex items-start gap-3.5">
                        <div className="w-11 h-11 rounded-xl bg-violet-50 text-violet-700 font-black text-sm flex items-center justify-center border border-violet-100 shrink-0">
                          {candName
                            .split(" ")
                            .map((p: string) => p[0])
                            .slice(0, 2)
                            .join("")}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900">{candName}</h3>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${getStatusBadge(
                                statusStr
                              )}`}
                            >
                              {statusStr}
                            </span>
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-md uppercase">
                              {roundText} ROUND
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 font-medium mt-0.5">{candEmail}</p>
                        </div>
                      </div>

                      {/* Right Score / Recommendation Badge */}
                      {statusStr === "COMPLETED" && item.overall_score !== null && (
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                              AI Score
                            </span>
                            <span className="text-xl font-black text-emerald-600">
                              {item.overall_score} / 100
                            </span>
                          </div>
                          {item.recommendation && (
                            <span
                              className={`px-2.5 py-1 rounded-xl text-xs font-black uppercase tracking-wider border ${
                                item.recommendation === "HIRE"
                                  ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                  : item.recommendation === "REJECT"
                                  ? "bg-rose-100 text-rose-800 border-rose-300"
                                  : "bg-blue-100 text-blue-800 border-blue-300"
                              }`}
                            >
                              {item.recommendation}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Mid Section Info */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <Briefcase size={14} className="text-slate-400" />
                        <span>
                          Role: <strong>{jobTitle}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar size={14} className="text-slate-400" />
                        <span>
                          Date: <strong>{dateFormatted}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock size={14} className="text-slate-400" />
                        <span>
                          Time: <strong>{timeFormatted}</strong>
                        </span>
                      </div>
                    </div>

                    {item.recruiter_notes && (
                      <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-600 border border-slate-100">
                        <span className="font-bold text-slate-700">Recruiter Notes:</span> {item.recruiter_notes}
                      </div>
                    )}

                    {/* Bottom Actions */}
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        {statusStr === "COMPLETED" ? (
                          <Link
                            href={`/recruiter/interviews/${item.id}`}
                            className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-1.5 shadow-sm"
                          >
                            <BarChart3 size={14} /> View AI Report & Evaluation
                          </Link>
                        ) : (
                          <button
                            onClick={() => {
                              window.open(
                                `/candidate/interviews/${item.id}`,
                                "_blank",
                                "width=1280,height=800,scrollbars=yes,resizable=yes"
                              );
                            }}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                          >
                            <Video size={14} /> Enter Room (Monitor / Conduct)
                          </button>
                        )}

                        <button
                          onClick={() => handleOpenReassign(item)}
                          className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-colors cursor-pointer"
                        >
                          Reschedule
                        </button>
                      </div>

                      <div className="text-[11px] text-slate-400 font-medium">
                        ID: <span className="font-mono">{item.id.slice(0, 8)}...</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Reschedule Modal */}
          {showReassignModal && (
            <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 max-w-md w-full space-y-5 animate-in zoom-in-95">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Calendar size={18} className="text-violet-600" /> Reschedule Interview
                  </h3>
                  <button
                    onClick={() => setShowReassignModal(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-4 text-xs font-medium text-slate-700">
                  <div className="space-y-1.5">
                    <label className="font-bold">Interview Date</label>
                    <input
                      type="date"
                      value={reassignDate}
                      onChange={(e) => setReassignDate(e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold">Interview Time</label>
                    <input
                      type="time"
                      value={reassignTime}
                      onChange={(e) => setReassignTime(e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold">Interview Round</label>
                    <select
                      value={reassignRound}
                      onChange={(e) => setReassignRound(e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="HR">HR Round</option>
                      <option value="TECHNICAL">Technical Round</option>
                      <option value="PROBLEM_SOLVING">Problem Solving</option>
                      <option value="BEHAVIORAL">Behavioral</option>
                      <option value="FINAL">Final Executive Round</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold">Notes for Candidate</label>
                    <textarea
                      rows={2}
                      value={reassignNotes}
                      onChange={(e) => setReassignNotes(e.target.value)}
                      placeholder="Optional notes or instructions..."
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl resize-none"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => setShowReassignModal(false)}
                    className="flex-1 text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleConfirmReassign}
                    disabled={submittingReassign || !reassignDate}
                    className="flex-1 bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold"
                  >
                    {submittingReassign ? "Updating..." : "Save Schedule"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}

