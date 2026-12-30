"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Calendar,
  Clock,
  MapPin,
  Video,
  CheckCircle2,
  User,
  Briefcase,
  FileText,
  AlertCircle,
  Sparkles,
  Check,
  X,
  RefreshCw,
} from "lucide-react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { Button } from "@/components/Button/Button";
import { useAuth } from "@/hooks/useAuth";
import { InterviewService } from "@/services/interview.service";

export default function CandidateInterviewsPage() {
  const { user } = useAuth();
  const [interviews, setInterviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<any | null>(null);
  const [preferredDate, setPreferredDate] = useState("");
  const [preferredTime, setPreferredTime] = useState("10:00");
  const [candidateNotes, setCandidateNotes] = useState("");

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const fetchInterviews = useCallback(async () => {
    if (!user?.id) return;
    try {
      setLoading(true);
      setError("");
      const res: any = await InterviewService.getMyInterviews().catch(async () => {
        return user.role?.toLowerCase() === "recruiter" || user.role?.toLowerCase() === "admin"
          ? await InterviewService.getRecruiterInterviews(user.id).catch(() => [])
          : await InterviewService.getCandidateInterviews(user.id).catch(() => []);
      });

      const rawItems = Array.isArray(res) ? res : res?.items || [];

      // Group by job position to display latest active state
      const jobMap = new Map();
      rawItems.forEach((item: any) => {
        const jobKey = item.job_id || item.job?.id || item.id;
        if (!jobMap.has(jobKey)) {
          jobMap.set(jobKey, item);
        } else {
          const existing = jobMap.get(jobKey);
          const existingStatus = (existing.interview_status || "").toUpperCase();
          const newStatus = (item.interview_status || "").toUpperCase();
          if (
            (existingStatus === "CANCELLED" || existingStatus === "DECLINED" || existingStatus === "COMPLETED") &&
            newStatus !== "CANCELLED" &&
            newStatus !== "DECLINED"
          ) {
            jobMap.set(jobKey, item);
          }
        }
      });
      setInterviews(Array.from(jobMap.values()));
    } catch (err: any) {
      console.error("Failed to load interviews", err);
      setError(err.message || "Failed to load interviews");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchInterviews();
  }, [fetchInterviews]);

  const handleRespondInvitation = async (
    interviewId: string,
    action: "ACCEPT" | "DECLINE",
    customDateIso?: string,
    notes?: string
  ) => {
    try {
      setActionLoadingId(interviewId);
      await InterviewService.respondInvitation(interviewId, {
        action,
        preferred_date: customDateIso,
        notes,
      });
      showToast(
        action === "ACCEPT"
          ? "Invitation accepted! Your AI interview session is now confirmed."
          : "Invitation declined and recruiter notified.",
        "success"
      );
      setRescheduleTarget(null);
      setCandidateNotes("");
      await fetchInterviews();
    } catch (err: any) {
      showToast(err?.message || "Failed to respond to invitation", "error");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCancelInterview = async (interviewId: string) => {
    if (!window.confirm("Are you sure you want to cancel this upcoming interview?")) return;
    try {
      setActionLoadingId(interviewId);
      await InterviewService.cancelInterview(interviewId, "Cancelled by candidate");
      showToast("Interview cancelled and recruiter notified.", "success");
      await fetchInterviews();
    } catch (err: any) {
      showToast(err?.message || "Failed to cancel interview", "error");
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <RoleGuard allowedRoles={["candidate", "recruiter", "admin"]}>
      <div className="min-h-screen bg-slate-50 py-8 px-6 font-sans">
        <div className="max-w-5xl mx-auto space-y-6">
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

          {/* Header */}
          <div data-tour="interviews-portal" className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 text-violet-600 text-xs font-bold uppercase tracking-wider">
                <Sparkles size={14} /> Video Interview Portal
              </div>
              <h1 className="text-3xl font-black text-slate-900 tracking-tight mt-0.5">
                My Interviews
              </h1>
              <p className="text-sm text-slate-500 font-medium">
                Manage upcoming interview invitations, attend live AI interviews, and view evaluations.
              </p>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchInterviews}
              className="border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 text-xs font-bold"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
            </Button>
          </div>

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl p-4 text-xs font-semibold flex items-center gap-2">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-36 bg-white rounded-2xl border border-slate-200 animate-pulse" />
              ))}
            </div>
          ) : interviews.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center flex flex-col items-center justify-center shadow-sm">
              <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400 mb-3">
                <Calendar size={28} />
              </div>
              <h3 className="text-base font-bold text-slate-800">No interviews scheduled</h3>
              <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
                You do not have any active or past interviews at this time. Once recruiters review your application, invitations will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5">
              {interviews.map((item) => {
                const jobTitle = item.job?.title || item.job_title || "Position Title";
                const companyName = item.company?.name || "Hiring Company";
                const roundText = item.interview_round || item.type || "TECHNICAL";
                const statusText = (item.interview_status || item.status || "SCHEDULED").toUpperCase();
                const dateObj = item.scheduled_date ? new Date(item.scheduled_date) : null;
                const formattedDate = dateObj
                  ? dateObj.toLocaleDateString(undefined, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  : "Scheduled Date";
                const formattedTime = dateObj
                  ? dateObj.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  : "Scheduled Time";

                const isInvited = statusText === "INVITED";
                const isCompleted = statusText === "COMPLETED";

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 space-y-4 hover:shadow-md transition-shadow"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-violet-600 uppercase tracking-wider">
                            {roundText} INTERVIEW
                          </span>
                          <span className="px-2 py-0.5 bg-violet-100 text-violet-800 text-[10px] font-black rounded-md flex items-center gap-1">
                            <Video size={10} /> AI VIDEO
                          </span>
                        </div>
                        <h3 className="text-xl font-bold text-slate-900 mt-0.5">{jobTitle}</h3>
                        <p className="text-xs text-slate-500 font-medium">{companyName}</p>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold w-fit ${
                          isInvited
                            ? "bg-violet-100 text-violet-800 border border-violet-200 animate-pulse"
                            : isCompleted
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                            : "bg-blue-50 text-blue-700 border border-blue-200"
                        }`}
                      >
                        {statusText}
                      </span>
                    </div>

                    {/* Invitation Action Box */}
                    {isInvited && (
                      <div className="bg-gradient-to-r from-violet-50 to-indigo-50 border border-violet-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <span className="text-xs font-black text-violet-900 flex items-center gap-1.5">
                            <Sparkles size={14} className="text-violet-600" /> Action Required: Interview Invitation
                          </span>
                          <p className="text-xs text-violet-700 leading-relaxed">
                            The recruiter has shortlisted your profile and invited you to an AI Video Interview. Confirm your acceptance to start preparation.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            size="sm"
                            disabled={actionLoadingId === item.id}
                            onClick={() => handleRespondInvitation(item.id, "ACCEPT")}
                            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
                          >
                            <Check size={14} /> Accept Slot
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={actionLoadingId === item.id}
                            onClick={() => {
                              setRescheduleTarget(item);
                              const d = item.scheduled_date ? new Date(item.scheduled_date) : new Date();
                              setPreferredDate(d.toISOString().split("T")[0]);
                              setPreferredTime("10:00");
                            }}
                            className="border-violet-300 text-violet-700 hover:bg-violet-50 text-xs font-bold"
                          >
                            Pick Time
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={actionLoadingId === item.id}
                            onClick={() => handleRespondInvitation(item.id, "DECLINE")}
                            className="border-slate-300 text-slate-600 hover:bg-slate-100 text-xs font-bold flex items-center gap-1"
                          >
                            <X size={14} /> Decline
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <Calendar size={16} className="text-slate-400" />
                        <span>
                          Date: <strong>{formattedDate}</strong>
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Clock size={16} className="text-slate-400" />
                        <span>
                          Time: <strong>{formattedTime}</strong>
                        </span>
                      </div>

                      {item.location && (
                        <div className="flex items-center gap-2">
                          <MapPin size={16} className="text-slate-400" />
                          <span>
                            Location: <strong>{item.location}</strong>
                          </span>
                        </div>
                      )}
                    </div>

                    {item.recruiter_notes && (
                      <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-600 border border-slate-100">
                        <strong>Recruiter Instructions:</strong> {item.recruiter_notes}
                      </div>
                    )}

                    {/* Footer Actions */}
                    <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                      <div className="text-xs font-semibold">
                        {isInvited ? (
                          <span className="text-violet-600 font-bold">Please accept to unlock the interview room</span>
                        ) : isCompleted ? (
                          <span className="text-emerald-600 font-bold">Evaluation completed & submitted</span>
                        ) : (
                          <span className="text-emerald-600 font-bold flex items-center gap-1">
                            <CheckCircle2 size={13} /> Room Access Open
                          </span>
                        )}
                      </div>

                      {isCompleted ? (
                        <a
                          href={`/candidate/interviews/${item.id}`}
                          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-2 shadow-sm"
                        >
                          <FileText size={16} /> View AI Evaluation Results
                        </a>
                      ) : isInvited ? (
                        <Button
                          disabled
                          className="px-5 py-2.5 bg-slate-100 text-slate-400 text-xs font-bold rounded-xl cursor-not-allowed"
                        >
                          <Video size={16} /> Accept Invitation to Enter
                        </Button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={actionLoadingId === item.id}
                            onClick={() => handleCancelInterview(item.id)}
                            className="border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600 text-xs font-bold"
                          >
                            Cancel
                          </Button>
                          <button
                            onClick={() => {
                              window.open(
                                `/candidate/interviews/${item.id}`,
                                "_blank",
                                "width=1280,height=800,scrollbars=yes,resizable=yes"
                              );
                            }}
                            className="px-5 py-2.5 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-2 shadow-sm cursor-pointer"
                          >
                            <Video size={16} /> Enter Video Interview Room
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Time Selection Modal for Invitation Acceptance */}
        {rescheduleTarget && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-lg font-bold text-slate-900">Select Preferred Interview Time</h3>
                <button onClick={() => setRescheduleTarget(null)} className="p-1 text-slate-400 hover:text-slate-700">
                  <X size={18} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-600">Date</label>
                  <input
                    type="date"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600">Time (UTC)</label>
                  <input
                    type="time"
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Note for Recruiter (Optional)</label>
                <textarea
                  rows={2}
                  value={candidateNotes}
                  onChange={(e) => setCandidateNotes(e.target.value)}
                  placeholder="Share timezone or availability notes..."
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setRescheduleTarget(null)}>Cancel</Button>
                <Button
                  isLoading={actionLoadingId === rescheduleTarget.id}
                  onClick={() =>
                    handleRespondInvitation(
                      rescheduleTarget.id,
                      "ACCEPT",
                      preferredDate ? `${preferredDate}T${preferredTime}:00Z` : undefined,
                      candidateNotes || undefined
                    )
                  }
                >
                  Confirm & Accept
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </RoleGuard>
  );
}
