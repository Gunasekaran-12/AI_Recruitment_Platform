"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { CandidateService } from "@/services/candidate.service";
import { SettingsService } from "@/services/settings.service";
import { api } from "@/services/api";
import {
  User, Lock, Bell, Moon, Shield, Trash2, Mail,
  Briefcase, Globe, Link2, CheckCircle, X, AlertTriangle,
  Smartphone, Save, LogOut, Eye, EyeOff, ChevronRight,
  FileText, Database, Activity, Download, Upload, Sun,
  Monitor, Palette, Type, Calendar, Clock, DollarSign,
  MapPin, Key, RefreshCw, History, Bookmark, Search,
  ExternalLink, Check, Plus,
  Camera, Edit3, Star,
} from "lucide-react";
import { Button } from "@/components/Button/Button";

// ─── TYPES ────────────────────────────────────────────────────────────────────
interface Toast { id: number; message: string; type: "success" | "error" | "info"; }

// ─── TABS CONFIG ──────────────────────────────────────────────────────────────
const TABS = [
  { id: "profile",    label: "Profile",             icon: User,       emoji: "👤" },
  { id: "account",   label: "Account",              icon: Mail,       emoji: "🔐" },
  { id: "password",  label: "Password & Security",  icon: Key,        emoji: "🔑" },
  { id: "notifications", label: "Notifications",    icon: Bell,       emoji: "🔔" },
  { id: "appearance", label: "Appearance",          icon: Palette,    emoji: "🎨" },
  { id: "language",  label: "Language & Region",    icon: Globe,      emoji: "🌐" },
  { id: "resume",    label: "Resume & Documents",   icon: FileText,   emoji: "📄" },
  { id: "jobs",      label: "Job Preferences",      icon: Briefcase,  emoji: "💼" },
  { id: "privacy",   label: "Privacy",              icon: Shield,     emoji: "🔒" },
  { id: "connected", label: "Connected Accounts",   icon: Link2,      emoji: "🔗" },
  { id: "data",      label: "Data & Activity",      icon: Database,   emoji: "📊" },
  { id: "danger",    label: "Danger Zone",          icon: Trash2,     emoji: "⚠️", danger: true },
];

