"use client";

import React, { useState, useEffect, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Sparkles, Compass, CheckCircle2, ChevronLeft, ChevronRight, X,
  ArrowRight, HelpCircle, Send, Loader2, RotateCcw, MapPin,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { OnboardingService, type OnboardingStatus, type AssistantResponse } from "@/services/onboarding.service";
import { Button } from "@/components/Button/Button";

const ROLE_QUICK_QUESTIONS: Record<string, string[]> = {
  candidate: [
    "How do I apply for a job?",
    "Where do I upload my resume?",
    "How do I accept an interview invitation?",
    "Where can I find interview results?",
  ],
  recruiter: [
    "How do I create a job posting?",
    "How do I review candidates?",
    "How do I schedule an interview?",
    "Where can I find interview results?",
  ],
  hr_manager: [
    "How do I review candidates?",
    "Where can I find interview results?",
    "How do I approve hiring decisions?",
  ],
  hiring_manager: [
    "How do I review candidates?",
    "Where can I find interview results?",
  ],
  admin: [
    "How do I provision HR or Hiring Manager roles?",
    "Where are security audit logs?",
  ],
};

export const OnboardingManager: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [status, setStatus] = useState<OnboardingStatus | null>(null);
  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null);

  // Contextual Assistant Drawer State
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState<Array<{
    speaker: "user" | "assistant";
    text: string;
    links?: Array<{ label: string; href: string }>;
  }>>([]);

  const fetchOnboarding = useCallback(async () => {
    if (!isAuthenticated || !user?.id) return;
    try {
      const data = await OnboardingService.getStatus();
      setStatus(data);
    } catch {
      // Non-fatal
    }
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    fetchOnboarding();
  }, [fetchOnboarding, pathname]);

  // Listen for custom restart event from Settings / Help
  useEffect(() => {
    const handler = () => {
      OnboardingService.restartTour()
        .then((updated) => setStatus(updated))
        .catch(() => {});
    };
    window.addEventListener("recruitai:restart-tour", handler);
    return () => window.removeEventListener("recruitai:restart-tour", handler);
  }, []);

  const currentStepIdx = status ? Math.min(status.current_step || 0, Math.max(0, status.steps.length - 1)) : 0;
  const activeStep = status?.steps?.[currentStepIdx];
  const isGuidedActive = Boolean(status && status.choice === "guided" && !status.skipped && !status.completed && activeStep);

  // Highlight DOM target element during guided walkthrough
  useEffect(() => {
    if (!isGuidedActive || !activeStep?.target_selector) {
      setHighlightRect(null);
      return;
    }
    const updateRect = () => {
      const el = document.querySelector(activeStep.target_selector);
      if (el) {
        setHighlightRect(el.getBoundingClientRect());
      } else {
        setHighlightRect(null);
      }
    };
    updateRect();
    window.addEventListener("resize", updateRect);
    window.addEventListener("scroll", updateRect, true);
    return () => {
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("scroll", updateRect, true);
    };
  }, [isGuidedActive, activeStep?.target_selector, pathname]);

  const handleWelcomeChoice = async (choice: "guided" | "self_served") => {
    try {
      const updated = await OnboardingService.updateStatus({
        prompted: true,
        choice,
        skipped: choice === "self_served",
        current_step: 0,
      });
      setStatus(updated);
    } catch {}
  };

  const handleStepNav = async (nextIdx: number) => {
    if (!status) return;
    const bounded = Math.max(0, Math.min(nextIdx, status.steps.length - 1));
    try {
      const updated = await OnboardingService.updateStatus({ current_step: bounded });
      setStatus(updated);
    } catch {}
  };

  const handleSkipTour = async () => {
    try {
      const updated = await OnboardingService.updateStatus({ skipped: true });
      setStatus(updated);
    } catch {}
  };

  const handleFinishTour = async () => {
    try {
      const updated = await OnboardingService.updateStatus({ skipped: true });
      setStatus(updated);
    } catch {}
  };

  const handleDismissBanner = async () => {
    try {
      const updated = await OnboardingService.updateStatus({ dismissed_banner: true });
      setStatus(updated);
    } catch {}
  };

  const handleAsk = async (qText?: string) => {
    const query = (qText ?? question).trim();
    if (!query) return;
    setAssistantMessages((m) => [...m, { speaker: "user", text: query }]);
    if (!qText) setQuestion("");
    setAsking(true);
    try {
      const res: AssistantResponse = await OnboardingService.askAssistant(query, pathname || undefined);
      setAssistantMessages((m) => [...m, { speaker: "assistant", text: res.answer, links: res.links }]);
    } catch (err: any) {
      setAssistantMessages((m) => [...m, { speaker: "assistant", text: err?.message || "Unable to respond right now." }]);
    } finally {
      setAsking(false);
    }
  };

  if (!isAuthenticated || !user || !status) return null;

  const role = status.role || "candidate";
  const quickQuestions = ROLE_QUICK_QUESTIONS[role] || ROLE_QUICK_QUESTIONS.candidate;

  return (
    <>
      {/* 1. Contextual Progress / Next-Step Strip (Real Backend Progress) */}
      {!status.dismissed_banner && status.next_step && (
        <div className="bg-gradient-to-r from-violet-50 via-indigo-50/70 to-white border-b border-violet-100 px-4 md:px-6 py-2.5">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-600 text-white font-bold text-[10px] uppercase tracking-wider">
                <Compass size={12} /> Setup {status.progress_pct}%
              </span>
              <span className="font-semibold text-slate-700">
                Next step: <strong className="text-slate-900">{status.next_step.title}</strong>
              </span>
              <span className="text-slate-500 hidden sm:inline">
                ({status.completed_count} of {status.total_steps} milestones completed)
              </span>
            </div>
            <div className="flex items-center gap-2">
              {pathname !== status.next_step.href && (
                <button
                  onClick={() => router.push(status.next_step!.href)}
                  className="px-3 py-1 bg-violet-600 hover:bg-violet-700 text-white font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                >
                  {status.next_step.cta} <ArrowRight size={12} />
                </button>
              )}
              <button
                onClick={() => {
                  OnboardingService.restartTour().then(setStatus).catch(() => {});
                }}
                className="px-2.5 py-1 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 font-semibold rounded-lg cursor-pointer"
              >
                Guided Tour
              </button>
              <button
                onClick={handleDismissBanner}
                title="Hide progress strip"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. First-Time Welcome Modal */}
      {!status.prompted && (
        <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full p-7 space-y-5 text-center">
            <div className="w-14 h-14 rounded-2xl bg-violet-100 text-violet-600 flex items-center justify-center mx-auto">
              <Sparkles size={28} />
            </div>
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-violet-600">
                {role.replace("_", " ")} Onboarding
              </span>
              <h2 className="text-xl font-black text-slate-900">
                Welcome to AI Recruitment Platform!
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Is this your first time using the platform? Choose an interactive role-specific walkthrough or jump straight in. You can restart the tour anytime from Settings or Help.
              </p>
            </div>
            <div className="space-y-2.5 pt-2">
              <Button
                fullWidth
                onClick={() => handleWelcomeChoice("guided")}
                className="bg-violet-600 hover:bg-violet-700 text-white font-bold py-3 rounded-xl"
              >
                Yes, guide me ({status.total_steps}-step walkthrough)
              </Button>
              <Button
                fullWidth
                variant="outline"
                onClick={() => handleWelcomeChoice("self_served")}
                className="border-slate-200 text-slate-700 font-semibold py-2.5 rounded-xl"
              >
                No, I know how to use the platform
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Interactive Walkthrough Spotlight & Floating Guide Card */}
      {isGuidedActive && activeStep && (
        <>
          {highlightRect && (
            <div
              className="fixed z-[60] pointer-events-none rounded-2xl ring-4 ring-violet-500 ring-offset-2 transition-all duration-300"
              style={{
                top: Math.max(8, highlightRect.top - 4),
                left: Math.max(8, highlightRect.left - 4),
                width: highlightRect.width + 8,
                height: highlightRect.height + 8,
              }}
            />
          )}

          <div className="fixed bottom-20 right-5 z-[65] w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-violet-200 p-5 space-y-3.5 animate-in slide-in-from-bottom-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-violet-600 uppercase tracking-wider flex items-center gap-1.5">
                <MapPin size={12} /> Step {currentStepIdx + 1} of {status.steps.length}
              </span>
              <div className="flex items-center gap-2">
                {activeStep.is_completed && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                    <CheckCircle2 size={11} /> Completed
                  </span>
                )}
                <button
                  onClick={handleSkipTour}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  Skip
                </button>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-slate-900">{activeStep.title}</h4>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{activeStep.description}</p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => handleStepNav(currentStepIdx - 1)}
                disabled={currentStepIdx === 0}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 disabled:opacity-40 hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft size={13} /> Previous
              </button>

              <div className="flex items-center gap-1.5">
                {pathname !== activeStep.href && (
                  <button
                    onClick={() => router.push(activeStep.href)}
                    className="px-3 py-1.5 rounded-lg bg-violet-50 text-violet-700 hover:bg-violet-100 text-xs font-bold cursor-pointer"
                  >
                    Go to this page
                  </button>
                )}
                {currentStepIdx < status.steps.length - 1 ? (
                  <button
                    onClick={() => handleStepNav(currentStepIdx + 1)}
                    className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    Next <ChevronRight size={13} />
                  </button>
                ) : (
                  <button
                    onClick={handleFinishTour}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Finish Tour
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* 4. Floating Contextual AI Assistant */}
      <div className="fixed bottom-5 right-5 z-[68]">
        {assistantOpen ? (
          <div className="w-80 sm:w-96 bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[520px]">
            <div className="bg-slate-900 text-white px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-violet-400" />
                <div>
                  <p className="text-xs font-bold">Platform Guide Assistant</p>
                  <p className="text-[10px] text-slate-400 capitalize">{role.replace("_", " ")} Mode</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    OnboardingService.restartTour().then(setStatus).catch(() => {});
                    setAssistantOpen(false);
                  }}
                  title="Restart Guided Tour"
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={13} /> Tour
                </button>
                <button onClick={() => setAssistantOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 cursor-pointer">
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 flex-1 bg-slate-50/70">
              {assistantMessages.length === 0 ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-600 font-medium">
                    Ask a question about using AI Recruitment Platform as a <strong className="capitalize">{role.replace("_", " ")}</strong>:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {quickQuestions.map((q) => (
                      <button
                        key={q}
                        onClick={() => handleAsk(q)}
                        className="text-left text-[11px] font-semibold px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-violet-400 text-slate-700 cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                assistantMessages.map((msg, i) => (
                  <div key={i} className={`flex flex-col ${msg.speaker === "user" ? "items-end" : "items-start"}`}>
                    <div
                      className={`px-3 py-2 rounded-2xl text-xs max-w-[90%] leading-relaxed ${
                        msg.speaker === "user"
                          ? "bg-violet-600 text-white"
                          : "bg-white border border-slate-200 text-slate-700"
                      }`}
                    >
                      {msg.text}
                      {msg.links && msg.links.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-slate-100">
                          {msg.links.map((lnk) => (
                            <button
                              key={lnk.href}
                              onClick={() => router.push(lnk.href)}
                              className="px-2 py-1 rounded-lg bg-violet-50 text-violet-700 hover:bg-violet-100 font-bold text-[11px] cursor-pointer"
                            >
                              {lnk.label} →
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
              {asking && (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Loader2 size={13} className="animate-spin" /> Finding guidance...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              className="p-3 bg-white border-t border-slate-100 flex items-center gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask how to do anything..."
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs outline-none focus:border-violet-500"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="p-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white cursor-pointer"
              >
                <Send size={14} />
              </button>
            </form>
          </div>
        ) : (
          <button
            onClick={() => setAssistantOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xl border border-slate-700 cursor-pointer transition-transform hover:scale-105"
          >
            <HelpCircle size={15} className="text-violet-400" />
            <span>Help & Guide</span>
          </button>
        )}
      </div>
    </>
  );
};
