"use client";

import React, { useState, useEffect } from "react";
import { Calendar, Clock, MapPin, Video, CheckCircle2, User, Briefcase, FileText } from "lucide-react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { Button } from "@/components/Button/Button";
import { useAuth } from "@/hooks/useAuth";
import { InterviewService } from "@/services/interview.service";

export default function CandidateInterviewsPage() {
  const { user } = useAuth();
  const [interviews, setInterviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchInterviews = async () => {
      if (!user?.id) return;
      try {
        setLoading(true);
        const res: any = user.role?.toLowerCase() === "recruiter" || user.role?.toLowerCase() === "admin"
          ? await InterviewService.getRecruiterInterviews(user.id).catch(() => [])
          : await InterviewService.getCandidateInterviews(user.id).catch(() => []);
        
        const rawItems = Array.isArray(res) ? res : res?.items || [];
        
        // Group by job position to display exactly ONE card per job
        const jobMap = new Map();
        rawItems.forEach((item: any) => {
          const jobKey = item.job_id || item.job?.id || item.id;
          if (!jobMap.has(jobKey)) {
            jobMap.set(jobKey, item);
          } else {
            const existing = jobMap.get(jobKey);
            const existingStatus = (existing.interview_status || "").toUpperCase();
            const newStatus = (item.interview_status || "").toUpperCase();
            // Prefer active/scheduled status over cancelled or completed
            if ((existingStatus === "CANCELLED" || existingStatus === "COMPLETED") && newStatus !== "CANCELLED") {
              jobMap.set(jobKey, item);
            }
          }
        });
        const uniqueItems = Array.from(jobMap.values());
        setInterviews(uniqueItems);
      } catch (err: any) {
        console.error("Failed to load interviews", err);
        setError(err.message || "Failed to load interviews");
      } finally {
        setLoading(false);
      }
    };
    fetchInterviews();
  }, [user?.id, user?.role]);

  return (
    <RoleGuard allowedRoles={["candidate", "recruiter", "admin"]}>
      <div className="min-h-screen bg-slate-50 py-8 px-6">
        <div className="max-w-5xl mx-auto space-y-6">
          
          {/* Header */}
          <div>
            <h1 className="text-3xl font-black text-slate-900">Interviews</h1>
            <p className="text-sm text-slate-500 mt-1">View your scheduled video interviews and evaluation details.</p>
          </div>

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-600 rounded-xl p-4 text-sm font-semibold">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-32 bg-white rounded-2xl border border-slate-100 animate-pulse" />
              ))}
            </div>
          ) : interviews.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center flex flex-col items-center justify-center">
              <Calendar size={48} className="text-slate-300 mb-3" />
              <h3 className="text-lg font-bold text-slate-700">No interviews scheduled</h3>
              <p className="text-sm text-slate-500 max-w-sm mt-1">
                You don't have any upcoming or past interviews scheduled at this time.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {interviews.map((item) => {
                const jobTitle = item.job?.title || item.job_title || "Position Title";
                const companyName = item.company?.name || "Recruitment Partner";
                const roundText = item.interview_round || item.type || "TECHNICAL";
                const statusText = item.interview_status || item.status || "SCHEDULED";
                const dateObj = item.scheduled_date ? new Date(item.scheduled_date) : null;
                const formattedDate = dateObj ? dateObj.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "Scheduled Date";
                const formattedTime = dateObj ? dateObj.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Scheduled Time";

                const now = new Date().getTime();
                const schedTime = dateObj ? dateObj.getTime() : 0;
                const tenMinsMs = 10 * 60 * 1000;
                const isTooEarly = schedTime > 0 && now < schedTime - tenMinsMs && (statusText === "SCHEDULED" || statusText === "WAITING");
                const isExpired = schedTime > 0 && now > schedTime + tenMinsMs && (statusText === "SCHEDULED" || statusText === "WAITING");

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4 hover:shadow-md transition-shadow"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-violet-600 uppercase tracking-wider">
                            {roundText} INTERVIEW
                          </span>
                          <span className="px-2 py-0.5 bg-violet-100 text-violet-800 text-[10px] font-black rounded-md flex items-center gap-1">
                            <Video size={10} /> VIDEO
                          </span>
                        </div>
                        <h3 className="text-xl font-bold text-slate-900 mt-0.5">{jobTitle}</h3>
                        <p className="text-xs text-slate-500 font-medium">{companyName}</p>
                      </div>
                      <span className="px-3 py-1 bg-violet-50 text-violet-700 text-xs font-bold rounded-full w-fit">
                        {statusText}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600">
                      <div className="flex items-center gap-2">
                        <Calendar size={16} className="text-slate-400" />
                        <span>Date: <strong>{formattedDate}</strong></span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Clock size={16} className="text-slate-400" />
                        <span>Time: <strong>{formattedTime}</strong></span>
                      </div>

                      {item.location && (
                        <div className="flex items-center gap-2">
                          <MapPin size={16} className="text-slate-400" />
                          <span>Location: <strong>{item.location}</strong></span>
                        </div>
                      )}

                      {item.meeting_link && (
                        <div className="flex items-center gap-2 sm:col-span-2">
                          <Video size={16} className="text-violet-600" />
                          <span>Meeting Link: <a href={item.meeting_link} target="_blank" rel="noopener noreferrer" className="text-violet-600 underline font-bold">{item.meeting_link}</a></span>
                        </div>
                      )}
                    </div>

                    {item.recruiter_notes && (
                      <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-600 border border-slate-100">
                        <strong>Notes:</strong> {item.recruiter_notes}
                      </div>
                    )}

                    <div className="pt-2 flex items-center justify-between">
                      <div className="text-xs font-semibold">
                        {user?.role?.toLowerCase() === "candidate" && (
                          isTooEarly ? (
                            <span className="text-amber-600 font-bold">Room opens 10 mins before start time</span>
                          ) : isExpired ? (
                            <span className="text-rose-600 font-bold">Schedule Expired (Permitted: +/-10 mins)</span>
                          ) : (
                            <span className="text-emerald-600 font-bold">Room Access Open</span>
                          )
                        )}
                      </div>

                      {user?.role?.toLowerCase() === "candidate" ? (
                        statusText === "COMPLETED" ? (
                          <a
                            href={`/candidate/interviews/${item.id}`}
                            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-2 shadow-sm"
                          >
                            <FileText size={16} /> View AI Evaluation Results
                          </a>
                        ) : isTooEarly ? (
                          <button
                            disabled
                            className="px-5 py-2.5 bg-slate-100 text-slate-400 text-xs font-bold rounded-xl cursor-not-allowed inline-flex items-center gap-2"
                          >
                            <Video size={16} /> Room Opens Shortly
                          </button>
                        ) : isExpired ? (
                          <button
                            disabled
                            className="px-5 py-2.5 bg-rose-50 text-rose-400 text-xs font-bold rounded-xl cursor-not-allowed inline-flex items-center gap-2 border border-rose-200"
                          >
                            <Video size={16} /> Session Expired
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              window.open(`/candidate/interviews/${item.id}`, "_blank", "width=1280,height=800,scrollbars=yes,resizable=yes");
                            }}
                            className="px-5 py-2.5 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-2 shadow-sm cursor-pointer"
                          >
                            <Video size={16} /> Enter Video Interview Room
                          </button>
                        )
                      ) : (
                        <a
                          href={`/recruiter/interviews/${item.id}`}
                          className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-2 shadow-sm"
                        >
                          <FileText size={16} /> View AI Evaluation Report
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>
      </div>
    </RoleGuard>
  );
}
