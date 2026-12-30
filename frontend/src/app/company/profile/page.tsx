"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  Building,
  Mail,
  User,
  MapPin,
  Globe,
  Phone,
  Briefcase,
  Save,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Users,
  Calendar,
  TrendingUp,
  Clock,
  Layers,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  Award,
  Zap,
  BarChart2,
  X
} from "lucide-react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { Button } from "@/components/Button/Button";
import { api } from "@/services/api";

interface RecruiterStats {
  activeJobs: number;
  totalJobs: number;
  totalCandidates: number;
  totalApplications: number;
  interviewsToday: number;
  averageHireDays: number;
  hiringFunnel: Array<{ stage: string; count: number }>;
}

export default function CompanyProfilePage() {
  const { user, updateUser } = useAuth();
  const initials = user
    ? `${user.first_name?.[0] ?? ""}${user.last_name?.[0] ?? ""}`.toUpperCase()
    : "RC";

  const [loading, setLoading] = useState(true);
  const [savingUser, setSavingUser] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // Recruiter user form
  const [userForm, setUserForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone_number: "",
  });

  // Company form
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [companyForm, setCompanyForm] = useState({
    name: "",
    industry: "",
    location: "",
    company_size: "",
    website: "",
    email: "",
    phone: "",
    founded_year: "",
    linkedin_url: "",
    description: "",
  });

  // Realtime analytics stats
  const [stats, setStats] = useState<RecruiterStats>({
    activeJobs: 0,
    totalJobs: 0,
    totalCandidates: 0,
    totalApplications: 0,
    interviewsToday: 0,
    averageHireDays: 0,
    hiringFunnel: [],
  });

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);

      // 1. Fetch current user info
      const meRes: any = await api.get("/auth/me").catch(() => null);
      const currentUser = meRes?.data || meRes || user;

      if (currentUser) {
        setUserForm({
          first_name: currentUser.first_name || currentUser.firstName || "",
          last_name: currentUser.last_name || currentUser.lastName || "",
          email: currentUser.email || "",
          phone_number: currentUser.phone_number || currentUser.phone || "",
        });
      }

      // 2. Fetch recruiter analytics
      const analyticsRes: any = await api.get("/analytics/recruiter").catch(() => null);
      const analytics = analyticsRes?.data || analyticsRes || {};

      setStats({
        activeJobs: analytics.active_jobs ?? analytics.published_jobs ?? 0,
        totalJobs: analytics.total_jobs ?? 0,
        totalCandidates: analytics.total_candidates ?? 0,
        totalApplications: analytics.total_applications ?? analytics.applications_received ?? 0,
        interviewsToday: analytics.interviews_today ?? 0,
        averageHireDays: analytics.average_hire_days ?? 0,
        hiringFunnel: analytics.hiring_funnel || [],
      });

      // 3. Fetch recruiter company info securely via /companies/me
      let myCompany: any = await api.get("/companies/me").catch(() => null);
      if (!myCompany) {
        const companiesRes: any = await api.get("/companies?size=50").catch(() => null);
        const companyItems = companiesRes?.items || companiesRes?.data?.items || [];
        myCompany = companyItems.find((c: any) => c.created_by === currentUser?.id) || null;
      }

      if (myCompany) {
        setCompanyId(myCompany.id);
        setCompanyForm({
          name: myCompany.name || "",
          industry: myCompany.industry || "",
          location: myCompany.location || "",
          company_size: myCompany.company_size || "",
          website: myCompany.website || "",
          email: myCompany.email || "",
          phone: myCompany.phone || "",
          founded_year: myCompany.founded_year ? String(myCompany.founded_year) : "",
          linkedin_url: myCompany.linkedin_url || "",
          description: myCompany.description || "",
        });
      } else {
        setCompanyId(null);
      }
    } catch (err) {
      console.error("Failed loading recruiter profile data", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Save personal details
  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingUser(true);

    try {
      await api.patch(`/users/${user.id}`, {
        first_name: userForm.first_name,
        last_name: userForm.last_name,
        phone_number: userForm.phone_number,
      });

      updateUser({
        first_name: userForm.first_name,
        last_name: userForm.last_name,
      } as any);

      showToast("Personal details updated successfully!");
    } catch (err: any) {
      showToast(err?.message || "Failed to update personal details", "error");
    } finally {
      setSavingUser(false);
    }
  };

  // Save company details
  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCompany(true);

    try {
      const payload: any = {
        name: companyForm.name,
        industry: companyForm.industry || null,
        location: companyForm.location || null,
        company_size: companyForm.company_size || null,
        website: companyForm.website || null,
        email: companyForm.email || null,
        phone: companyForm.phone || null,
        description: companyForm.description || null,
        linkedin_url: companyForm.linkedin_url || null,
      };

      if (companyForm.founded_year) {
        payload.founded_year = parseInt(companyForm.founded_year, 10);
      }

      if (companyId) {
        await api.put(`/companies/${companyId}`, payload);
        showToast("Company profile updated successfully!");
      } else {
        const created: any = await api.post("/companies", payload);
        const data = created.data || created;
        if (data?.id) setCompanyId(data.id);
        showToast("Company registered successfully!");
      }
      await loadData();
    } catch (err: any) {
      showToast(err?.message || "Failed to save company details", "error");
    } finally {
      setSavingCompany(false);
    }
  };

  // Calculate completeness percentage
  const completeness = React.useMemo(() => {
    let filled = 0;
    const total = 8;
    if (userForm.first_name) filled++;
    if (userForm.last_name) filled++;
    if (userForm.phone_number) filled++;
    if (companyForm.name) filled++;
    if (companyForm.industry) filled++;
    if (companyForm.location) filled++;
    if (companyForm.website) filled++;
    if (companyForm.description) filled++;
    return Math.min(100, Math.round((filled / total) * 100));
  }, [userForm, companyForm]);

  return (
    <RoleGuard allowedRoles={["recruiter", "hr_manager", "admin"]}>
      <div className="min-h-screen bg-slate-50/70 pb-16 font-sans">

        {/* TOAST */}
        {toast && (
          <div className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-2xl shadow-2xl border font-bold text-sm flex items-center gap-3 animate-in slide-in-from-top-4 ${
            toast.type === "success"
              ? "bg-slate-900/90 border-violet-500/50 text-white backdrop-blur-md"
              : "bg-red-950/90 border-red-500/50 text-white backdrop-blur-md"
          }`}>
            {toast.type === "success" ? <CheckCircle2 size={18} className="text-emerald-400" /> : <AlertTriangle size={18} className="text-red-400" />}
            <span>{toast.message}</span>
            <button onClick={() => setToast(null)} className="ml-2 opacity-80 hover:opacity-100 cursor-pointer">
              <X size={14} />
            </button>
          </div>
        )}

        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">

          {/* HERO BANNER SECTION */}
          <div data-tour="company-profile" className="relative bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl overflow-hidden shadow-2xl border border-slate-800">
            {/* Ambient Lighting Orbs */}
            <div className="absolute inset-0 opacity-25 pointer-events-none">
              <div className="absolute top-0 right-1/4 w-96 h-96 bg-violet-600 rounded-full blur-3xl" />
              <div className="absolute -bottom-10 left-10 w-80 h-80 bg-indigo-500 rounded-full blur-3xl" />
            </div>

            {/* Top Bar Accent */}
            <div className="h-32 sm:h-36 bg-gradient-to-r from-violet-600/30 via-indigo-600/20 to-purple-600/30 backdrop-blur-md relative border-b border-white/10 flex items-center justify-between px-6 sm:px-8">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-violet-200 bg-white/10 px-3.5 py-1.5 rounded-full border border-white/15 backdrop-blur-md">
                <Sparkles size={14} className="text-amber-300 animate-pulse" />
                Verified Recruiter & Hiring Partner
              </div>
              <Button
                variant="outline"
                size="sm"
                isLoading={loading}
                onClick={loadData}
                leftIcon={<RefreshCw size={13} />}
                className="bg-white/10 border-white/20 text-white hover:bg-white/20 text-xs font-bold backdrop-blur-md"
              >
                Live Sync
              </Button>
            </div>

            {/* Profile Avatar & Header info */}
            <div className="px-6 sm:px-8 pb-8 pt-0 relative z-10">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 -mt-12 sm:-mt-14">
                
                {/* Left: Avatar & Text */}
                <div className="flex flex-col sm:flex-row items-center sm:items-end gap-6 text-center sm:text-left">
                  <div className="relative group">
                    <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-gradient-to-br from-violet-600 via-indigo-600 to-violet-800 p-1 shadow-2xl ring-4 ring-slate-900 shrink-0">
                      <div className="w-full h-full bg-slate-900 rounded-[14px] flex items-center justify-center text-white font-black text-4xl">
                        {initials}
                      </div>
                    </div>
                    <span className="absolute bottom-2 right-2 w-4 h-4 bg-emerald-500 border-2 border-slate-900 rounded-full" title="Active Hiring Partner" />
                  </div>

                  <div>
                    <div className="flex items-center justify-center sm:justify-start gap-3 flex-wrap">
                      <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                        {userForm.first_name || "Recruiter"} {userForm.last_name}
                      </h1>
                      <span className="px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/30 text-violet-300 font-bold text-xs uppercase tracking-wider backdrop-blur-md">
                        {user?.role || "Recruiter"}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-slate-300 mt-1.5 flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                      <Building size={15} className="text-violet-400" />
                      <span className="text-white font-semibold">{companyForm.name || "AI Recruitment Partner"}</span>
                      <span className="text-slate-600">•</span>
                      <Mail size={15} className="text-slate-400" />
                      <span className="text-slate-300">{userForm.email}</span>
                    </p>
                  </div>
                </div>

                {/* Right: Quick Badges */}
                <div className="flex items-center justify-center gap-3">
                  <div className="px-4 py-3 rounded-2xl bg-white/5 border border-white/10 text-center backdrop-blur-md">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Profile Health</p>
                    <p className="text-xl font-black text-emerald-400 mt-0.5">{completeness}%</p>
                  </div>
                  <div className="px-4 py-3 rounded-2xl bg-white/5 border border-white/10 text-center backdrop-blur-md">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active Jobs</p>
                    <p className="text-xl font-black text-violet-400 mt-0.5">{stats.activeJobs}</p>
                  </div>
                </div>

              </div>
            </div>
          </div>

          {/* REALTIME RECRUITER METRICS GRID */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-lg transition-all group">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Active Jobs</p>
                <div className="p-2 bg-violet-50 text-violet-600 rounded-xl group-hover:scale-110 transition-transform">
                  <Briefcase size={16} />
                </div>
              </div>
              <p className="text-3xl font-black text-slate-900">{stats.activeJobs}</p>
              <p className="text-xs font-semibold text-slate-500 mt-1">{stats.totalJobs} total jobs posted</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-lg transition-all group">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Applications</p>
                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl group-hover:scale-110 transition-transform">
                  <Users size={16} />
                </div>
              </div>
              <p className="text-3xl font-black text-slate-900">{stats.totalApplications}</p>
              <p className="text-xs font-semibold text-slate-500 mt-1">Total received</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-lg transition-all group">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Candidates</p>
                <div className="p-2 bg-amber-50 text-amber-600 rounded-xl group-hover:scale-110 transition-transform">
                  <Award size={16} />
                </div>
              </div>
              <p className="text-3xl font-black text-slate-900">{stats.totalCandidates}</p>
              <p className="text-xs font-semibold text-slate-500 mt-1">Unique applicants</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-lg transition-all group">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Interviews</p>
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl group-hover:scale-110 transition-transform">
                  <Calendar size={16} />
                </div>
              </div>
              <p className="text-3xl font-black text-slate-900">{stats.interviewsToday}</p>
              <p className="text-xs font-semibold text-slate-500 mt-1">Scheduled today</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-lg transition-all group">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Time to Hire</p>
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl group-hover:scale-110 transition-transform">
                  <TrendingUp size={16} />
                </div>
              </div>
              <p className="text-3xl font-black text-slate-900">{stats.averageHireDays} <span className="text-xs font-bold text-slate-500">Days</span></p>
              <p className="text-xs font-semibold text-slate-500 mt-1">Average pipeline time</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-lg transition-all group">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Hiring Status</p>
                <div className="p-2 bg-teal-50 text-teal-600 rounded-xl group-hover:scale-110 transition-transform">
                  <ShieldCheck size={16} />
                </div>
              </div>
              <p className="text-base font-black text-emerald-600 mt-2 flex items-center gap-1">
                <CheckCircle2 size={16} /> Verified
              </p>
              <p className="text-xs font-semibold text-slate-500 mt-1">Authorized Manager</p>
            </div>
          </div>

          {/* MAIN GRID: FORMS AND PIPELINE */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* LEFT COLUMN (2 COLS): PERSONAL & COMPANY FORMS */}
            <div className="lg:col-span-2 space-y-8">
              
              {/* PERSONAL RECRUITER DETAILS FORM */}
              <form onSubmit={handleSaveUser} className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 sm:p-8 space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-violet-50 text-violet-600 rounded-xl">
                      <User size={20} />
                    </div>
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Personal Recruiter Identity</h2>
                      <p className="text-xs font-semibold text-slate-400 mt-0.5">Manage your personal account credentials</p>
                    </div>
                  </div>
                  <Button type="submit" isLoading={savingUser} leftIcon={<Save size={15} />} className="bg-violet-600 hover:bg-violet-700">
                    Save Personal Info
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">First Name *</label>
                    <input
                      type="text"
                      required
                      value={userForm.first_name}
                      onChange={(e) => setUserForm({ ...userForm, first_name: e.target.value })}
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Last Name *</label>
                    <input
                      type="text"
                      required
                      value={userForm.last_name}
                      onChange={(e) => setUserForm({ ...userForm, last_name: e.target.value })}
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Email Address</label>
                    <input
                      type="email"
                      disabled
                      value={userForm.email}
                      className="w-full h-11 px-4 rounded-xl border border-slate-150 bg-slate-50 text-sm font-medium text-slate-500 outline-none cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Phone Number</label>
                    <input
                      type="text"
                      value={userForm.phone_number}
                      onChange={(e) => setUserForm({ ...userForm, phone_number: e.target.value })}
                      placeholder="+1 (555) 000-0000"
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
                    />
                  </div>
                </div>
              </form>

              {/* COMPANY PROFILE DETAILS FORM */}
              <form onSubmit={handleSaveCompany} className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 sm:p-8 space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                      <Building size={20} />
                    </div>
                    <div>
                      <h2 className="text-xl font-black text-slate-900">Corporate Branding & Information</h2>
                      <p className="text-xs font-semibold text-slate-400 mt-0.5">Manage public company profile, headquarters, and culture</p>
                    </div>
                  </div>
                  <Button type="submit" isLoading={savingCompany} leftIcon={<Save size={15} />} className="bg-violet-600 hover:bg-violet-700">
                    Save Company Profile
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Company Name *</label>
                    <input
                      type="text"
                      required
                      value={companyForm.name}
                      onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                      placeholder="e.g. Acme Tech Solutions"
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Industry</label>
                    <input
                      type="text"
                      value={companyForm.industry}
                      onChange={(e) => setCompanyForm({ ...companyForm, industry: e.target.value })}
                      placeholder="e.g. Software / Technology"
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Headquarters Location</label>
                    <input
                      type="text"
                      value={companyForm.location}
                      onChange={(e) => setCompanyForm({ ...companyForm, location: e.target.value })}
                      placeholder="e.g. San Francisco, CA / Remote"
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Company Size</label>
                    <select
                      value={companyForm.company_size}
                      onChange={(e) => setCompanyForm({ ...companyForm, company_size: e.target.value })}
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 bg-white"
                    >
                      <option value="">Select size</option>
                      <option value="1-10">1 - 10 employees</option>
                      <option value="11-50">11 - 50 employees</option>
                      <option value="51-200">51 - 200 employees</option>
                      <option value="201-500">201 - 500 employees</option>
                      <option value="501-1000">501 - 1000 employees</option>
                      <option value="1000+">1000+ employees</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Official Website</label>
                    <input
                      type="text"
                      value={companyForm.website}
                      onChange={(e) => setCompanyForm({ ...companyForm, website: e.target.value })}
                      placeholder="https://example.com"
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">LinkedIn Profile</label>
                    <input
                      type="text"
                      value={companyForm.linkedin_url}
                      onChange={(e) => setCompanyForm({ ...companyForm, linkedin_url: e.target.value })}
                      placeholder="https://linkedin.com/company/example"
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Contact Email</label>
                    <input
                      type="email"
                      value={companyForm.email}
                      onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                      placeholder="careers@example.com"
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Founded Year</label>
                    <input
                      type="number"
                      value={companyForm.founded_year}
                      onChange={(e) => setCompanyForm({ ...companyForm, founded_year: e.target.value })}
                      placeholder="2020"
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Company Overview & Culture</label>
                    <textarea
                      rows={4}
                      value={companyForm.description}
                      onChange={(e) => setCompanyForm({ ...companyForm, description: e.target.value })}
                      placeholder="Describe company mission, hiring goals, engineering tech stack..."
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
                    />
                  </div>
                </div>
              </form>

            </div>

            {/* RIGHT COLUMN (1 COL): PIPELINE & PROFILE HEALTH WIDGETS */}
            <div className="space-y-8">
              
              {/* PROFILE COMPLETENESS WIDGET */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-black text-slate-900">Profile Completeness</h3>
                  <span className="text-sm font-black text-violet-600">{completeness}%</span>
                </div>

                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-violet-600 to-indigo-600 rounded-full transition-all duration-500"
                    style={{ width: `${completeness}%` }}
                  />
                </div>

                <p className="text-xs font-semibold text-slate-500 leading-relaxed">
                  {completeness >= 80
                    ? "Your recruiter profile is verified and complete. Candidates can view your company details."
                    : "Complete all company and contact fields to maximize candidate application conversion."}
                </p>
              </div>

              {/* HIRING PIPELINE SUMMARY */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <BarChart2 size={18} className="text-violet-600" />
                    <h3 className="text-base font-black text-slate-900">Hiring Pipeline</h3>
                  </div>
                  <span className="text-xs font-bold text-slate-400">Realtime</span>
                </div>

                {stats.hiringFunnel.length > 0 ? (
                  <div className="space-y-3">
                    {stats.hiringFunnel.map((item, idx) => {
                      const maxVal = Math.max(...stats.hiringFunnel.map(f => f.count), 1);
                      const pct = Math.round((item.count / maxVal) * 100);

                      return (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span className="text-slate-700">{item.stage}</span>
                            <span className="text-violet-700">{item.count}</span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-violet-500 to-indigo-600 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-6 text-slate-400">
                    <Clock size={24} className="mx-auto mb-2 text-slate-300" />
                    <p className="text-xs font-semibold">No active pipeline data available yet.</p>
                  </div>
                )}
              </div>

              {/* QUICK RECRUITER ACTIONS */}
              <div className="bg-gradient-to-br from-slate-900 to-indigo-950 rounded-3xl p-6 text-white space-y-4 shadow-xl">
                <div className="flex items-center gap-2 text-violet-300 font-bold text-xs uppercase tracking-wider">
                  <Zap size={14} className="text-amber-300" />
                  Quick Actions
                </div>
                <h4 className="text-lg font-black leading-snug">Managing Your Hiring Campaign</h4>
                <p className="text-xs text-slate-300 leading-relaxed font-medium">
                  Review applicant profiles, schedule interviews, and track performance from your dashboard.
                </p>
                <Button
                  onClick={loadData}
                  leftIcon={<RefreshCw size={14} />}
                  className="w-full bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs"
                >
                  Refresh Live Pipeline Data
                </Button>
              </div>

            </div>

          </div>

        </div>
      </div>
    </RoleGuard>
  );
}
