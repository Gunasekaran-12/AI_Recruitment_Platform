"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  User,
  Briefcase,
  Calendar,
  Clock,
  Sparkles,
  BarChart3,
  MessageSquareText,
  FileText,
  Loader2,
  Check,
  Building,
  ShieldAlert,
  ShieldCheck
} from "lucide-react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { Button } from "@/components/Button/Button";
import { useAuth } from "@/hooks/useAuth";
import { InterviewService } from "@/services/interview.service";

import { JobApplicationService } from "@/services/job-application.service";

export default function RecruiterInterviewEvaluationPage() {
  const params = useParams();
  const interviewId = params?.id as string;
  const router = useRouter();
  const { user } = useAuth();

  const [interview, setInterview] = useState<any>(null);
  const [evaluation, setEvaluation] = useState<any>(null);
  const [transcriptItems, setTranscriptItems] = useState<any[]>([]);
  const [proctoringEvents, setProctoringEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [appStatus, setAppStatus] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    if (!interviewId) return;

    const fetchData = async () => {
      try {
        setLoading(true);
        setError("");

        // Fetch interview details
        const detailsRes: any = await InterviewService.getInterviewDetails(interviewId);
        setInterview(detailsRes);
        if (detailsRes?.application_id) {
          try {
            const appRes: any = await JobApplicationService.getApplicationDetails(detailsRes.application_id);
            setAppStatus(appRes.status);
          } catch (e) {
            console.warn("Could not fetch application status", e);
          }
        }

        // Fetch evaluation
        try {
          const evalRes: any = await InterviewService.getInterviewEvaluation(interviewId);
          setEvaluation(evalRes);
        } catch (e) {
          console.warn("Evaluation report not yet generated or missing.", e);
        }

        // Fetch turn-by-turn transcript
        try {
          const transcriptRes: any = await InterviewService.getInterviewTranscript(interviewId);
          setTranscriptItems(transcriptRes.items || []);
        } catch (e) {
          console.warn("Transcript not available.", e);
        }

        // Fetch proctoring events
        try {
          const eventsRes: any = await InterviewService.getInterviewEvents(interviewId);
          setProctoringEvents(Array.isArray(eventsRes) ? eventsRes : []);
        } catch (e) {
          console.warn("Proctoring events not available.", e);
        }
      } catch (err: any) {
        console.error("Failed to load recruiter interview evaluation", err);
        setError(err.message || "Failed to load interview results.");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [interviewId]);

  const handleHumanDecision = async (decision: "RECOMMEND_NEXT_ROUND" | "NEEDS_REVIEW" | "NOT_RECOMMENDED") => {
    try {
      setUpdatingStatus(true);
      setError("");
      await InterviewService.submitDecision(interviewId, decision);
      setInterview((prev: any) => ({ ...prev, recommendation: decision }));
    } catch (err: any) {
      setError(err?.message || "Failed to record decision.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleReviewProctoringEvent = async (
    eventId: string,
    processing_status: "DISMISSED" | "CONFIRMED" | "APPEAL_ACCEPTED" | "APPEAL_REJECTED"
  ) => {
    try {
      const updated = await InterviewService.reviewEvent(interviewId, eventId, processing_status);
      setProctoringEvents((prev) => prev.map((ev) => (ev.id === eventId ? updated : ev)));
      const refreshedInterview: any = await InterviewService.getInterviewDetails(interviewId).catch(() => null);
      if (refreshedInterview) setInterview(refreshedInterview);
    } catch (err: any) {
      setError(err?.message || "Failed to review proctoring event.");
    }
  };

  const handleDecision = async (decisionStatus: "HIRED" | "REJECTED") => {
    if (!interview?.application_id) {
      setError("No linked job application found for this interview.");
      return;
    }
    try {
      setUpdatingStatus(true);
      setError("");
      if (decisionStatus === "HIRED") {
        await JobApplicationService.hireCandidate(
          interview.application_id,
          `Candidate selected via AI Interview Evaluation. Overall Score: ${evaluation?.overall_score || interview?.overall_score || 0}/100`
        );
      } else {
        await JobApplicationService.rejectCandidate(
          interview.application_id,
          `Candidate rejected based on AI Interview Evaluation.`,
          `Did not meet interview evaluation benchmarks.`
        );
      }
      setAppStatus(decisionStatus);
    } catch (err: any) {
      console.error("Failed to update status", err);
      setError(err.message || "Failed to update decision.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center space-y-4">
        <Loader2 size={40} className="animate-spin text-violet-600" />
        <p className="text-sm font-semibold text-slate-500">Loading AI Interview Evaluation...</p>
      </div>
    );
  }

  const overallScore = evaluation?.overall_score || interview?.overall_score || 0;
  const techScore = evaluation?.technical_score || interview?.technical_score || 0;
  const commScore = evaluation?.communication_score || interview?.communication_score || 0;
  const probScore = evaluation?.problem_solving_score || interview?.problem_solving_score || 0;
  const relScore = evaluation?.relevance_score || 0;
  const recBadge = evaluation?.recommendation || interview?.recommendation || "RECOMMEND";

  return (
    <RoleGuard allowedRoles={["recruiter", "hr_manager", "hiring_manager", "admin"]}>
      <div className="min-h-screen bg-slate-50 py-8 px-6">
        <div className="max-w-6xl mx-auto space-y-6">
          
          {/* Top Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
            <div className="flex items-center gap-4">
              <button
                onClick={() => router.back()}
                className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl transition-colors"
              >
                <ArrowLeft size={20} />
              </button>
              <div>
                <span className="text-xs font-bold text-violet-600 uppercase tracking-wider">
                  Recruiter Evaluation Report
                </span>
                <h1 className="text-2xl font-black text-slate-900 mt-0.5">
                  AI Interview Results
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                recBadge.includes("RECOMMEND")
                  ? "bg-emerald-100 text-emerald-700 border border-emerald-300"
                  : "bg-amber-100 text-amber-700 border border-amber-300"
              }`}>
                Recommendation: {recBadge.replace("_", " ")}
              </span>

              {appStatus === "HIRED" ? (
                <span className="px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-600 text-white">
                  HIRED
                </span>
              ) : appStatus === "REJECTED" ? (
                <span className="px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-rose-600 text-white">
                  REJECTED
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-violet-300 text-violet-700 hover:bg-violet-50 font-bold text-xs"
                    onClick={() => handleHumanDecision("RECOMMEND_NEXT_ROUND")}
                    disabled={updatingStatus}
                  >
                    Next Round
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-amber-300 text-amber-700 hover:bg-amber-50 font-bold text-xs"
                    onClick={() => handleHumanDecision("NEEDS_REVIEW")}
                    disabled={updatingStatus}
                  >
                    Needs Review
                  </Button>
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
                    onClick={() => handleDecision("HIRED")}
                    disabled={updatingStatus}
                  >
                    Hire
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-rose-300 text-rose-700 hover:bg-rose-50 font-bold text-xs"
                    onClick={() => handleDecision("REJECTED")}
                    disabled={updatingStatus}
                  >
                    Reject
                  </Button>
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl p-4 text-sm font-semibold">
              {error}
            </div>
          )}

          {/* Pending Interview Banner (if interview not completed yet) */}
          {interview?.interview_status !== "COMPLETED" && (
            <div className="bg-amber-50 border border-amber-200 rounded-3xl p-6 flex items-start gap-4 shadow-sm">
              <Clock className="text-amber-600 shrink-0 mt-1" size={24} />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-amber-900">
                  Interview Status: {interview?.interview_status || "SCHEDULED"}
                </h3>
                <p className="text-sm text-amber-700">
                  The candidate has not yet concluded their AI voice interview session. Once completed, the automated multi-metric score breakdown, candidate strengths, areas for improvement, executive AI summary, and complete turn-by-turn spoken transcript will be available here.
                </p>
                <div className="pt-2 flex items-center gap-3">
                  <span className="text-xs font-semibold text-amber-800 bg-amber-100/80 px-3 py-1 rounded-full">
                    Scheduled For: {interview?.scheduled_date ? new Date(interview.scheduled_date).toLocaleString() : "TBD"}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Key Overview Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* Candidate Details Card */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-sm">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                <User size={16} className="text-violet-600" /> Candidate Info
              </h3>
              <div>
                <h4 className="text-xl font-bold text-slate-900">
                  {interview?.candidate?.first_name} {interview?.candidate?.last_name}
                </h4>
                <p className="text-xs text-slate-500 mt-1">{interview?.candidate?.email}</p>
              </div>
              <div className="text-xs text-slate-600 border-t border-slate-100 pt-3 flex items-center gap-2">
                <Briefcase size={14} className="text-slate-400" />
                <span>Job: <strong>{interview?.job?.title || "Role"}</strong></span>
              </div>
            </div>

            {/* Overall Score Card */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 flex flex-col items-center justify-center text-center shadow-sm">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Overall Score</span>
              <div className="text-5xl font-black text-violet-600">{overallScore}</div>
              <span className="text-xs font-semibold text-slate-500 mt-2">out of 100 points</span>
            </div>

            {/* Session Metadata Card */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-3 shadow-sm">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                <Clock size={16} className="text-violet-600" /> Session Details
              </h3>
              <div className="space-y-2 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span className="text-slate-400">Status:</span>
                  <span className="font-bold text-slate-800">{interview?.interview_status || "Completed"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Duration:</span>
                  <span className="font-bold text-slate-800">{interview?.duration ? `${Math.round(interview.duration / 60)} mins` : "N/A"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Date:</span>
                  <span className="font-bold text-slate-800">{interview?.completed_at ? new Date(interview.completed_at).toLocaleDateString() : "N/A"}</span>
                </div>
              </div>
            </div>

          </div>

          {/* Multi-Metric Scores Breakdown */}
          <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-6">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 size={20} className="text-violet-600" /> AI Metric Scores
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {[
                { label: "Technical Knowledge", score: techScore, color: "bg-violet-600" },
                { label: "Communication", score: commScore, color: "bg-emerald-600" },
                { label: "Problem Solving", score: probScore, color: "bg-blue-600" },
                { label: "Job Relevance", score: relScore, color: "bg-indigo-600" }
              ].map((m, idx) => (
                <div key={idx} className="bg-slate-50 rounded-2xl p-4 border border-slate-100 space-y-2">
                  <span className="text-xs font-bold text-slate-500">{m.label}</span>
                  <div className="flex items-center justify-between">
                    <span className="text-2xl font-black text-slate-900">{m.score}%</span>
                  </div>
                  <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                    <div className={`${m.color} h-full transition-all duration-500`} style={{ width: `${m.score}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* AI Summary, Strengths & Weaknesses */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Strengths */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-sm">
              <h3 className="text-base font-bold text-emerald-700 flex items-center gap-2">
                <CheckCircle2 size={20} /> Candidate Strengths
              </h3>
              <ul className="space-y-2 text-sm text-slate-700">
                {(evaluation?.strengths || ["Demonstrates solid technical communication", "Relevant domain background"]).map((str: string, i: number) => (
                  <li key={i} className="flex items-start gap-2 bg-emerald-50/60 p-3 rounded-xl border border-emerald-100">
                    <Check size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span>{str}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Areas for Improvement */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-sm">
              <h3 className="text-base font-bold text-amber-700 flex items-center gap-2">
                <AlertTriangle size={20} /> Areas for Improvement
              </h3>
              <ul className="space-y-2 text-sm text-slate-700">
                {(evaluation?.weaknesses || ["Can elaborate more on quantitative metrics"]).map((w: string, i: number) => (
                  <li key={i} className="flex items-start gap-2 bg-amber-50/60 p-3 rounded-xl border border-amber-100">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0 mt-2" />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </div>

          </div>

          {/* Comprehensive Executive Summary */}
          {evaluation?.summary && (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Sparkles size={20} className="text-violet-600" /> Executive AI Summary
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-100">
                {evaluation.summary}
              </p>
            </div>
          )}

          {/* Suggested Follow-up Topics & Per-Question Evaluation */}
          {evaluation?.decision_tree_json?.suggested_followup_topics?.length > 0 && (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Sparkles size={18} className="text-violet-600" /> Suggested Hiring Team Follow-Up Topics
              </h3>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-sm text-slate-700">
                {evaluation.decision_tree_json.suggested_followup_topics.map((topic: string, idx: number) => (
                  <li key={idx} className="p-3 rounded-xl bg-violet-50/50 border border-violet-100 font-medium">
                    • {topic}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Integrity & Proctoring Signals Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                {proctoringEvents.length === 0 ? (
                  <ShieldCheck size={20} className="text-emerald-600" />
                ) : (
                  <ShieldAlert size={20} className="text-amber-600" />
                )}
                Integrity & Proctoring Signals
              </h3>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200">
                  Integrity Score: {typeof interview?.integrity_score === "number" ? interview.integrity_score.toFixed(0) : 100}/100
                </span>
                <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                  proctoringEvents.length === 0
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-amber-100 text-amber-700"
                }`}>
                  {proctoringEvents.length === 0 ? "High Integrity" : `${proctoringEvents.length} Signals Logged`}
                </span>
              </div>
            </div>

            {proctoringEvents.length === 0 ? (
              <p className="text-sm text-slate-600 bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100 flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                No tab switches, face anomalies, or integrity concerns detected during the interview session.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                    <span className="text-xs text-slate-500 font-medium">Focus / Visibility / Fullscreen</span>
                    <p className="text-lg font-bold text-slate-800">
                      {proctoringEvents.filter((e) => {
                        const t = (e.event_type || "").toUpperCase();
                        return t.includes("TAB") || t.includes("FOCUS") || t.includes("VISIBILITY") || t.includes("FULLSCREEN");
                      }).length}
                    </p>
                  </div>
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                    <span className="text-xs text-slate-500 font-medium">Visual / Face Signals</span>
                    <p className="text-lg font-bold text-slate-800">
                      {proctoringEvents.filter((e) => {
                        const t = (e.event_type || "").toUpperCase();
                        return t.includes("FACE") || t.includes("FRAME") || t.includes("ATTENTION");
                      }).length}
                    </p>
                  </div>
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                    <span className="text-xs text-slate-500 font-medium">Technical / Audio Signals</span>
                    <p className="text-lg font-bold text-slate-800">
                      {proctoringEvents.filter((e) => {
                        const t = (e.event_type || "").toUpperCase();
                        return t.includes("CAMERA") || t.includes("MICROPHONE") || t.includes("SCREEN_SHARE") || t.includes("VOICE") || t.includes("SILENCE") || t.includes("NETWORK") || t.includes("WEBSOCKET");
                      }).length}
                    </p>
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto space-y-2">
                  {proctoringEvents.map((ev, i) => {
                    const cat = ev?.event_metadata?.category || "";
                    const isTech = cat === "technical_interruption";
                    return (
                    <div key={ev.id || i} className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`w-2 h-2 rounded-full ${ev.severity === "high" ? "bg-rose-500" : ev.severity === "medium" ? "bg-amber-500" : "bg-slate-400"}`} />
                          <span className="font-bold text-slate-800 uppercase">{ev.event_type?.replace(/_/g, " ")}</span>
                          {cat && (
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${isTech ? "bg-blue-100 text-blue-700" : "bg-slate-200 text-slate-700"}`}>
                              {isTech ? "Technical Failure" : cat.replace(/_/g, " ")}
                            </span>
                          )}
                          {typeof ev.confidence_score === "number" && (
                            <span className="px-2 py-0.5 bg-slate-200/70 rounded text-[10px] font-mono text-slate-700">
                              {(ev.confidence_score * 100).toFixed(0)}% conf
                            </span>
                          )}
                          <span className="px-2 py-0.5 bg-violet-100 text-violet-700 rounded text-[10px] font-bold">
                            {ev.processing_status || "RECORDED"}
                          </span>
                          {ev.description && <span className="text-slate-500">({ev.description})</span>}
                        </div>
                        <span className="text-slate-400 shrink-0">
                          {ev.occurred_at ? new Date(ev.occurred_at).toLocaleTimeString() : ev.created_at ? new Date(ev.created_at).toLocaleTimeString() : ""}
                        </span>
                      </div>
                      {ev.candidate_explanation && (
                        <div className="bg-white p-2.5 rounded-lg border border-amber-200 text-slate-700">
                          <strong>Candidate Appeal:</strong> {ev.candidate_explanation}
                        </div>
                      )}
                      {ev.id && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            onClick={() => handleReviewProctoringEvent(ev.id, ev.candidate_explanation ? "APPEAL_ACCEPTED" : "DISMISSED")}
                            className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg font-bold text-[11px] cursor-pointer"
                          >
                            {ev.candidate_explanation ? "Accept Appeal & Restore" : "Dismiss Signal"}
                          </button>
                          {ev.candidate_explanation && (
                            <button
                              onClick={() => handleReviewProctoringEvent(ev.id, "APPEAL_REJECTED")}
                              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-bold text-[11px] cursor-pointer"
                            >
                              Reject Appeal
                            </button>
                          )}
                          <button
                            onClick={() => handleReviewProctoringEvent(ev.id, "CONFIRMED")}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg font-bold text-[11px] cursor-pointer"
                          >
                            Confirm Log
                          </button>
                        </div>
                      )}
                    </div>
                  );})}
                </div>
              </div>
            )}
          </div>

          {/* Complete Q&A Transcript */}
          <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-6">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <MessageSquareText size={20} className="text-violet-600" /> Complete Turn-by-Turn Q&A Transcript
            </h3>

            {transcriptItems.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6">No transcript items recorded.</p>
            ) : (
              <div className="space-y-6">
                {transcriptItems.map((item, idx) => (
                  <div key={idx} className="bg-slate-50 rounded-2xl p-5 border border-slate-100 space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-500 font-bold border-b border-slate-200 pb-2">
                      <span className="text-violet-600 uppercase">Question {item.sequence_number} ({item.question_type})</span>
                      <span>{item.created_at ? new Date(item.created_at).toLocaleTimeString() : ""}</span>
                    </div>

                    <div className="text-sm font-semibold text-slate-900">
                      Q: {item.question_text}
                    </div>

                    <div className="text-sm text-slate-700 bg-white p-3.5 rounded-xl border border-slate-200">
                      <strong>Candidate Answer:</strong> {item.answer_text || <span className="italic text-slate-400">No spoken answer recorded.</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    </RoleGuard>
  );
}