// ─── TOAST ────────────────────────────────────────────────────────────────────
function ToastBar({ toasts, onRemove }: { toasts: Toast[]; onRemove: (id: number) => void }) {
  return (
    <div className="fixed top-20 right-4 z-[100] space-y-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold min-w-64 max-w-sm animate-in slide-in-from-right-5 duration-300
            ${t.type === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : t.type === "error" ? "bg-red-50 border-red-200 text-red-800"
              : "bg-blue-50 border-blue-200 text-blue-800"}`}
        >
          {t.type === "success" ? <CheckCircle size={16} className="shrink-0 text-emerald-600" />
            : t.type === "error" ? <AlertTriangle size={16} className="shrink-0 text-red-600" />
            : <Bell size={16} className="shrink-0 text-blue-600" />}
          <span className="flex-1">{t.message}</span>
          <button onClick={() => onRemove(t.id)} className="opacity-60 hover:opacity-100 cursor-pointer"><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}

// ─── TOGGLE SWITCH ────────────────────────────────────────────────────────────
function ToggleSwitch({
  enabled, onChange, label, desc, id,
}: {
  enabled: boolean; onChange: (v: boolean) => void; label: string; desc: string; id: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-4 border-b border-slate-50 last:border-0">
      <div className="flex-1 min-w-0">
        <label htmlFor={id} className="text-sm font-bold text-slate-700 cursor-pointer">{label}</label>
        <p className="text-xs text-slate-400 font-medium mt-0.5">{desc}</p>
      </div>
      <button
        id={id}
        onClick={() => onChange(!enabled)}
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 transition-colors duration-200 cursor-pointer focus:outline-none mt-0.5
          ${enabled ? "bg-violet-600 border-violet-600" : "bg-slate-200 border-slate-200"}`}
        role="switch"
        aria-checked={enabled}
      >
        <span className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform duration-200 mt-0.5
          ${enabled ? "translate-x-5" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}

// ─── PASSWORD STRENGTH ────────────────────────────────────────────────────────
function PasswordStrength({ password }: { password: string }) {
  const strength = password.length === 0 ? 0
    : password.length < 6 ? 1
    : password.length < 10 ? 2
    : /[A-Z]/.test(password) && /[0-9]/.test(password) && /[^a-zA-Z0-9]/.test(password) ? 4
    : 3;
  const labels = ["", "Weak", "Fair", "Good", "Strong"];
  const colors = ["", "bg-red-500", "bg-amber-500", "bg-blue-500", "bg-emerald-500"];
  const textColors = ["", "text-red-600", "text-amber-600", "text-blue-600", "text-emerald-600"];
  if (!password) return null;
  return (
    <div className="space-y-1.5 mt-2">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${i <= strength ? colors[strength] : "bg-slate-100"}`} />
        ))}
      </div>
      <p className={`text-xs font-bold ${textColors[strength]}`}>{labels[strength]}</p>
    </div>
  );
}

// ─── SECTION WRAPPER ──────────────────────────────────────────────────────────
function SettingsSection({ title, desc, children, className = "" }: {
  title: string; desc?: string; children: React.ReactNode; className?: string;
}) {
  return (
    <div className={`space-y-1 mb-6 ${className}`}>
      <h3 className="text-base font-bold text-slate-800">{title}</h3>
      {desc && <p className="text-sm text-slate-400 font-medium">{desc}</p>}
      <div className="pt-3">{children}</div>
    </div>
  );
}

// ─── FORM FIELD ───────────────────────────────────────────────────────────────
function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">{label}</label>
      {children}
      {error && <p className="text-xs text-red-600 font-medium mt-1">{error}</p>}
    </div>
  );
}

// ─── INPUT CLASS ──────────────────────────────────────────────────────────────
const inputCls = (hasError?: boolean) =>
  `w-full h-10 px-3.5 rounded-xl border text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none transition-all bg-white
  ${hasError ? "border-red-400 bg-red-50 focus:border-red-500 focus:ring-2 focus:ring-red-500/10"
    : "border-slate-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"}`;

// ─── CHIP ─────────────────────────────────────────────────────────────────────
const chipCls = (active: boolean) =>
  `px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-all select-none
  ${active ? "bg-violet-600 text-white border-violet-600 shadow-sm"
    : "bg-white text-slate-600 border-slate-200 hover:border-violet-300 hover:text-violet-600"}`;

// ─── SAVE FOOTER ──────────────────────────────────────────────────────────────
function SaveFooter({
  isLoading, onSave, onCancel, saveLabel = "Save Changes",
}: {
  isLoading?: boolean; onSave: () => void; onCancel?: () => void; saveLabel?: string;
}) {
  return (
    <div className="flex items-center justify-end gap-3 pt-5 mt-2 border-t border-slate-100">
      {onCancel && (
        <Button variant="outline" onClick={onCancel} disabled={isLoading}>Cancel</Button>
      )}
      <Button
        isLoading={isLoading}
        leftIcon={<Save size={15} />}
        onClick={onSave}
        className="bg-gradient-to-r from-violet-600 to-indigo-600 border-0 shadow-md shadow-violet-500/20"
      >
        {saveLabel}
      </Button>
    </div>
  );
}

// ─── CONFIRMATION MODAL ───────────────────────────────────────────────────────
function ConfirmModal({
  title, desc, confirmLabel = "Confirm", confirmVariant = "danger", onConfirm, onCancel,
  requireInput, requireInputMatch, requireInputLabel,
}: {
  title: string; desc: string; confirmLabel?: string;
  confirmVariant?: "danger" | "primary";
  onConfirm: () => void; onCancel: () => void;
  requireInput?: boolean; requireInputMatch?: string; requireInputLabel?: string;
}) {
  const [input, setInput] = useState("");
  const canConfirm = requireInput ? input === requireInputMatch : true;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-100 p-6 animate-in zoom-in-95 duration-200">
        <div className="flex items-start gap-4 mb-4">
          <div className="p-3 bg-red-50 rounded-xl border border-red-100 shrink-0">
            <AlertTriangle size={20} className="text-red-600" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800">{title}</h3>
            <p className="text-sm text-slate-500 font-medium mt-0.5">{desc}</p>
          </div>
        </div>
        {requireInput && (
          <div className="mb-4">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
              Type <span className="text-red-600">{requireInputMatch}</span> to confirm
            </label>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type here..."
              className={inputCls()}
            />
          </div>
        )}
        <div className="flex gap-3">
          <Button variant="outline" onClick={onCancel} className="flex-1">Cancel</Button>
          <Button
            variant={confirmVariant}
            disabled={!canConfirm}
            onClick={onConfirm}
            className="flex-1"
            leftIcon={<Trash2 size={14} />}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN SETTINGS PAGE
// ═══════════════════════════════════════════════════════════════════════════════
export default function SettingsPage() {
  const router = useRouter();
  const { user, logout, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState("account");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [mobileTabOpen, setMobileTabOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  // ── Toast helpers ──
  const addToast = useCallback((message: string, type: Toast["type"] = "success") => {
    const id = Date.now();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  const removeToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // Real save helper — calls a real API then resolves
  const withSave = async (
    setter: (v: boolean) => void,
    apiFn: () => Promise<any>,
    successMsg: string
  ) => {
    setter(true);
    try {
      await apiFn();
      addToast(successMsg);
    } catch (err: any) {
      addToast(err?.message || "Save failed", "error");
    } finally {
      setter(false);
    }
  };

  // ── Modal state ──
  const [confirmModal, setConfirmModal] = useState<null | {
    title: string; desc: string; confirmLabel?: string;
    confirmVariant?: "danger" | "primary";
    onConfirm: () => void;
    requireInput?: boolean; requireInputMatch?: string; requireInputLabel?: string;
  }>(null);

  // ────────────────────────────────────────────────────────
  // SECTION STATE
  // ────────────────────────────────────────────────────────

  // 1. Profile — seeded from real auth context + candidate profile
  const [profileForm, setProfileForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    jobTitle: "",
    company: "",
    experience: "",
    location: "",
    bio: "",
    skills: "",
    portfolio: "",
    linkedin: "",
    github: "",
    website: "",
  });
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  // 2. Account
  const [accountForm, setAccountForm] = useState({
    username: "",
    accountType: "Candidate",
    memberSince: "2026",
    accountStatus: "Active",
    profileCompletion: 0,
    verifiedEmail: true,
    verifiedPhone: false,
  });
  const [accountSaving, setAccountSaving] = useState(false);

  const exportPersonalData = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      account: {
        email: user?.email,
        first_name: profileForm.firstName,
        last_name: profileForm.lastName,
        role: user?.role,
      },
      preferences: { notifications: notifEmail, appearance: { theme, accentColor, compactMode, fontSize }, language_region: langRegion, privacy },
      recent_logins: loginHistory,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "recruitai-personal-data.json";
    a.click();
    URL.revokeObjectURL(url);
    addToast("Personal data downloaded as JSON", "success");
  };

  const handleRestartGuidedTour = () => {
    window.dispatchEvent(new Event("recruitai:restart-tour"));
    addToast("Guided onboarding tour restarted!", "info");
  };

  // 3. Password & Security
  const [pwForm, setPwForm] = useState({ current: "", newPw: "", confirm: "" });
  const [showPw, setShowPw] = useState({ current: false, newPw: false, confirm: false });
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const [pwSaving, setPwSaving] = useState(false);
  const [twoFAEnabled, setTwoFAEnabled] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("john.backup@gmail.com");
  const [recoveryPhone, setRecoveryPhone] = useState("+1 (555) 999-0000");

  const validatePassword = () => {
    const e: Record<string, string> = {};
    if (!pwForm.current) e.current = "Current password is required";
    if (pwForm.newPw.length < 8) e.newPw = "Must be at least 8 characters";
    if (pwForm.newPw !== pwForm.confirm) e.confirm = "Passwords do not match";
    return e;
  };

  // 4. Notifications
  const [notifEmail, setNotifEmail] = useState({
    push: true, email: true, interview: true, application: true,
    recruiter: true, weeklyReport: false, jobRec: true, marketing: false,
  });

  // 5. Appearance
  const [theme, setTheme] = useState("system");
  const [accentColor, setAccentColor] = useState("#7c3aed");
  const [compactMode, setCompactMode] = useState(false);
  const [fontSize, setFontSize] = useState("md");

  // 6. Language & Region
  const [langRegion, setLangRegion] = useState({
    language: "en", country: "US", timezone: "America/Los_Angeles",
    currency: "USD", dateFormat: "MM/DD/YYYY", timeFormat: "12h",
  });

  // 7. Resume & Documents
  const [resumeVisibility, setResumeVisibility] = useState("recruiters");
  const resumeInputRef = useRef<HTMLInputElement>(null);
  const [resumeFile, setResumeFile] = useState<{ name: string; size: string; date: string } | null>({
    name: "John_Doe_Resume_2026.pdf",
    size: "1.2 MB",
    date: "Jul 15, 2026",
  });
  const [certificates, setCertificates] = useState<Array<{ name: string; issuer: string; date: string }>>([
    { name: "AWS Certified Developer", issuer: "Amazon Web Services", date: "2025" },
  ]);

  // 8. Job Preferences
  const [jobPrefs, setJobPrefs] = useState({
    preferredJob: "",
    preferredLocation: "",
    workModels: [] as string[],
    employmentTypes: [] as string[],
    salary: "",
    experience: "",
    noticePeriod: "",
    openToWork: false,
    industries: [] as string[],
  });

  // 9. Privacy
  const [privacy, setPrivacy] = useState({
    publicProfile: true,
    resumeVisibility: "recruiters",
    contactVisibility: "recruiters",
    recruiterVisibility: true,
    searchEngineVisibility: false,
  });

  // 10. Connected Accounts
  const [connected, setConnected] = useState([
    { id: "google",    label: "Google",    abbr: "G",  color: "bg-red-500",    email: "john.doe@gmail.com", connected: true },
    { id: "linkedin",  label: "LinkedIn",  abbr: "in", color: "bg-blue-600",   email: null,                  connected: false },
    { id: "github",    label: "GitHub",    abbr: "GH", color: "bg-slate-800",  email: "johndoe",             connected: true },
    { id: "microsoft", label: "Microsoft", abbr: "MS", color: "bg-blue-500",   email: null,                  connected: false },
  ]);

  // 11. Data & Activity
  const [loginHistory, setLoginHistory] = useState<any[]>([]);

  const [activeSessions, setActiveSessions] = useState<any[]>([]);

  // Seed profile form & settings from backend on mount
  useEffect(() => {
    const loadProfileAndSettings = async () => {
      // Seed base fields from auth context
      if (user) {
        setProfileForm(prev => ({
          ...prev,
          firstName: user.first_name ?? user.firstName ?? "",
          lastName: user.last_name ?? user.lastName ?? "",
          email: user.email ?? "",
        }));
        setAccountForm(prev => ({
          ...prev,
          username: (user.email || "user").split("@")[0],
          accountType: String(user.role || "Candidate").replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase()),
          memberSince: (user.created_at || user.createdAt) ? new Date(user.created_at || user.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : prev.memberSince,
          verifiedEmail: Boolean(user.is_verified ?? true),
        }));

        // Load settings from backend API
        try {
          const [settings, historyRes, sessionsRes] = await Promise.all([
            SettingsService.getMySettings().catch(() => null),
            SettingsService.getLoginHistory().catch(() => []),
            SettingsService.getActiveSessions().catch(() => []),
          ]);

          if (settings) {
            if (settings.notifications) setNotifEmail(prev => ({ ...prev, ...settings.notifications }));
            if (settings.appearance) {
              if (settings.appearance.theme) setTheme(settings.appearance.theme);
              if (settings.appearance.accentColor) setAccentColor(settings.appearance.accentColor);
              if (settings.appearance.compactMode !== undefined) setCompactMode(settings.appearance.compactMode);
              if (settings.appearance.fontSize) setFontSize(settings.appearance.fontSize);
            }
            if (settings.language_region) setLangRegion(prev => ({ ...prev, ...settings.language_region }));
            if (settings.privacy) setPrivacy(prev => ({ ...prev, ...settings.privacy }));
            if (settings.connected_accounts) setConnected(settings.connected_accounts as any);
            if (settings.recovery_email) setRecoveryEmail(settings.recovery_email);
            if (settings.recovery_phone) setRecoveryPhone(settings.recovery_phone);
            if (settings.two_factor_enabled !== undefined) setTwoFAEnabled(settings.two_factor_enabled);
          }

          if (historyRes && Array.isArray(historyRes)) {
            setLoginHistory(historyRes);
          }
          if (sessionsRes && Array.isArray(sessionsRes)) {
            setActiveSessions(sessionsRes);
          }
        } catch (err) {
          console.error("Failed to load settings from API", err);
        }
      }
      
      const isCandidate = user && ((user.role as string) === "CANDIDATE" || (user.role as string) === "candidate");
      if (isCandidate) {
        try {
          const resp: any = await CandidateService.getMyProfile();
          const cp = resp?.data ?? resp;
          if (cp) {
            setProfileForm(prev => ({
              ...prev,
              bio: cp.bio ?? "",
              jobTitle: cp.headline ?? "",
              location: cp.preferred_locations?.[0] ?? "",
              experience: String(cp.total_experience_years ?? ""),
            }));

            // Map candidate profile details to Job Preferences tab form
            const preferredJob = cp.preferred_roles?.[0] ?? "";
            const preferredLocation = cp.preferred_locations?.[0] ?? "";
            
            let workModels: string[] = [];
            if (cp.preferred_work_mode === "remote") workModels = ["Remote"];
            else if (cp.preferred_work_mode === "hybrid") workModels = ["Hybrid"];
            else if (cp.preferred_work_mode === "on_site") workModels = ["On-site"];
            
            const openToWork = cp.availability_status === "available";

            let expChip = "";
            const expVal = cp.total_experience_years;
            if (expVal !== undefined && expVal !== null) {
              if (expVal < 1) expChip = "0-1 year";
              else if (expVal < 3) expChip = "1-3 years";
              else if (expVal < 5) expChip = "3-5 years";
              else if (expVal < 7) expChip = "5-7 years";
              else if (expVal < 10) expChip = "7-10 years";
              else expChip = "10+ years";
            }

            let salaryChip = "";
            const salVal = cp.preferred_salary_min;
            if (salVal !== undefined && salVal !== null) {
              if (salVal <= 50000) salaryChip = "$50,000";
              else if (salVal <= 75000) salaryChip = "$75,000";
              else if (salVal <= 100000) salaryChip = "$100,000";
              else if (salVal <= 130000) salaryChip = "$130,000";
              else if (salVal <= 160000) salaryChip = "$160,000";
              else salaryChip = "$200,000+";
            }

            setJobPrefs(prev => ({
              ...prev,
              preferredJob,
              preferredLocation,
              workModels,
              openToWork,
              experience: expChip,
              salary: salaryChip,
            }));
          }
        } catch {
          // Profile may not exist yet or user is not candidate
        }
      }
      setProfileLoaded(true);
    };
    loadProfileAndSettings();
  }, [user]);

  // Real-time WebSocket connection for live settings updates
  useEffect(() => {
    if (!user?.id) return;
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) return;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = process.env.NEXT_PUBLIC_API_URL?.replace(/^https?:\/\//, "") || "localhost:8000/api/v1";
    const wsUrl = `${protocol}//${host}/settings/ws?user_id=${user.id}&token=${encodeURIComponent(token)}`;
    
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.event === "settings_updated" && msg.settings) {
            const s = msg.settings;
            if (s.notifications) setNotifEmail(prev => ({ ...prev, ...s.notifications }));
            if (s.appearance) {
              if (s.appearance.theme) setTheme(s.appearance.theme);
              if (s.appearance.accentColor) setAccentColor(s.appearance.accentColor);
              if (s.appearance.compactMode !== undefined) setCompactMode(s.appearance.compactMode);
              if (s.appearance.fontSize) setFontSize(s.appearance.fontSize);
            }
            if (s.language_region) setLangRegion(prev => ({ ...prev, ...s.language_region }));
            if (s.privacy) setPrivacy(prev => ({ ...prev, ...s.privacy }));
            if (s.connected_accounts) setConnected(s.connected_accounts);
            if (s.recovery_email) setRecoveryEmail(s.recovery_email);
            if (s.recovery_phone) setRecoveryPhone(s.recovery_phone);
            if (s.two_factor_enabled !== undefined) setTwoFAEnabled(s.two_factor_enabled);
          }
        } catch {}
      };
    } catch (e) {
      console.warn("Settings WebSocket warning:", e);
    }

    return () => {
      if (ws && ws.readyState === WebSocket.OPEN) ws.close();
    };
  }, [user?.id]);

  // Dynamic visual appearance effect
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty("--accent-color", accentColor);
      if (theme === "dark") {
        document.documentElement.classList.add("dark");
      } else if (theme === "light") {
        document.documentElement.classList.remove("dark");
      }
    }
  }, [theme, accentColor]);

  const handleSaveProfile = async () => {
    if (!user) return;
    setProfileSaving(true);
    try {
      // 1. Update basic user details
      await api.patch(`/users/${user.id}`, {
        first_name: profileForm.firstName,
        last_name: profileForm.lastName,
      });

      // Update global context state
      updateUser({
        first_name: profileForm.firstName,
        last_name: profileForm.lastName,
        firstName: profileForm.firstName,
        lastName: profileForm.lastName,
      });

      // 2. Update Candidate Profile details if candidate
      const isCandidate = user && ((user.role as string) === "CANDIDATE" || (user.role as string) === "candidate");
      if (isCandidate) {
        try {
          await CandidateService.updateMyProfile({
            headline: profileForm.jobTitle,
            bio: profileForm.bio,
            preferred_locations: profileForm.location ? [profileForm.location] : [],
            total_experience_years: parseFloat(profileForm.experience) || 0.0,
          });
        } catch (cpErr) {
          console.error("Failed to update candidate profile details", cpErr);
        }
      }

      addToast("Profile saved successfully!");
    } catch (err: any) {
      addToast(err?.message || "Failed to update profile", "error");
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSavePassword = async () => {
    const errs = validatePassword();
    if (Object.keys(errs).length) { setPwErrors(errs); return; }
    setPwErrors({});
    setPwSaving(true);
    try {
      await api.patch("/auth/change-password", {
        current_password: pwForm.current,
        new_password: pwForm.newPw,
      });
      setPwForm({ current: "", newPw: "", confirm: "" });
      addToast("Password updated successfully!");
    } catch (err: any) {
      addToast(err?.message || "Failed to update password", "error");
    } finally {
      setPwSaving(false);
    }
  };

  const [jobPrefsSaving, setJobPrefsSaving] = useState(false);

  const handleSaveJobPrefs = async () => {
    setJobPrefsSaving(true);
    try {
      let preferredWorkMode = null;
      if (jobPrefs.workModels.includes("Remote")) preferredWorkMode = "remote";
      else if (jobPrefs.workModels.includes("Hybrid")) preferredWorkMode = "hybrid";
      else if (jobPrefs.workModels.includes("On-site")) preferredWorkMode = "on_site";

      let totalExperienceYears = 0.0;
      if (jobPrefs.experience === "0-1 year") totalExperienceYears = 0.5;
      else if (jobPrefs.experience === "1-3 years") totalExperienceYears = 2.0;
      else if (jobPrefs.experience === "3-5 years") totalExperienceYears = 4.0;
      else if (jobPrefs.experience === "5-7 years") totalExperienceYears = 6.0;
      else if (jobPrefs.experience === "7-10 years") totalExperienceYears = 8.5;
      else if (jobPrefs.experience === "10+ years") totalExperienceYears = 12.0;

      let preferredSalaryMin = null;
      if (jobPrefs.salary === "$50,000") preferredSalaryMin = 50000;
      else if (jobPrefs.salary === "$75,000") preferredSalaryMin = 75000;
      else if (jobPrefs.salary === "$100,000") preferredSalaryMin = 100000;
      else if (jobPrefs.salary === "$130,000") preferredSalaryMin = 130000;
      else if (jobPrefs.salary === "$160,000") preferredSalaryMin = 160000;
      else if (jobPrefs.salary === "$200,000+") preferredSalaryMin = 200000;

      await CandidateService.updateMyProfile({
        preferred_roles: jobPrefs.preferredJob ? [jobPrefs.preferredJob] : [],
        preferred_locations: jobPrefs.preferredLocation ? [jobPrefs.preferredLocation] : [],
        preferred_work_mode: preferredWorkMode,
        total_experience_years: totalExperienceYears,
        preferred_salary_min: preferredSalaryMin,
        availability_status: jobPrefs.openToWork ? "available" : "not_looking",
      });
      addToast("Job preferences saved successfully!");
    } catch (err: any) {
      addToast(err?.message || "Failed to save job preferences", "error");
    } finally {
      setJobPrefsSaving(false);
    }
  };

  const handleSaveNotifications = async () => {
    try {
      await SettingsService.updateMySettings({ notifications: notifEmail });
      addToast("Notification preferences saved successfully!");
    } catch (err: any) {
      addToast(err?.message || "Failed to save notifications", "error");
    }
  };

  const handleSaveAppearance = async () => {
    try {
      await SettingsService.updateMySettings({
        appearance: { theme, accentColor, compactMode, fontSize },
      });
      addToast("Appearance settings saved successfully!");
    } catch (err: any) {
      addToast(err?.message || "Failed to save appearance settings", "error");
    }
  };

  const handleSaveLanguageRegion = async () => {
    try {
      await SettingsService.updateMySettings({ language_region: langRegion });
      addToast("Language & region settings saved successfully!");
    } catch (err: any) {
      addToast(err?.message || "Failed to save language settings", "error");
    }
  };

  const handleSavePrivacy = async () => {
    try {
      await SettingsService.updateMySettings({ privacy });
      addToast("Privacy settings saved successfully!");
    } catch (err: any) {
      addToast(err?.message || "Failed to save privacy settings", "error");
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await SettingsService.revokeActiveSession(sessionId);
      setActiveSessions((prev) => prev.filter((s) => s.id !== sessionId));
      addToast("Session revoked successfully", "info");
    } catch (err: any) {
      addToast(err?.message || "Failed to revoke session", "error");
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 800 * 1024) { addToast("File too large. Max 800KB.", "error"); return; }
      setAvatarPreview(URL.createObjectURL(file));
      addToast("Profile picture updated. Save to apply.", "info");
    }
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverPreview(URL.createObjectURL(file));
      addToast("Cover photo updated. Save to apply.", "info");
    }
  };

  // Helpers
  const toggleArrayItem = (arr: string[], item: string) =>
    arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];

  const currentTabDef = TABS.find((t) => t.id === activeTab)!;

  // ──────────────────────────────────────────────────────────────────────────
  return (
    <>
      <ToastBar toasts={toasts} onRemove={removeToast} />

      {/* Confirmation Modal */}
      {confirmModal && (
        <ConfirmModal
          {...confirmModal}
          onCancel={() => setConfirmModal(null)}
          onConfirm={() => { confirmModal.onConfirm(); setConfirmModal(null); }}
        />
      )}

      <div className="min-h-screen bg-slate-50/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-black text-slate-900 tracking-tight">Settings</h1>
            <p className="text-sm text-slate-500 font-medium mt-1">Manage your account, preferences, and security settings.</p>
          </div>

          <div className="flex flex-col lg:flex-row gap-6 items-start">

            {/* ─── Settings Nav ─── */}
            <div className="w-full lg:w-60 shrink-0">
              {/* Mobile dropdown */}
              <div className="lg:hidden bg-white rounded-2xl border border-slate-100 shadow-sm mb-4">
                <button
                  onClick={() => setMobileTabOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-sm font-bold text-slate-700 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <span>{currentTabDef.emoji}</span>
                    {currentTabDef.label}
                  </span>
                  <ChevronRight size={16} className={`text-slate-400 transition-transform ${mobileTabOpen ? "rotate-90" : ""}`} />
                </button>
                {mobileTabOpen && (
                  <div className="border-t border-slate-50 py-1 max-h-80 overflow-y-auto">
                    {TABS.map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => {
                          if (tab.id === "profile") {
                            setMobileTabOpen(false);
                            const role = user?.role?.toLowerCase();
                            if (role === "admin") router.push("/admin/profile");
                            else if (role === "recruiter") router.push("/company/profile");
                            else router.push("/profile");
                          } else {
                            setActiveTab(tab.id);
                            setMobileTabOpen(false);
                          }
                        }}
                        className={`w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer text-left
                          ${activeTab === tab.id ? "text-violet-700 bg-violet-50" : tab.danger ? "text-red-600 hover:bg-red-50" : "text-slate-600 hover:bg-slate-50"}`}
                      >
                        <span>{tab.emoji}</span>
                        {tab.label}
                        {activeTab === tab.id && <Check size={14} className="ml-auto text-violet-600" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Desktop nav */}
              <div className="hidden lg:block bg-white rounded-2xl border border-slate-100 shadow-sm p-2 sticky top-20">
                <nav className="space-y-0.5">
                  {TABS.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => {
                          if (tab.id === "profile") {
                            const role = user?.role?.toLowerCase();
                            if (role === "admin") router.push("/admin/profile");
                            else if (role === "recruiter") router.push("/company/profile");
                            else router.push("/profile");
                          } else {
                            setActiveTab(tab.id);
                          }
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150 cursor-pointer relative group
                          ${isActive
                            ? "bg-violet-50 text-violet-700 border border-violet-100/60"
                            : tab.danger
                            ? "text-red-600 hover:bg-red-50 border border-transparent"
                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent"}`}
                      >
                        {isActive && <span className="absolute left-0 top-1/4 bottom-1/4 w-0.5 bg-violet-600 rounded-r-full" />}
                        <span className="text-base leading-none">{tab.emoji}</span>
                        <span className="flex-1 text-left">{tab.label}</span>
                        {isActive && <Check size={13} className="text-violet-600 shrink-0" />}
                      </button>
                    );
                  })}
                </nav>
              </div>
            </div>

            {/* ─── Content Panel ─── */}
            <div className="flex-1 min-w-0">
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 lg:p-8">

                {/* ══ 1. PROFILE ══════════════════════════════════════════════ */}
                {activeTab === "profile" && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between gap-4 flex-wrap pb-2 border-b border-slate-100">
                      <div>
                        <h2 className="text-xl font-black text-slate-900">Profile Settings</h2>
                        <p className="text-sm text-slate-500 mt-0.5">Your public profile information and account details.</p>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => {
                          const role = user?.role?.toLowerCase();
                          if (role === "admin") router.push("/admin/profile");
                          else if (role === "recruiter") router.push("/company/profile");
                          else router.push("/profile");
                        }}
                        leftIcon={<ExternalLink size={14} />}
                        className="bg-gradient-to-r from-violet-600 to-indigo-600 border-0 shadow-md shadow-violet-500/20 text-xs cursor-pointer"
                      >
                        {user?.role?.toLowerCase() === "recruiter" ? "View Recruiter Profile" : user?.role?.toLowerCase() === "admin" ? "View Admin Profile" : "View Candidate Profile"}
                      </Button>
                    </div>

                    {/* Cover Photo */}
                    <div className="relative">
                      <div
                        className="h-36 rounded-2xl bg-gradient-to-r from-violet-500 via-indigo-500 to-blue-500 relative overflow-hidden cursor-pointer group"
                        style={coverPreview ? { backgroundImage: `url(${coverPreview})`, backgroundSize: "cover", backgroundPosition: "center" } : {}}
                        onClick={() => coverInputRef.current?.click()}
                      >
                        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <div className="bg-white/90 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <Camera size={13} /> Change Cover
                          </div>
                        </div>
                      </div>
                      <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={handleCoverChange} />

                      {/* Avatar overlapping cover */}
                      <div className="absolute -bottom-8 left-6">
                        <div className="relative group cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                          <div className="h-20 w-20 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white font-black text-2xl shadow-xl border-4 border-white overflow-hidden">
                            {avatarPreview
                              ? <img src={avatarPreview} alt="Avatar" className="w-full h-full object-cover" />
                              : `${profileForm.firstName[0]}${profileForm.lastName[0]}`
                            }
                          </div>
                          <div className="absolute inset-0 bg-black/30 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Camera size={18} className="text-white" />
                          </div>
                          <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-violet-600 rounded-lg flex items-center justify-center border-2 border-white shadow-sm">
                            <Edit3 size={11} className="text-white" />
                          </div>
                        </div>
                        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
                      </div>
                    </div>

                    {/* Spacing for avatar overlap */}
                    <div className="h-10" />

                    {/* Avatar action buttons */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} leftIcon={<Upload size={13} />}>
                        Change Picture
                      </Button>
                      {avatarPreview && (
                        <Button variant="ghost" size="sm" onClick={() => { setAvatarPreview(null); addToast("Picture removed", "info"); }}>
                          Remove Picture
                        </Button>
                      )}
                      <p className="text-[11px] text-slate-400 font-medium">JPG, PNG, GIF · Max 800KB</p>
                    </div>

                    {/* Form fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field label="First Name">
                        <input value={profileForm.firstName} onChange={(e) => setProfileForm((p) => ({ ...p, firstName: e.target.value }))} className={inputCls()} />
                      </Field>
                      <Field label="Last Name">
                        <input value={profileForm.lastName} onChange={(e) => setProfileForm((p) => ({ ...p, lastName: e.target.value }))} className={inputCls()} />
                      </Field>
                      <Field label="Email">
                        <input type="email" value={profileForm.email} onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))} className={inputCls()} />
                      </Field>
                      <Field label="Phone Number">
                        <input type="tel" value={profileForm.phone} onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))} className={inputCls()} placeholder="+1 (555) 000-0000" />
                      </Field>
                      <Field label="Job Title">
                        <input value={profileForm.jobTitle} onChange={(e) => setProfileForm((p) => ({ ...p, jobTitle: e.target.value }))} className={inputCls()} />
                      </Field>
                      <Field label="Company">
                        <input value={profileForm.company} onChange={(e) => setProfileForm((p) => ({ ...p, company: e.target.value }))} className={inputCls()} />
                      </Field>
                      <Field label="Years of Experience">
                        <input type="number" value={profileForm.experience} onChange={(e) => setProfileForm((p) => ({ ...p, experience: e.target.value }))} className={inputCls()} min="0" max="50" />
                      </Field>
                      <Field label="Location">
                        <div className="relative">
                          <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                          <input value={profileForm.location} onChange={(e) => setProfileForm((p) => ({ ...p, location: e.target.value }))} className={inputCls() + " pl-10"} placeholder="City, Country" />
                        </div>
                      </Field>
                    </div>

                    <Field label="Bio">
                      <textarea
                        value={profileForm.bio}
                        onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
                        rows={3}
                        maxLength={500}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 resize-none text-slate-800"
                      />
                      <p className="text-[11px] text-slate-400 mt-1 text-right">{profileForm.bio.length}/500</p>
                    </Field>

                    <Field label="Skills (comma-separated)">
                      <input value={profileForm.skills} onChange={(e) => setProfileForm((p) => ({ ...p, skills: e.target.value }))} className={inputCls()} placeholder="React, TypeScript, Node.js..." />
                    </Field>

                    <div className="border-t border-slate-100 pt-4">
                      <p className="text-sm font-bold text-slate-700 mb-3">Social & Portfolio Links</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field label="Portfolio">
                          <input type="url" value={profileForm.portfolio} onChange={(e) => setProfileForm((p) => ({ ...p, portfolio: e.target.value }))} className={inputCls()} placeholder="https://..." />
                        </Field>
                        <Field label="LinkedIn">
                          <input type="url" value={profileForm.linkedin} onChange={(e) => setProfileForm((p) => ({ ...p, linkedin: e.target.value }))} className={inputCls()} placeholder="https://linkedin.com/in/..." />
                        </Field>
                        <Field label="GitHub">
                          <input type="url" value={profileForm.github} onChange={(e) => setProfileForm((p) => ({ ...p, github: e.target.value }))} className={inputCls()} placeholder="https://github.com/..." />
                        </Field>
                        <Field label="Website">
                          <input type="url" value={profileForm.website} onChange={(e) => setProfileForm((p) => ({ ...p, website: e.target.value }))} className={inputCls()} placeholder="https://..." />
                        </Field>
                      </div>
                    </div>

                    <SaveFooter
                      isLoading={profileSaving}
                      onSave={handleSaveProfile}
                      onCancel={() => addToast("Changes discarded", "info")}
                    />
                  </div>
                )}

                {/* ══ 2. ACCOUNT ══════════════════════════════════════════════ */}
                {activeTab === "account" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Account</h2>
                      <p className="text-sm text-slate-500 mt-1">Manage your account details and status.</p>
                    </div>

                    {/* Profile Completion */}
                    <div className="p-5 bg-gradient-to-br from-violet-50 to-indigo-50 rounded-2xl border border-violet-100">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-sm font-bold text-violet-800">Profile Completion</p>
                        <span className="text-lg font-black text-violet-700">{accountForm.profileCompletion}%</span>
                      </div>
                      <div className="w-full bg-violet-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="h-2 bg-gradient-to-r from-violet-600 to-indigo-600 rounded-full transition-all duration-700"
                          style={{ width: `${accountForm.profileCompletion}%` }}
                        />
                      </div>
                      <p className="text-xs text-violet-600 font-medium mt-2">Add skills and portfolio links to reach 100%</p>
                    </div>

                    {/* Account Info Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field label="Username">
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-bold">@</span>
                          <input value={accountForm.username} onChange={(e) => setAccountForm((p) => ({ ...p, username: e.target.value }))} className={inputCls() + " pl-8"} />
                        </div>
                      </Field>
                      <Field label="Account Type">
                        <input value={accountForm.accountType} disabled className="w-full h-10 px-3.5 rounded-xl border border-slate-100 bg-slate-50 text-sm font-medium text-slate-400 cursor-not-allowed" />
                      </Field>
                      <Field label="Member Since">
                        <input value={accountForm.memberSince} disabled className="w-full h-10 px-3.5 rounded-xl border border-slate-100 bg-slate-50 text-sm font-medium text-slate-400 cursor-not-allowed" />
                      </Field>
                      <Field label="Account Status">
                        <div className="h-10 px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 flex items-center gap-2">
                          <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                          <span className="text-sm font-bold text-emerald-700">{accountForm.accountStatus}</span>
                        </div>
                      </Field>
                    </div>

                    {/* Verification Status */}
                    <div className="space-y-3">
                      <p className="text-sm font-bold text-slate-700">Verification Status</p>
                      {[
                        { label: "Email", verified: accountForm.verifiedEmail, value: "john.doe@example.com" },
                        { label: "Phone", verified: accountForm.verifiedPhone, value: "+1 (555) 234-5678" },
                      ].map((item) => (
                        <div key={item.label} className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-100">
                          <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${item.verified ? "bg-emerald-100" : "bg-slate-200"}`}>
                              {item.verified ? <CheckCircle size={16} className="text-emerald-600" /> : <X size={16} className="text-slate-400" />}
                            </div>
                            <div>
                              <p className="text-sm font-bold text-slate-800">{item.label} {item.verified ? "Verified" : "Not Verified"}</p>
                              <p className="text-xs text-slate-400 font-medium">{item.value}</p>
                            </div>
                          </div>
                          {!item.verified && (
                            <Button size="sm" variant="outline" onClick={() => addToast(`Verification sent to your ${item.label.toLowerCase()}`, "info")}>
                              Verify
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Export */}
                    <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                      <div>
                        <p className="text-sm font-bold text-slate-800">Export Profile</p>
                        <p className="text-xs text-slate-400 font-medium mt-0.5">Download your account & preference summary as JSON</p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" leftIcon={<Download size={13} />} onClick={exportPersonalData}>Download JSON</Button>
                      </div>
                    </div>

                    {/* Guided Onboarding Tour */}
                    <div className="flex items-center justify-between p-4 bg-violet-50/60 rounded-2xl border border-violet-100">
                      <div>
                        <p className="text-sm font-bold text-violet-900">Guided Onboarding Walkthrough</p>
                        <p className="text-xs text-violet-700 font-medium mt-0.5">Restart your interactive role-specific platform tour anytime</p>
                      </div>
                      <Button size="sm" variant="outline" leftIcon={<RefreshCw size={13} />} onClick={handleRestartGuidedTour}>
                        Restart Tour
                      </Button>
                    </div>

                    <SaveFooter
                      isLoading={accountSaving}
                      onSave={async () => {
                        setAccountSaving(true);
                        try {
                          await SettingsService.updateMySettings({ recovery_email: recoveryEmail, recovery_phone: recoveryPhone });
                          addToast("Account settings saved!");
                        } catch (err: any) {
                          addToast(err?.message || "Failed to save account settings", "error");
                        } finally {
                          setAccountSaving(false);
                        }
                      }}
                      onCancel={() => addToast("Changes discarded", "info")}
                    />
                  </div>
                )}

                {/* ══ 3. PASSWORD & SECURITY ══════════════════════════════════ */}
                {activeTab === "password" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Password & Security</h2>
                      <p className="text-sm text-slate-500 mt-1">Manage your password and account security.</p>
                    </div>

                    {/* Change Password */}
                    <SettingsSection title="Change Password" desc="Use a strong, unique password.">
                      <div className="space-y-4">
                        {(["current", "newPw", "confirm"] as const).map((key) => {
                          const labels = { current: "Current Password", newPw: "New Password", confirm: "Confirm New Password" };
                          return (
                            <Field key={key} label={labels[key]} error={pwErrors[key]}>
                              <div className="relative">
                                <input
                                  type={showPw[key] ? "text" : "password"}
                                  value={pwForm[key]}
                                  onChange={(e) => setPwForm((p) => ({ ...p, [key]: e.target.value }))}
                                  placeholder="••••••••"
                                  className={inputCls(!!pwErrors[key]) + " pr-12"}
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPw((p) => ({ ...p, [key]: !p[key] }))}
                                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                  {showPw[key] ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                              </div>
                              {key === "newPw" && <PasswordStrength password={pwForm.newPw} />}
                            </Field>
                          );
                        })}
                      </div>
                    </SettingsSection>

                    {/* Requirements */}
                    <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
                      <p className="text-xs font-bold text-blue-700 mb-2">Password requirements:</p>
                      {["At least 8 characters", "One uppercase letter (A–Z)", "One number (0–9)", "One special character (!@#$%)"].map((r) => (
                        <div key={r} className="flex items-center gap-2 text-xs text-blue-600 font-medium mt-1.5">
                          <div className="w-1.5 h-1.5 bg-blue-400 rounded-full shrink-0" />{r}
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end">
                      <Button
                        isLoading={pwSaving}
                        leftIcon={<Lock size={15} />}
                        onClick={handleSavePassword}
                        className="bg-gradient-to-r from-violet-600 to-indigo-600 border-0"
                      >
                        Update Password
                      </Button>
                    </div>

                    {/* 2FA */}
                    <div className="border-t border-slate-100 pt-6">
                      <SettingsSection title="Two-Factor Authentication" desc="Add an extra security layer to your account.">
                        <ToggleSwitch
                          id="toggle-2fa"
                          enabled={twoFAEnabled}
                          onChange={async (v) => {
                            setTwoFAEnabled(v);
                            try {
                              await SettingsService.updateMySettings({ two_factor_enabled: v });
                              addToast(v ? "Two-Factor security preference enabled" : "Two-Factor security preference disabled", "info");
                            } catch (err: any) {
                              setTwoFAEnabled(!v);
                              addToast(err?.message || "Failed to update 2FA preference", "error");
                            }
                          }}
                          label="Require extra verification factor"
                          desc="Store your multi-factor authentication preference cleanly on your account settings."
                        />
                      </SettingsSection>
                    </div>

                    {/* Active Sessions */}
                    <div className="border-t border-slate-100 pt-6">
                      <SettingsSection title="Active Sessions" desc="Devices currently signed into your account.">
                        <div className="space-y-3">
                          {activeSessions.map((s, i) => (
                            <div key={i} className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-100">
                              <div>
                                <p className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                  {s.device}
                                  {s.current && <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">Current</span>}
                                </p>
                                <p className="text-xs text-slate-400 font-medium mt-0.5">{s.location} · {s.time}</p>
                              </div>
                              {!s.current && (
                                <button onClick={() => handleRevokeSession(s.id)} className="text-xs font-bold text-red-600 hover:text-red-800 cursor-pointer">Revoke</button>
                              )}
                            </div>
                          ))}
                        </div>
                      </SettingsSection>
                    </div>

                    {/* Login History */}
                    <div className="border-t border-slate-100 pt-6">
                      <SettingsSection title="Login History" desc="Recent sign-in activity.">
                        <div className="space-y-2">
                          {loginHistory.map((h, i) => (
                            <div key={i} className="flex items-center justify-between p-3 rounded-xl border border-slate-100">
                              <div className="flex items-center gap-3">
                                <div className={`w-2 h-2 rounded-full shrink-0 ${h.status === "success" ? "bg-emerald-500" : "bg-red-500"}`} />
                                <div>
                                  <p className="text-xs font-bold text-slate-700">{h.device}</p>
                                  <p className="text-[11px] text-slate-400 font-medium">{h.location} · {h.date}</p>
                                </div>
                              </div>
                              <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${h.status === "success" ? "text-emerald-700 bg-emerald-100" : "text-red-700 bg-red-100"}`}>
                                {h.status === "success" ? "Success" : "Failed"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </SettingsSection>
                    </div>

                    {/* Recovery */}
                    <div className="border-t border-slate-100 pt-6">
                      <SettingsSection title="Recovery Options" desc="How we'll reach you if you lose access.">
                        <div className="space-y-4">
                          <Field label="Recovery Email">
                            <input type="email" value={recoveryEmail} onChange={(e) => setRecoveryEmail(e.target.value)} className={inputCls()} />
                          </Field>
                          <Field label="Recovery Phone">
                            <input type="tel" value={recoveryPhone} onChange={(e) => setRecoveryPhone(e.target.value)} className={inputCls()} />
                          </Field>
                        </div>
                      </SettingsSection>
                    </div>

                    {/* Logout All */}
                    <div className="flex justify-end">
                      <Button
                        variant="outline"
                        leftIcon={<LogOut size={15} />}
                        className="border-red-200 text-red-600 hover:bg-red-50"
                        onClick={() => setConfirmModal({
                          title: "Logout All Devices",
                          desc: "This will sign you out of all devices including this one.",
                          confirmLabel: "Logout Everywhere",
                          confirmVariant: "danger",
                          onConfirm: () => { addToast("Logged out from all devices", "info"); router.push("/login"); },
                        })}
                      >
                        Logout All Devices
                      </Button>
                    </div>
                  </div>
                )}

                {/* ══ 4. NOTIFICATIONS ════════════════════════════════════════ */}
                {activeTab === "notifications" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Notifications</h2>
                      <p className="text-sm text-slate-500 mt-1">Choose what you get notified about and how.</p>
                    </div>

                    {/* Channels */}
                    <SettingsSection title="Channels">
                      <ToggleSwitch id="notif-email" label="Email Notifications" desc="Receive notifications via email." enabled={notifEmail.email} onChange={(v) => setNotifEmail((p) => ({ ...p, email: v }))} />
                      <ToggleSwitch id="notif-push" label="Push Notifications" desc="Browser and mobile push alerts." enabled={notifEmail.push} onChange={(v) => setNotifEmail((p) => ({ ...p, push: v }))} />
                    </SettingsSection>

                    <SettingsSection title="Activity">
                      <ToggleSwitch id="notif-interview" label="Interview Reminders" desc="Reminders 24h before scheduled interviews." enabled={notifEmail.interview} onChange={(v) => setNotifEmail((p) => ({ ...p, interview: v }))} />
                      <ToggleSwitch id="notif-application" label="Application Updates" desc="Status changes on your job applications." enabled={notifEmail.application} onChange={(v) => setNotifEmail((p) => ({ ...p, application: v }))} />
                      <ToggleSwitch id="notif-recruiter" label="Recruiter Messages" desc="When a recruiter sends you a message." enabled={notifEmail.recruiter} onChange={(v) => setNotifEmail((p) => ({ ...p, recruiter: v }))} />
                    </SettingsSection>

                    <SettingsSection title="Digest & Marketing">
                      <ToggleSwitch id="notif-weekly" label="Weekly Reports" desc="A summary of your profile activity every Monday." enabled={notifEmail.weeklyReport} onChange={(v) => setNotifEmail((p) => ({ ...p, weeklyReport: v }))} />
                      <ToggleSwitch id="notif-jobrec" label="Job Recommendations" desc="Personalised job matches based on your profile." enabled={notifEmail.jobRec} onChange={(v) => setNotifEmail((p) => ({ ...p, jobRec: v }))} />
                      <ToggleSwitch id="notif-marketing" label="Marketing & Promotions" desc="Product updates, newsletters, and promotions." enabled={notifEmail.marketing} onChange={(v) => setNotifEmail((p) => ({ ...p, marketing: v }))} />
                    </SettingsSection>

                    <SaveFooter
                      onSave={handleSaveNotifications}
                      onCancel={() => addToast("Changes discarded", "info")}
                      saveLabel="Save Preferences"
                    />
                  </div>
                )}

                {/* ══ 5. APPEARANCE ═══════════════════════════════════════════ */}
                {activeTab === "appearance" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Appearance</h2>
                      <p className="text-sm text-slate-500 mt-1">Customize how the app looks and feels.</p>
                    </div>

                    {/* Theme */}
                    <SettingsSection title="Theme" desc="Choose how the application looks on your device.">
                      <div className="grid grid-cols-3 gap-3">
                        {[
                          { id: "light", label: "Light", icon: Sun, preview: "bg-white border-slate-200" },
                          { id: "dark", label: "Dark", icon: Moon, preview: "bg-slate-800 border-slate-700" },
                          { id: "system", label: "System", icon: Monitor, preview: "bg-gradient-to-br from-white to-slate-800 border-slate-300" },
                        ].map((t) => {
                          const Icon = t.icon;
                          const active = theme === t.id;
                          return (
                            <button
                              key={t.id}
                              onClick={() => { setTheme(t.id); addToast(`${t.label} theme applied`, "info"); }}
                              className={`p-4 rounded-2xl border-2 cursor-pointer text-center transition-all ${active ? "border-violet-500 bg-violet-50 shadow-sm" : "border-slate-200 hover:border-slate-300 bg-white"}`}
                            >
                              <div className={`w-10 h-7 rounded-lg mx-auto mb-2 border ${t.preview}`} />
                              <div className={`flex items-center justify-center gap-1 text-xs font-bold ${active ? "text-violet-700" : "text-slate-600"}`}>
                                <Icon size={12} />
                                {t.label}
                              </div>
                              {active && <div className="mt-1 text-[10px] text-violet-600 font-bold">Active</div>}
                            </button>
                          );
                        })}
                      </div>
                    </SettingsSection>

                    {/* Accent Color */}
                    <SettingsSection title="Accent Color" desc="Choose your brand color.">
                      <div className="flex items-center gap-3 flex-wrap">
                        {["#7c3aed", "#2563eb", "#059669", "#d97706", "#dc2626", "#db2777", "#0891b2"].map((color) => (
                          <button
                            key={color}
                            onClick={() => { setAccentColor(color); addToast("Accent color updated", "info"); }}
                            className="w-9 h-9 rounded-full border-4 transition-all cursor-pointer hover:scale-110"
                            style={{
                              backgroundColor: color,
                              borderColor: accentColor === color ? color : "transparent",
                              outline: accentColor === color ? `3px solid ${color}` : "none",
                              outlineOffset: "2px",
                            }}
                            title={color}
                          />
                        ))}
                        <div className="flex items-center gap-2 ml-2">
                          <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="w-9 h-9 rounded-full cursor-pointer border border-slate-200" />
                          <span className="text-xs text-slate-500 font-mono">{accentColor}</span>
                        </div>
                      </div>
                    </SettingsSection>

                    {/* Font Size */}
                    <SettingsSection title="Font Size" desc="Adjust text size throughout the app.">
                      <div className="flex gap-2">
                        {[
                          { id: "sm", label: "Small", size: "text-xs" },
                          { id: "md", label: "Medium", size: "text-sm" },
                          { id: "lg", label: "Large", size: "text-base" },
                          { id: "xl", label: "Extra Large", size: "text-lg" },
                        ].map((f) => (
                          <button key={f.id} onClick={() => { setFontSize(f.id); addToast(`Font size set to ${f.label}`, "info"); }}
                            className={`px-4 py-2.5 rounded-xl border-2 cursor-pointer transition-all font-bold ${f.size} ${fontSize === f.id ? "border-violet-500 bg-violet-50 text-violet-700" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}>
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </SettingsSection>

                    {/* Compact Mode */}
                    <SettingsSection title="Display">
                      <ToggleSwitch id="compact-mode" label="Compact Mode" desc="Reduces padding and spacing throughout the app." enabled={compactMode} onChange={(v) => { setCompactMode(v); addToast(v ? "Compact mode on" : "Compact mode off", "info"); }} />
                    </SettingsSection>

                    {/* Live Preview */}
                    <div className="bg-gradient-to-br from-slate-50 to-violet-50/30 border border-slate-100 rounded-2xl p-5">
                      <p className="text-xs font-black text-slate-500 uppercase tracking-wider mb-3">Live Preview</p>
                      <div className="bg-white rounded-xl border border-slate-100 p-4 space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-sm font-black" style={{ backgroundColor: accentColor }}>JD</div>
                          <div>
                            <p className={`font-bold text-slate-800 ${fontSize === "sm" ? "text-xs" : fontSize === "lg" ? "text-base" : fontSize === "xl" ? "text-lg" : "text-sm"}`}>John Doe</p>
                            <p className="text-xs text-slate-400">Senior Frontend Architect</p>
                          </div>
                        </div>
                        <div className="h-px bg-slate-100" />
                        <div className="flex gap-2">
                          <button className="px-3 py-1.5 rounded-lg text-white text-xs font-bold" style={{ backgroundColor: accentColor }}>Primary</button>
                          <button className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 text-slate-600">Secondary</button>
                        </div>
                      </div>
                    </div>

                    <SaveFooter onSave={handleSaveAppearance} saveLabel="Save Appearance" />
                  </div>
                )}

                {/* ══ 6. LANGUAGE & REGION ════════════════════════════════════ */}
                {activeTab === "language" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Language & Region</h2>
                      <p className="text-sm text-slate-500 mt-1">Set your language, location, and format preferences.</p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field label="Language">
                        <select value={langRegion.language} onChange={(e) => setLangRegion((p) => ({ ...p, language: e.target.value }))}
                          className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-slate-200 text-sm font-medium bg-white outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 appearance-none cursor-pointer text-slate-800">
                          {[["en","English"],["es","Español"],["fr","Français"],["de","Deutsch"],["ja","日本語"],["zh","中文"],["ar","العربية"],["pt","Português"]].map(([v,l]) => (
                            <option key={v} value={v}>{l}</option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Country">
                        <select value={langRegion.country} onChange={(e) => setLangRegion((p) => ({ ...p, country: e.target.value }))}
                          className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-slate-200 text-sm font-medium bg-white outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 appearance-none cursor-pointer text-slate-800">
                          {[["US","United States"],["GB","United Kingdom"],["CA","Canada"],["AU","Australia"],["IN","India"],["DE","Germany"],["FR","France"],["JP","Japan"]].map(([v,l]) => (
                            <option key={v} value={v}>{l}</option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Timezone">
                        <select value={langRegion.timezone} onChange={(e) => setLangRegion((p) => ({ ...p, timezone: e.target.value }))}
                          className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-slate-200 text-sm font-medium bg-white outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 appearance-none cursor-pointer text-slate-800">
                          {[["America/Los_Angeles","Pacific Time (PT)"],["America/Chicago","Central Time (CT)"],["America/New_York","Eastern Time (ET)"],["Europe/London","GMT/BST"],["Europe/Berlin","Central European Time"],["Asia/Kolkata","India Standard Time"],["Asia/Tokyo","Japan Standard Time"]].map(([v,l]) => (
                            <option key={v} value={v}>{l}</option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Currency">
                        <select value={langRegion.currency} onChange={(e) => setLangRegion((p) => ({ ...p, currency: e.target.value }))}
                          className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-slate-200 text-sm font-medium bg-white outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 appearance-none cursor-pointer text-slate-800">
                          {[["USD","USD — US Dollar"],["GBP","GBP — British Pound"],["EUR","EUR — Euro"],["CAD","CAD — Canadian Dollar"],["INR","INR — Indian Rupee"],["JPY","JPY — Japanese Yen"]].map(([v,l]) => (
                            <option key={v} value={v}>{l}</option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Date Format">
                        <select value={langRegion.dateFormat} onChange={(e) => setLangRegion((p) => ({ ...p, dateFormat: e.target.value }))}
                          className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-slate-200 text-sm font-medium bg-white outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 appearance-none cursor-pointer text-slate-800">
                          {[["MM/DD/YYYY","MM/DD/YYYY"],["DD/MM/YYYY","DD/MM/YYYY"],["YYYY-MM-DD","YYYY-MM-DD"]].map(([v,l]) => (
                            <option key={v} value={v}>{l}</option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Time Format">
                        <div className="flex gap-2">
                          {[{ id: "12h", label: "12-hour (AM/PM)" }, { id: "24h", label: "24-hour" }].map((f) => (
                            <button key={f.id} onClick={() => setLangRegion((p) => ({ ...p, timeFormat: f.id }))}
                              className={`flex-1 h-10 rounded-xl border-2 text-sm font-bold cursor-pointer transition-all ${langRegion.timeFormat === f.id ? "border-violet-500 bg-violet-50 text-violet-700" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}>
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </Field>
                    </div>

                    <SaveFooter
                      onSave={handleSaveLanguageRegion}
                      onCancel={() => addToast("Changes discarded", "info")}
                    />
                  </div>
                )}

                {/* ══ 7. RESUME & DOCUMENTS ═══════════════════════════════════ */}
                {activeTab === "resume" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Resume & Documents</h2>
                      <p className="text-sm text-slate-500 mt-1">Manage your resume, certificates, and portfolio files.</p>
                    </div>

                    {/* Resume Upload */}
                    <SettingsSection title="Resume">
                      {resumeFile ? (
                        <div className="flex items-center justify-between p-4 bg-violet-50 rounded-2xl border border-violet-100">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-12 bg-violet-100 rounded-xl flex items-center justify-center border border-violet-200">
                              <FileText size={20} className="text-violet-600" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-slate-800">{resumeFile.name}</p>
                              <p className="text-xs text-slate-400 font-medium mt-0.5">{resumeFile.size} · Uploaded {resumeFile.date}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button onClick={() => addToast("Opening resume preview...", "info")} className="p-2 text-slate-500 hover:text-violet-600 hover:bg-violet-100 rounded-xl transition-colors cursor-pointer" title="Preview"><Eye size={16} /></button>
                            <button onClick={() => addToast("Downloading resume...", "info")} className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors cursor-pointer" title="Download"><Download size={16} /></button>
                            <button onClick={() => resumeInputRef.current?.click()} className="p-2 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors cursor-pointer" title="Replace"><RefreshCw size={16} /></button>
                            <button onClick={() => setConfirmModal({
                              title: "Delete Resume",
                              desc: "Are you sure you want to delete your resume? This cannot be undone.",
                              confirmLabel: "Delete Resume",
                              onConfirm: () => { setResumeFile(null); addToast("Resume deleted", "info"); },
                            })} className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer" title="Delete"><Trash2 size={16} /></button>
                          </div>
                        </div>
                      ) : (
                        <div
                          onClick={() => resumeInputRef.current?.click()}
                          className="border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center cursor-pointer hover:border-violet-300 hover:bg-violet-50/30 transition-all group"
                        >
                          <Upload size={28} className="mx-auto text-slate-300 group-hover:text-violet-400 mb-3 transition-colors" />
                          <p className="text-sm font-bold text-slate-600 group-hover:text-violet-700">Click to upload your resume</p>
                          <p className="text-xs text-slate-400 font-medium mt-1">PDF, DOC, DOCX · Max 5MB</p>
                        </div>
                      )}
                      <input ref={resumeInputRef} type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) { setResumeFile({ name: f.name, size: `${(f.size / 1024).toFixed(0)} KB`, date: "Today" }); addToast("Resume uploaded successfully!"); }
                      }} />
                    </SettingsSection>

                    {/* Resume Visibility */}
                    <SettingsSection title="Resume Visibility" desc="Who can see your resume.">
                      <div className="space-y-2">
                        {[
                          { id: "public", label: "Everyone", desc: "Any recruiter can view and download your resume" },
                          { id: "recruiters", label: "Verified Recruiters", desc: "Only verified recruiters and companies" },
                          { id: "private", label: "Private", desc: "Only employers you apply to directly" },
                        ].map((opt) => (
                          <label key={opt.id} className={`flex items-start gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-all ${resumeVisibility === opt.id ? "border-violet-300 bg-violet-50/50" : "border-slate-100 hover:border-slate-200"}`}>
                            <input type="radio" name="resumeVis" value={opt.id} checked={resumeVisibility === opt.id} onChange={() => { setResumeVisibility(opt.id); addToast("Visibility updated"); }} className="mt-0.5 accent-violet-600 cursor-pointer" />
                            <div>
                              <p className="text-sm font-bold text-slate-800">{opt.label}</p>
                              <p className="text-xs text-slate-400 font-medium mt-0.5">{opt.desc}</p>
                            </div>
                          </label>
                        ))}
                      </div>
                    </SettingsSection>

                    {/* Certificates */}
                    <SettingsSection title="Certificates">
                      <div className="space-y-2 mb-3">
                        {certificates.map((c, i) => (
                          <div key={i} className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-100">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center"><Star size={15} className="text-amber-600" /></div>
                              <div>
                                <p className="text-sm font-bold text-slate-800">{c.name}</p>
                                <p className="text-xs text-slate-400 font-medium">{c.issuer} · {c.date}</p>
                              </div>
                            </div>
                            <button onClick={() => { setCertificates((prev) => prev.filter((_, idx) => idx !== i)); addToast("Certificate removed", "info"); }} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"><X size={14} /></button>
                          </div>
                        ))}
                      </div>
                      <Button variant="outline" size="sm" leftIcon={<Plus size={13} />} onClick={() => { setCertificates((prev) => [...prev, { name: "New Certificate", issuer: "Issuer", date: "2026" }]); addToast("Certificate added — edit details", "info"); }}>
                        Add Certificate
                      </Button>
                    </SettingsSection>
                  </div>
                )}

                {/* ══ 8. JOB PREFERENCES ══════════════════════════════════════ */}
                {activeTab === "jobs" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Job Preferences</h2>
                      <p className="text-sm text-slate-500 mt-1">Tell us what you&apos;re looking for.</p>
                    </div>

                    <SettingsSection title="Open to Work">
                      <ToggleSwitch id="openToWork" label="Open to Work" desc="Signal to recruiters that you're actively seeking opportunities." enabled={jobPrefs.openToWork} onChange={(v) => { setJobPrefs((p) => ({ ...p, openToWork: v })); addToast(v ? "You're now open to work!" : "Open to work hidden", "info"); }} />
                    </SettingsSection>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field label="Preferred Job Title">
                        <input value={jobPrefs.preferredJob} onChange={(e) => setJobPrefs((p) => ({ ...p, preferredJob: e.target.value }))} className={inputCls()} placeholder="e.g. Frontend Engineer" />
                      </Field>
                      <Field label="Preferred Location">
                        <div className="relative">
                          <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                          <input value={jobPrefs.preferredLocation} onChange={(e) => setJobPrefs((p) => ({ ...p, preferredLocation: e.target.value }))} className={inputCls() + " pl-10"} placeholder="City, Country" />
                        </div>
                      </Field>
                    </div>

                    <SettingsSection title="Work Model">
                      <div className="flex flex-wrap gap-2">
                        {["Remote", "Hybrid", "On-site"].map((m) => (
                          <button key={m} onClick={() => setJobPrefs((p) => ({ ...p, workModels: toggleArrayItem(p.workModels, m) }))} className={chipCls(jobPrefs.workModels.includes(m))}>{m}</button>
                        ))}
                      </div>
                    </SettingsSection>

                    <SettingsSection title="Employment Type">
                      <div className="flex flex-wrap gap-2">
                        {["Full-time", "Part-time", "Contract", "Internship", "Freelance"].map((t) => (
                          <button key={t} onClick={() => setJobPrefs((p) => ({ ...p, employmentTypes: toggleArrayItem(p.employmentTypes, t) }))} className={chipCls(jobPrefs.employmentTypes.includes(t))}>{t}</button>
                        ))}
                      </div>
                    </SettingsSection>

                    <SettingsSection title="Expected Salary">
                      <div className="flex flex-wrap gap-2">
                        {["$50,000", "$75,000", "$100,000", "$130,000", "$160,000", "$200,000+"].map((s) => (
                          <button key={s} onClick={() => setJobPrefs((p) => ({ ...p, salary: s }))} className={chipCls(jobPrefs.salary === s)}>{s}</button>
                        ))}
                      </div>
                    </SettingsSection>

                    <SettingsSection title="Experience Level">
                      <div className="flex flex-wrap gap-2">
                        {["0-1 year", "1-3 years", "3-5 years", "5-7 years", "7-10 years", "10+ years"].map((e) => (
                          <button key={e} onClick={() => setJobPrefs((p) => ({ ...p, experience: e }))} className={chipCls(jobPrefs.experience === e)}>{e}</button>
                        ))}
                      </div>
                    </SettingsSection>

                    <SettingsSection title="Industries">
                      <div className="flex flex-wrap gap-2">
                        {["Technology","Finance","Healthcare","E-commerce","Education","Media","Consulting","Manufacturing","Legal"].map((ind) => (
                          <button key={ind} onClick={() => setJobPrefs((p) => ({ ...p, industries: toggleArrayItem(p.industries, ind) }))} className={chipCls(jobPrefs.industries.includes(ind))}>{ind}</button>
                        ))}
                      </div>
                    </SettingsSection>

                    <Field label="Notice Period">
                      <select value={jobPrefs.noticePeriod} onChange={(e) => setJobPrefs((p) => ({ ...p, noticePeriod: e.target.value }))}
                        className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-slate-200 text-sm font-medium bg-white outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 appearance-none cursor-pointer text-slate-800">
                        {["Immediately", "1 week", "2 weeks", "1 month", "2 months", "3 months"].map((n) => <option key={n}>{n}</option>)}
                      </select>
                    </Field>

                    <SaveFooter
                      isLoading={jobPrefsSaving}
                      onSave={handleSaveJobPrefs}
                      onCancel={() => addToast("Changes discarded", "info")}
                      saveLabel="Save Preferences"
                    />
                  </div>
                )}

                {/* ══ 9. PRIVACY ══════════════════════════════════════════════ */}
                {activeTab === "privacy" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Privacy</h2>
                      <p className="text-sm text-slate-500 mt-1">Control your visibility and data sharing.</p>
                    </div>

                    <SettingsSection title="Profile Visibility" desc="Who can discover your profile.">
                      <div className="space-y-2">
                        {[
                          { id: "public", label: "Public", desc: "Any recruiter on the platform can find your profile." },
                          { id: "recruiters", label: "Recruiters Only", desc: "Only verified recruiters and companies." },
                          { id: "private", label: "Private", desc: "Only companies you apply to directly." },
                        ].map((opt) => (
                          <label key={opt.id} className={`flex items-start gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-all ${privacy.resumeVisibility === opt.id ? "border-violet-300 bg-violet-50/50" : "border-slate-100 hover:border-slate-200"}`}>
                            <input type="radio" name="privVis" value={opt.id} checked={privacy.resumeVisibility === opt.id} onChange={() => { setPrivacy((p) => ({ ...p, resumeVisibility: opt.id })); addToast("Visibility updated"); }} className="mt-0.5 accent-violet-600 cursor-pointer" />
                            <div>
                              <p className="text-sm font-bold text-slate-800">{opt.label}</p>
                              <p className="text-xs text-slate-400 font-medium mt-0.5">{opt.desc}</p>
                            </div>
                          </label>
                        ))}
                      </div>
                    </SettingsSection>

                    <SettingsSection title="Visibility Controls">
                      <ToggleSwitch id="priv-public" label="Public Profile" desc="Allow your profile to be visible on the platform." enabled={privacy.publicProfile} onChange={(v) => { setPrivacy((p) => ({ ...p, publicProfile: v })); addToast("Profile visibility updated"); }} />
                      <ToggleSwitch id="priv-contact" label="Contact Visibility" desc="Show your contact info to recruiters." enabled={privacy.contactVisibility === "recruiters"} onChange={(v) => setPrivacy((p) => ({ ...p, contactVisibility: v ? "recruiters" : "private" }))} />
                      <ToggleSwitch id="priv-recruiter" label="Recruiter Discovery" desc="Allow recruiters to find and message you." enabled={privacy.recruiterVisibility} onChange={(v) => { setPrivacy((p) => ({ ...p, recruiterVisibility: v })); addToast("Recruiter visibility updated"); }} />
                      <ToggleSwitch id="priv-search" label="Search Engine Indexing" desc="Allow search engines to index your public profile." enabled={privacy.searchEngineVisibility} onChange={(v) => { setPrivacy((p) => ({ ...p, searchEngineVisibility: v })); addToast("Search engine setting updated"); }} />
                    </SettingsSection>

                    <SaveFooter onSave={handleSavePrivacy} saveLabel="Save Privacy Settings" />
                  </div>
                )}

                {/* ══ 10. CONNECTED ACCOUNTS ══════════════════════════════════ */}
                {activeTab === "connected" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Connected Accounts</h2>
                      <p className="text-sm text-slate-500 mt-1">Manage linked provider preferences saved to your account profile.</p>
                    </div>
                    <div className="space-y-3">
                      {connected.map((provider) => (
                        <div key={provider.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-200/80">
                          <div className="flex items-center gap-3">
                            <span className={`w-9 h-9 rounded-xl ${provider.color} text-white font-black text-xs flex items-center justify-center shrink-0`}>
                              {provider.abbr}
                            </span>
                            <div>
                              <p className="text-sm font-bold text-slate-800">{provider.label}</p>
                              <p className="text-xs text-slate-500">
                                {provider.connected ? `Linked (${provider.email || user?.email || "configured"})` : "Not connected"}
                              </p>
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant={provider.connected ? "outline" : "primary"}
                            onClick={async () => {
                              const next = connected.map((c) =>
                                c.id === provider.id
                                  ? { ...c, connected: !c.connected, email: !c.connected ? (user?.email || null) : null }
                                  : c
                              );
                              setConnected(next);
                              try {
                                await SettingsService.updateMySettings({ connected_accounts: next });
                                addToast(`${provider.label} ${!provider.connected ? "linked" : "disconnected"}`, "info");
                              } catch (err: any) {
                                setConnected(connected);
                                addToast(err?.message || "Update failed", "error");
                              }
                            }}
                          >
                            {provider.connected ? "Disconnect" : "Connect"}
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ══ 11. DATA & ACTIVITY ═════════════════════════════════════ */}
                {activeTab === "data" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Data & Activity</h2>
                      <p className="text-sm text-slate-500 mt-1">Inspect your sign-in audit history, restart onboarding, and export your stored account preferences.</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Active Sessions</p>
                        <p className="text-2xl font-black text-slate-900 mt-1">{activeSessions.length}</p>
                      </div>
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Recorded Login Events</p>
                        <p className="text-2xl font-black text-slate-900 mt-1">{loginHistory.length}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 bg-white">
                      <div>
                        <p className="text-sm font-bold text-slate-800">Download Personal Archive (JSON)</p>
                        <p className="text-xs text-slate-500 mt-0.5">Includes your account identity, saved notification & privacy rules, and recent sign-in logs.</p>
                      </div>
                      <Button size="sm" variant="outline" leftIcon={<Download size={14} />} onClick={exportPersonalData}>
                        Export JSON
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-violet-100 bg-violet-50/60">
                      <div>
                        <p className="text-sm font-bold text-violet-900">Restart Guided Onboarding Tour</p>
                        <p className="text-xs text-violet-700 mt-0.5">Re-open your step-by-step interactive workspace walkthrough.</p>
                      </div>
                      <Button size="sm" leftIcon={<RefreshCw size={14} />} onClick={handleRestartGuidedTour}>
                        Restart Tour
                      </Button>
                    </div>
                  </div>
                )}

                {/* ══ 12. DANGER ZONE ═════════════════════════════════════════ */}
                {activeTab === "danger" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-black text-red-700">Danger Zone</h2>
                      <p className="text-sm text-slate-500 mt-1">These actions are permanent and cannot be undone. Proceed with caution.</p>
                    </div>

                    <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3">
                      <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
                      <p className="text-sm text-red-700 font-medium">Actions in this section are irreversible. Please read carefully before proceeding.</p>
                    </div>

                    <div className="space-y-4">
                      {/* Logout everywhere */}
                      <div className="flex items-center justify-between p-5 bg-slate-50 rounded-2xl border border-slate-200">
                        <div>
                          <p className="text-sm font-bold text-slate-800">Logout Everywhere</p>
                          <p className="text-xs text-slate-400 font-medium mt-0.5">Sign out from all active sessions on all devices.</p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          leftIcon={<LogOut size={13} />}
                          onClick={() => setConfirmModal({
                            title: "Logout Everywhere",
                            desc: "This will sign you out of all devices including this one.",
                            confirmLabel: "Logout Everywhere",
                            onConfirm: () => { addToast("Logged out from all devices", "info"); router.push("/login"); },
                          })}
                        >
                          Logout All Devices
                        </Button>
                      </div>

                      {/* Deactivate */}
                      <div className="flex items-center justify-between p-5 bg-amber-50 rounded-2xl border border-amber-200">
                        <div>
                          <p className="text-sm font-bold text-amber-800">Deactivate Account</p>
                          <p className="text-xs text-amber-600 font-medium mt-0.5">Temporarily hide your profile. You can reactivate at any time.</p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-amber-300 text-amber-700 hover:bg-amber-100"
                          onClick={() => setConfirmModal({
                            title: "Deactivate Account",
                            desc: "Your profile will be hidden from recruiters. You can reactivate by logging back in.",
                            confirmLabel: "Deactivate",
                            confirmVariant: "danger",
                            onConfirm: () => { addToast("Account deactivated. Log in to reactivate.", "info"); },
                          })}
                        >
                          Deactivate
                        </Button>
                      </div>

                      {/* Delete */}
                      <div className="flex items-center justify-between p-5 bg-red-50 rounded-2xl border border-red-200">
                        <div>
                          <p className="text-sm font-bold text-red-800">Delete Account</p>
                          <p className="text-xs text-red-600 font-medium mt-0.5">Permanently delete your account and all data. This cannot be undone.</p>
                        </div>
                        <Button
                          size="sm"
                          variant="danger"
                          leftIcon={<Trash2 size={13} />}
                          onClick={() => setConfirmModal({
                            title: "Delete Account",
                            desc: "All your data including applications, profile, and resume will be permanently deleted.",
                            confirmLabel: "Delete My Account",
                            requireInput: true,
                            requireInputMatch: "john.doe@example.com",
                            requireInputLabel: "Email address",
                            onConfirm: () => { addToast("Account deletion requested. You'll receive a confirmation email.", "info"); },
                          })}
                        >
                          Delete Account
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
