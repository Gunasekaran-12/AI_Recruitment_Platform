"use client";

import React, { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  User, MapPin, Briefcase, Mail, Phone, Globe, Edit2, Download,
  Plus, Award, BookOpen, Calendar, CheckCircle2, ExternalLink,
  X, Save, Star, Clock, Loader2, Sparkles, Upload, DollarSign,
  TrendingUp, RefreshCw, ShieldCheck, FileText
} from "lucide-react";
import { Button } from "@/components/Button/Button";
import { useAuth } from "@/hooks/useAuth";
import { CandidateService } from "@/services/candidate.service";
import { RoleGuard } from "@/components/auth/RoleGuard";

// ─── TYPES ────────────────────────────────────────────────────────────────────
interface Toast { id: number; message: string; type: "success" | "error" | "info"; }

interface CandidateProfile {
  id: string;
  candidate_id: string;
  headline: string | null;
  bio: string | null;
  preferred_roles: string[] | null;
  preferred_locations: string[] | null;
  preferred_work_mode: string | null;
  preferred_salary_min: number | null;
  preferred_salary_max: number | null;
  preferred_currency: string;
  total_experience_years: number;
  availability_status: string;
  profile_completeness: number;
  created_at: string;
  updated_at: string;
}

// ─── TOAST ────────────────────────────────────────────────────────────────────
function ToastBar({ toasts, onRemove }: { toasts: Toast[]; onRemove: (id: number) => void }) {
  return (
    <div className="fixed top-20 right-4 z-[100] space-y-2 pointer-events-none">
      {toasts.map((t) => (
        <div key={t.id} className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border text-sm font-semibold min-w-64 max-w-sm transition-all animate-in slide-in-from-right-5
          ${t.type === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : t.type === "error" ? "bg-rose-50 border-rose-200 text-rose-800" : "bg-indigo-50 border-indigo-200 text-indigo-800"}`}>
          <CheckCircle2 size={16} className="shrink-0" />
          <span className="flex-1">{t.message}</span>
          <button onClick={() => onRemove(t.id)} className="opacity-60 hover:opacity-100 cursor-pointer"><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}

// ─── CARD SECTION WRAPPER ─────────────────────────────────────────────────────
function ProfileCard({ title, icon: Icon, action, children }: {
  title: string; icon: React.ElementType; action?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-violet-50 text-violet-600 rounded-xl border border-violet-100/80">
            <Icon size={16} />
          </div>
          <h3 className="text-base font-bold text-slate-800 tracking-tight">{title}</h3>
        </div>
        {action}
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const { user } = useAuth();
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Edit States
  const [editBio, setEditBio] = useState(false);
  const [editHeadline, setEditHeadline] = useState(false);
  const [editPreferences, setEditPreferences] = useState(false);
  
  const [bioValue, setBioValue] = useState("");
  const [headlineValue, setHeadlineValue] = useState("");
  const [newRoleInput, setNewRoleInput] = useState("");

  const addToast = useCallback((message: string, type: Toast["type"] = "success") => {
    const id = Date.now();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const removeToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // Load candidate profile from backend
  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      let data: any;
      try {
        const response: any = await CandidateService.getMyProfile();
        data = response?.data ?? response;
      } catch (err: any) {
        if (err.message && (err.message.includes("Not Found") || err.message.includes("404"))) {
          const createResponse: any = await CandidateService.createProfile({
            headline: "",
            bio: "",
            preferred_roles: [],
            preferred_locations: [],
            preferred_work_mode: "remote",
            preferred_salary_min: 0,
            preferred_salary_max: 0,
            preferred_currency: "USD",
            total_experience_years: 0,
            availability_status: "available"
          });
          data = createResponse?.data ?? createResponse;
        } else {
          throw err;
        }
      }
      setProfile(data);
      setBioValue(data?.bio ?? "");
      setHeadlineValue(data?.headline ?? "");
    } catch (err: any) {
      addToast(err?.message || "Failed to load candidate profile", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const saveField = async (updates: Partial<CandidateProfile>) => {
    try {
      setSaving(true);
      const response: any = await CandidateService.updateMyProfile(updates);
      const updated = response?.data ?? response;
      setProfile((prev) => prev ? { ...prev, ...updated } : updated);
      addToast("Profile saved successfully!");
    } catch (err: any) {
      addToast(err?.message || "Failed to save profile", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSyncResume = async () => {
    try {
      setSyncing(true);
      const response: any = await CandidateService.syncResume();
      const updated = response?.data ?? response;
      setProfile(updated);
      setBioValue(updated?.bio ?? "");
      setHeadlineValue(updated?.headline ?? "");
      addToast("Profile auto-synced from resume AI analysis!", "success");
    } catch (err: any) {
      addToast(err?.message || "No analyzed resume found. Please upload a resume first.", "error");
    } finally {
      setSyncing(false);
    }
  };

  const completionPct = profile?.profile_completeness ?? 0;
  const firstName = user?.first_name ?? "";
  const lastName = user?.last_name ?? "";
  const fullName = `${firstName} ${lastName}`.trim() || user?.email || "Candidate";
  const initials = `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase() || "C";

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 size={36} className="animate-spin text-violet-600" />
          <p className="text-sm font-semibold">Loading Candidate Profile...</p>
        </div>
      </div>
    );
  }

  return (
    <RoleGuard allowedRoles={["candidate", "recruiter", "admin"]}>
      <ToastBar toasts={toasts} onRemove={removeToast} />

      <div className="min-h-screen bg-slate-50/70 pb-16 font-sans">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">

          {/* ── HERO BANNER SECTION ── */}
          <div data-tour="profile-section" className="relative bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl overflow-hidden shadow-xl border border-slate-800">
            {/* Background Decorative Lighting */}
            <div className="absolute inset-0 opacity-20 pointer-events-none">
              <div className="absolute top-0 right-1/4 w-96 h-96 bg-violet-600 rounded-full blur-3xl" />
              <div className="absolute -bottom-10 left-10 w-80 h-80 bg-indigo-500 rounded-full blur-3xl" />
            </div>

            {/* Top Pattern Header */}
            <div className="h-32 sm:h-36 bg-gradient-to-r from-violet-600/30 via-indigo-600/20 to-purple-600/30 backdrop-blur-md relative border-b border-white/10 flex items-center justify-between px-8">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-violet-200 bg-white/10 px-3 py-1.5 rounded-full border border-white/15">
                <Sparkles size={13} className="text-amber-300 animate-pulse" />
                {user?.role?.toLowerCase() === "recruiter" || user?.role?.toLowerCase() === "admin" ? "Recruiter & Hiring Profile" : "Candidate Professional Identity"}
              </div>
              
              {user?.role?.toLowerCase() === "recruiter" || user?.role?.toLowerCase() === "admin" ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => router.push("/company/profile")}
                  leftIcon={<Briefcase size={13} />}
                  className="bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs backdrop-blur-md"
                >
                  Manage Recruiter & Company Profile
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={syncing}
                  onClick={handleSyncResume}
                  leftIcon={<RefreshCw size={13} />}
                  className="bg-white/10 border-white/20 text-white hover:bg-white/20 text-xs backdrop-blur-md"
                >
                  Sync with Resume AI
                </Button>
              )}
            </div>

            {/* Profile Info Row */}
            <div className="px-6 sm:px-8 pb-8 pt-0 relative z-10">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 -mt-12 sm:-mt-14">
                
                {/* Left: Avatar & Text */}
                <div className="flex flex-col sm:flex-row items-center sm:items-end gap-6 text-center sm:text-left">
                  {/* Avatar */}
                  <div className="relative group">
                    <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-gradient-to-br from-violet-600 via-indigo-600 to-violet-800 p-1 shadow-2xl ring-4 ring-slate-900 shrink-0">
                      <div className="w-full h-full bg-slate-900 rounded-[14px] flex items-center justify-center text-white font-black text-4xl">
                        {initials}
                      </div>
                    </div>
                    <span className="absolute bottom-2 right-2 w-4 h-4 bg-emerald-500 border-2 border-slate-900 rounded-full" title="Active Candidate" />
                  </div>

                  {/* Name & Meta */}
                  <div className="space-y-1.5 pb-1">
                    <div className="flex items-center justify-center sm:justify-start gap-3 flex-wrap">
                      <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                        {fullName}
                      </h1>
                      <span className="px-3 py-0.5 bg-emerald-500/20 text-emerald-300 text-xs font-bold rounded-full border border-emerald-500/30">
                        {profile?.availability_status === "available" ? "Open to Work" : profile?.availability_status?.replace("_", " ") || "Available"}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-slate-300 max-w-xl">
                      {profile?.headline || "No headline set yet. Click Edit Profile to add a target headline."}
                    </p>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 pt-2 text-xs font-semibold text-slate-400">
                      <span className="flex items-center gap-1.5 text-slate-300">
                        <Mail size={14} className="text-violet-400" /> {user?.email}
                      </span>
                      <span className="flex items-center gap-1.5 text-slate-300">
                        <Briefcase size={14} className="text-violet-400" /> {profile?.total_experience_years || 0} Years Experience
                      </span>
                      {profile?.preferred_work_mode && (
                        <span className="flex items-center gap-1.5 text-slate-300 capitalize">
                          <Globe size={14} className="text-violet-400" /> {profile.preferred_work_mode}
                        </span>
                      )}
                      {profile?.preferred_locations?.[0] && (
                        <span className="flex items-center gap-1.5 text-slate-300">
                          <MapPin size={14} className="text-violet-400" /> {profile.preferred_locations[0]}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Actions */}
                <div className="flex items-center justify-center sm:justify-end gap-3 pb-1 shrink-0">
                  <Button
                    onClick={() => router.push("/upload")}
                    variant="outline"
                    leftIcon={<Upload size={15} />}
                    className="bg-white/10 border-white/20 text-white hover:bg-white/20 text-xs backdrop-blur-md"
                  >
                    Manage Resumes
                  </Button>
                  <Button
                    onClick={() => { setEditBio(true); setEditHeadline(true); setEditPreferences(true); }}
                    leftIcon={<Edit2 size={15} />}
                    className="bg-gradient-to-r from-violet-600 to-indigo-600 border-0 hover:from-violet-700 hover:to-indigo-700 text-xs shadow-lg shadow-violet-600/30"
                  >
                    Edit Profile
                  </Button>
                </div>

              </div>
            </div>
          </div>

          {/* ── TWO COLUMN LAYOUT ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

            {/* ── LEFT SIDEBAR ── */}
            <div className="space-y-6">

              {/* Profile Strength Card */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Profile Completeness</span>
                  <span className={`text-sm font-black px-3 py-1 rounded-full border ${completionPct >= 80 ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                    {completionPct}%
                  </span>
                </div>

                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${completionPct >= 80 ? "bg-emerald-500" : "bg-violet-600"}`}
                    style={{ width: `${completionPct}%` }}
                  />
                </div>

                <div className="space-y-2 pt-2">
                  {[
                    { label: "Headline set", done: !!profile?.headline },
                    { label: "Professional Bio added", done: !!profile?.bio },
                    { label: "Target Roles specified", done: (profile?.preferred_roles?.length ?? 0) > 0 },
                    { label: "Location preference", done: (profile?.preferred_locations?.length ?? 0) > 0 },
                    { label: "Experience logged", done: (profile?.total_experience_years ?? 0) > 0 },
                  ].map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs font-semibold text-slate-600">
                      <span className="flex items-center gap-2">
                        <CheckCircle2 size={15} className={item.done ? "text-emerald-500" : "text-slate-300"} />
                        {item.label}
                      </span>
                      <span className={item.done ? "text-emerald-600 font-bold" : "text-slate-400"}>
                        {item.done ? "Done" : "Pending"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Target Salary Card */}
              <ProfileCard title="Target Compensation" icon={DollarSign}>
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Desired Salary Range</p>
                  <p className="text-xl font-black text-slate-900">
                    {profile?.preferred_salary_min && profile?.preferred_salary_max
                      ? `${profile.preferred_currency} ${profile.preferred_salary_min.toLocaleString()} – ${profile.preferred_salary_max.toLocaleString()}`
                      : "Not specified"}
                  </p>
                  <p className="text-xs text-slate-500 font-medium">Can be updated in your preferences anytime.</p>
                </div>
              </ProfileCard>

              {/* Availability Quick Toggle */}
              <ProfileCard title="Availability Status" icon={CheckCircle2}>
                <div className="space-y-2.5">
                  {[
                    { key: "available", label: "Open to Work", desc: "Actively interviewing & available immediately" },
                    { key: "open_to_offers", label: "Open to Offers", desc: "Currently employed but open to compelling roles" },
                    { key: "not_looking", label: "Not Looking", desc: "Not currently searching for new job offers" },
                  ].map((status) => (
                    <button
                      key={status.key}
                      onClick={() => saveField({ availability_status: status.key })}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                        profile?.availability_status === status.key
                          ? "bg-violet-50/80 border-violet-300 ring-2 ring-violet-500/10"
                          : "bg-white border-slate-100 hover:border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-800">{status.label}</span>
                        <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                          profile?.availability_status === status.key ? "bg-violet-600 border-violet-600" : "border-slate-300"
                        }`}>
                          {profile?.availability_status === status.key && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                        </div>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 font-medium">{status.desc}</p>
                    </button>
                  ))}
                </div>
              </ProfileCard>

            </div>

            {/* ── RIGHT MAIN CONTENT ── */}
            <div className="lg:col-span-2 space-y-6">

              {/* Professional Headline */}
              <ProfileCard
                title="Professional Headline"
                icon={User}
                action={
                  !editHeadline && (
                    <button onClick={() => setEditHeadline(true)} className="p-2 rounded-xl hover:bg-violet-50 text-slate-400 hover:text-violet-600 transition-colors cursor-pointer">
                      <Edit2 size={15} />
                    </button>
                  )
                }
              >
                {editHeadline ? (
                  <div className="space-y-3">
                    <input
                      value={headlineValue}
                      onChange={(e) => setHeadlineValue(e.target.value)}
                      maxLength={255}
                      placeholder="e.g. Senior Full Stack Engineer with 5+ Years Experience"
                      className="w-full h-11 px-4 rounded-xl border border-violet-300 bg-white text-sm text-slate-900 font-semibold outline-none focus:ring-2 focus:ring-violet-500/20"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" isLoading={saving} onClick={() => { saveField({ headline: headlineValue }); setEditHeadline(false); }} leftIcon={<Save size={13} />}>
                        Save
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => { setHeadlineValue(profile?.headline ?? ""); setEditHeadline(false); }}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-slate-700 leading-relaxed">
                    {profile?.headline || <span className="text-slate-400 italic">No headline set yet. Click edit to add your title or role summary.</span>}
                  </p>
                )}
              </ProfileCard>

              {/* Professional Bio */}
              <ProfileCard
                title="About & Professional Bio"
                icon={FileText}
                action={
                  !editBio && (
                    <button onClick={() => setEditBio(true)} className="p-2 rounded-xl hover:bg-violet-50 text-slate-400 hover:text-violet-600 transition-colors cursor-pointer">
                      <Edit2 size={15} />
                    </button>
                  )
                }
              >
                {editBio ? (
                  <div className="space-y-3">
                    <textarea
                      value={bioValue}
                      onChange={(e) => setBioValue(e.target.value)}
                      rows={5}
                      placeholder="Write a brief overview of your background, key skills, and technical domain..."
                      className="w-full p-4 rounded-xl border border-violet-300 bg-white text-sm text-slate-900 font-medium outline-none focus:ring-2 focus:ring-violet-500/20 resize-none"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" isLoading={saving} onClick={() => { saveField({ bio: bioValue }); setEditBio(false); }} leftIcon={<Save size={13} />}>
                        Save Bio
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => { setBioValue(profile?.bio ?? ""); setEditBio(false); }}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-600 leading-relaxed font-medium whitespace-pre-line">
                    {profile?.bio || <span className="text-slate-400 italic">No summary written yet. Write a bio or click &ldquo;Sync with Resume AI&rdquo; to auto-populate from your resume.</span>}
                  </p>
                )}
              </ProfileCard>

              {/* Preferred Roles & Skills */}
              <ProfileCard
                title="Target Job Roles & Skills"
                icon={Star}
                action={
                  !editPreferences && (
                    <button onClick={() => setEditPreferences(true)} className="p-2 rounded-xl hover:bg-violet-50 text-slate-400 hover:text-violet-600 transition-colors cursor-pointer">
                      <Edit2 size={15} />
                    </button>
                  )
                }
              >
                {editPreferences ? (
                  <div className="space-y-4">
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Add Target Roles (Comma separated)</label>
                      <div className="flex gap-2">
                        <input
                          value={newRoleInput}
                          onChange={(e) => setNewRoleInput(e.target.value)}
                          placeholder="e.g. Frontend Developer, Full Stack"
                          className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 text-sm font-medium outline-none"
                        />
                        <Button
                          size="sm"
                          onClick={() => {
                            if (!newRoleInput.trim()) return;
                            const added = newRoleInput.split(",").map(r => r.trim()).filter(Boolean);
                            const current = profile?.preferred_roles || [];
                            const updated = Array.from(new Set([...current, ...added]));
                            saveField({ preferred_roles: updated });
                            setNewRoleInput("");
                          }}
                        >
                          Add
                        </Button>
                      </div>
                    </div>
                    
                    <div className="flex flex-wrap gap-2 pt-2">
                      {(profile?.preferred_roles || []).map((role, i) => (
                        <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1 bg-violet-50 text-violet-700 border border-violet-200 rounded-full text-xs font-bold">
                          {role}
                          <button
                            onClick={() => {
                              const updated = (profile?.preferred_roles || []).filter(r => r !== role);
                              saveField({ preferred_roles: updated });
                            }}
                            className="hover:text-rose-600 cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                    
                    <div className="flex justify-end">
                      <Button size="sm" variant="ghost" onClick={() => setEditPreferences(false)}>Done</Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(profile?.preferred_roles?.length ?? 0) > 0 ? (
                      profile!.preferred_roles!.map((role, i) => (
                        <span key={i} className="px-3.5 py-1.5 bg-violet-50 text-violet-700 border border-violet-100 rounded-full text-xs font-bold">
                          {role}
                        </span>
                      ))
                    ) : (
                      <p className="text-xs text-slate-400 italic">No preferred roles set. Click edit to add target positions.</p>
                    )}
                  </div>
                )}
              </ProfileCard>

              {/* Preferences Summary */}
              <ProfileCard title="Job Search Preferences" icon={Briefcase}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Work Mode</p>
                    <p className="font-bold text-slate-800 capitalize mt-1">{profile?.preferred_work_mode || "Remote / Any"}</p>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Experience</p>
                    <p className="font-bold text-slate-800 mt-1">{profile?.total_experience_years || 0} Years</p>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 sm:col-span-2">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Preferred Locations</p>
                    <p className="font-bold text-slate-800 mt-1">
                      {profile?.preferred_locations?.length ? profile.preferred_locations.join(", ") : "Remote / Open to All"}
                    </p>
                  </div>
                </div>
              </ProfileCard>

            </div>

          </div>

        </div>
      </div>
    </RoleGuard>
  );
}
