"use client";

import React, { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  User,
  Sparkles,
  BarChart3,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  FileText,
} from "lucide-react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { Button } from "@/components/Button/Button";
import { InterviewService } from "@/services/interview.service";

export default function CandidateComparisonPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawIds = searchParams?.get("ids") || "";
  const interviewIds = rawIds ? rawIds.split(",").filter(Boolean) : [];

  const [comparisons, setComparisons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (interviewIds.length === 0) {
      setLoading(false);
      return;
    }

    const fetchComparisons = async () => {
      try {
        setLoading(true);
        setError("");
        const results = await Promise.all(
          interviewIds.map(async (id) => {
            try {
              const details = await InterviewService.getInterviewDetails(id);
              const evalRes = await InterviewService.getInterviewEvaluation(id).catch(() => null);
              const events = await InterviewService.getInterviewEvents(id).catch(() => []);
              return { id, details, evaluation: evalRes, events: Array.isArray(events) ? events : [] };
            } catch (e) {
              return { id, error: "Failed to load candidate interview" };
            }
          })
        );
        setComparisons(results);
      } catch (err: any) {
        setError(err.message || "Failed to load comparison data");
      } finally {
        setLoading(false);
      }
    };

    fetchComparisons();
  }, [rawIds]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center space-y-4">
        <Loader2 size={40} className="animate-spin text-violet-600" />
        <p className="text-sm font-semibold text-slate-500">Loading Candidate Comparison Matrix...</p>
      </div>
    );
  }

  return (
    <RoleGuard allowedRoles={["recruiter", "hr_manager", "hiring_manager", "admin"]}>
      <div className="min-h-screen bg-slate-50 py-8 px-6">
        <div className="max-w-7xl mx-auto space-y-6">

          {/* Header */}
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
                  Recruiter Intelligence
                </span>
                <h1 className="text-2xl font-black text-slate-900 mt-0.5">
                  Side-by-Side Candidate Comparison
                </h1>
              </div>
            </div>
          </div>

          {interviewIds.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center">
              <BarChart3 size={40} className="mx-auto text-slate-300 mb-3" />
              <h3 className="text-lg font-bold text-slate-800">No Candidates Selected</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                Pass interview IDs in the query string (e.g. <code>?ids=id1,id2</code>) to compare candidates.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {comparisons.map((item, idx) => {
                if (item.error) {
                  return (
                    <div key={idx} className="bg-white p-6 rounded-3xl border border-red-200 text-red-600">
                      <p className="font-bold text-sm">{item.error}</p>
                    </div>
                  );
                }

                const d = item.details || {};
                const ev = item.evaluation || {};
                const overallScore = ev.overall_score || d.overall_score || 0;
                const techScore = ev.technical_score || d.technical_score || 0;
                const commScore = ev.communication_score || d.communication_score || 0;
                const probScore = ev.problem_solving_score || d.problem_solving_score || 0;
                const integrityScore = 100 - (item.events.length * 10);

                return (
                  <div key={item.id} className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-6 flex flex-col justify-between hover:shadow-md transition-shadow">
                    <div className="space-y-4">
                      {/* Candidate Header */}
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-violet-100 text-violet-700 flex items-center justify-center font-black text-lg">
                          {d.candidate_name ? d.candidate_name[0] : "C"}
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-900 text-lg">{d.candidate_name || "Candidate"}</h3>
                          <p className="text-xs text-slate-500 font-medium">{d.candidate_email || "N/A"}</p>
                        </div>
                      </div>

                      {/* Overall Score Badge */}
                      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Overall Score</p>
                          <p className="text-3xl font-black text-violet-600 mt-0.5">{overallScore}<span className="text-sm font-semibold text-slate-400">/100</span></p>
                        </div>
                        <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                          overallScore >= 80 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                        }`}>
                          {ev.recommendation || "RECOMMEND"}
                        </span>
                      </div>

                      {/* Score Metrics */}
                      <div className="space-y-3 pt-2">
                        <div>
                          <div className="flex justify-between text-xs font-semibold mb-1">
                            <span className="text-slate-600">Technical Skill</span>
                            <span className="text-slate-900 font-bold">{techScore}%</span>
                          </div>
                          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div className="bg-violet-600 h-full rounded-full" style={{ width: `${techScore}%` }} />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-xs font-semibold mb-1">
                            <span className="text-slate-600">Communication</span>
                            <span className="text-slate-900 font-bold">{commScore}%</span>
                          </div>
                          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div className="bg-indigo-600 h-full rounded-full" style={{ width: `${commScore}%` }} />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-xs font-semibold mb-1">
                            <span className="text-slate-600">Problem Solving</span>
                            <span className="text-slate-900 font-bold">{probScore}%</span>
                          </div>
                          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${probScore}%` }} />
                          </div>
                        </div>
                      </div>

                      {/* Integrity Score */}
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-xs font-semibold">
                        <span className="flex items-center gap-1.5 text-slate-700">
                          <ShieldCheck size={16} className="text-emerald-600" />
                          Proctoring Integrity
                        </span>
                        <span className="font-bold text-slate-900">{Math.max(0, integrityScore)}%</span>
                      </div>
                    </div>

                    <Button
                      onClick={() => router.push(`/recruiter/interviews/${item.id}`)}
                      className="w-full bg-violet-600 hover:bg-violet-700 text-white font-bold py-2.5 rounded-xl text-sm"
                    >
                      View Full Evaluation
                    </Button>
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
