"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Users, Briefcase, FileText, TrendingUp, Award, Target,
  BarChart2, PieChart, RefreshCw, Loader2, AlertCircle,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { RoleGuard } from "@/components/auth/RoleGuard";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000/api/v1";

interface AnalyticsSummary {
  total_candidates: number;
  active_jobs: number;
  total_jobs: number;
  total_applications: number;
  available_candidates: number;
  open_to_offers: number;
  total_recruiters: number;
  hired_count: number;
  offer_rate: number;
  applications_by_status: Record<string, number>;
  hiring_funnel: Array<{ stage: string; count: number }>;
}

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return String(n);
}

function pct(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`bg-slate-100 rounded-lg animate-pulse ${className}`} />;
}

function KpiCard({
  title, value, subtitle, icon: Icon, color, loading,
}: {
  title: string; value: string | number; subtitle?: string;
  icon: React.ElementType; color: string; loading?: boolean;
}) {
  const colorMap: Record<string, { bg: string; text: string; icon: string }> = {
    violet: { bg: "bg-violet-50", text: "text-violet-700", icon: "text-violet-600" },
    blue: { bg: "bg-blue-50", text: "text-blue-700", icon: "text-blue-600" },
    emerald: { bg: "bg-emerald-50", text: "text-emerald-700", icon: "text-emerald-600" },
    amber: { bg: "bg-amber-50", text: "text-amber-700", icon: "text-amber-600" },
    indigo: { bg: "bg-indigo-50", text: "text-indigo-700", icon: "text-indigo-600" },
    rose: { bg: "bg-rose-50", text: "text-rose-700", icon: "text-rose-600" },
  };
  const c = colorMap[color] ?? colorMap.violet;

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex items-start gap-4 hover:shadow-md transition-shadow">
      <div className={`p-3 rounded-xl ${c.bg} shrink-0`}>
        <Icon size={20} className={c.icon} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">{title}</p>
        {loading ? (
          <Skeleton className="h-7 w-24 mb-1" />
        ) : (
          <p className="text-2xl font-black text-slate-900">{value}</p>
        )}
        {subtitle && (
          loading ? <Skeleton className="h-3 w-32 mt-1" /> :
          <p className="text-xs font-semibold text-slate-400 mt-0.5">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

function StatusBar({ label, count, total, color }: { label: string; count: number; total: number; color: string }) {
  const width = pct(count, total);
  const colors: Record<string, string> = {
    slate: "bg-slate-400",
    blue: "bg-blue-500",
    violet: "bg-violet-500",
    amber: "bg-amber-500",
    emerald: "bg-emerald-500",
    red: "bg-red-500",
    rose: "bg-rose-500",
  };
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="text-slate-600 capitalize">{label}</span>
        <span className="text-slate-500">{count} ({width}%)</span>
      </div>
      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${colors[color] ?? "bg-violet-500"}`}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

function FunnelBar({ stage, count, maxCount }: { stage: string; count: number; maxCount: number }) {
  const width = maxCount > 0 ? pct(count, maxCount) : 0;
  return (
    <div className="flex items-center gap-4">
      <span className="text-xs font-bold text-slate-500 w-28 shrink-0">{stage}</span>
      <div className="flex-1 bg-slate-100 h-7 rounded-lg overflow-hidden relative">
        <div
          className="h-full bg-gradient-to-r from-violet-600 to-indigo-500 rounded-lg transition-all duration-700"
          style={{ width: `${width}%` }}
        />
        <span className="absolute inset-0 flex items-center px-3 text-xs font-bold text-slate-700">
          {fmt(count)}
        </span>
      </div>
      <span className="text-xs font-semibold text-slate-400 w-10 text-right shrink-0">{width}%</span>
    </div>
  );
}

export default function AnalyticsPage() {
  const { user } = useAuth();
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  const [exporting, setExporting] = useState<"pdf" | "excel" | null>(null);

  const handleExport = async (format: "pdf" | "excel") => {
    try {
      setExporting(format);
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_BASE}/analytics/recruiter/export?format=${format}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Analytics_Report_${new Date().toISOString().slice(0, 10)}.${format === "excel" ? "xlsx" : "pdf"}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err.message || "Failed to export report");
    } finally {
      setExporting(null);
    }
  };

  const fetchSummary = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_BASE}/analytics/summary`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Request failed (${res.status})`);
      }
      const json: AnalyticsSummary = await res.json();
      setData(json);
      setLastRefresh(new Date());
    } catch (err: any) {
      setError(err.message || "Failed to load analytics data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSummary(); }, [fetchSummary]);

  const statusColors: Record<string, string> = {
    pending: "slate",
    applied: "blue",
    reviewed: "violet",
    shortlisted: "indigo",
    interview_scheduled: "amber",
    interviewed: "amber",
    offer: "emerald",
    hired: "emerald",
    rejected: "red",
    withdrawn: "rose",
  };

  const funnelMax = data?.hiring_funnel?.[0]?.count ?? 1;

  return (
    <RoleGuard allowedRoles={["candidate", "recruiter", "hr_manager", "hiring_manager", "admin"]}>
      <div className="min-h-screen bg-slate-50/60 font-sans">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">

          {/* Header */}
          <div data-tour="analytics-view" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Analytics</h1>
              <p className="text-sm text-slate-500 font-medium mt-1">
                Real-time platform metrics from your MySQL database
                {!loading && data && (
                  <span className="ml-2 text-slate-400">
                    · Updated {lastRefresh.toLocaleTimeString()}
                  </span>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => handleExport("pdf")}
                disabled={exporting !== null}
                className="flex items-center gap-2 px-4 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {exporting === "pdf" ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
                Export PDF
              </button>
              <button
                onClick={() => handleExport("excel")}
                disabled={exporting !== null}
                className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {exporting === "excel" ? <Loader2 size={14} className="animate-spin" /> : <BarChart2 size={14} />}
                Export Excel
              </button>
              <button
                onClick={fetchSummary}
                disabled={loading}
                className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-600 hover:bg-violet-50 hover:border-violet-200 hover:text-violet-700 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                Refresh
              </button>
            </div>
          </div>

          {/* Error state */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center gap-3">
              <AlertCircle size={18} className="text-red-500 shrink-0" />
              <div>
                <p className="text-sm font-bold text-red-700">Failed to load analytics</p>
                <p className="text-xs text-red-500 mt-0.5">{error}</p>
              </div>
              <button onClick={fetchSummary} className="ml-auto text-xs font-bold text-red-600 hover:underline cursor-pointer">
                Retry
              </button>
            </div>
          )}

          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              title="Total Candidates"
              value={loading ? "—" : fmt(data?.total_candidates ?? 0)}
              subtitle={loading ? undefined : `${data?.available_candidates ?? 0} actively available`}
              icon={Users}
              color="violet"
              loading={loading}
            />
            <KpiCard
              title="Active Jobs"
              value={loading ? "—" : fmt(data?.active_jobs ?? 0)}
              subtitle={loading ? undefined : `${data?.total_jobs ?? 0} total posted`}
              icon={Briefcase}
              color="blue"
              loading={loading}
            />
            <KpiCard
              title="Total Applications"
              value={loading ? "—" : fmt(data?.total_applications ?? 0)}
              subtitle={loading ? undefined : `${data?.hired_count ?? 0} hired to date`}
              icon={FileText}
              color="emerald"
              loading={loading}
            />
            <KpiCard
              title="Offer Rate"
              value={loading ? "—" : `${data?.offer_rate ?? 0}%`}
              subtitle={loading ? undefined : "Applications receiving offers"}
              icon={TrendingUp}
              color="amber"
              loading={loading}
            />
            <KpiCard
              title="Recruiters"
              value={loading ? "—" : fmt(data?.total_recruiters ?? 0)}
              subtitle="Registered on platform"
              icon={Award}
              color="indigo"
              loading={loading}
            />
            <KpiCard
              title="Open to Offers"
              value={loading ? "—" : fmt(data?.open_to_offers ?? 0)}
              subtitle="Candidates open to opportunities"
              icon={Target}
              color="rose"
              loading={loading}
            />
            <KpiCard
              title="Hired"
              value={loading ? "—" : fmt(data?.hired_count ?? 0)}
              subtitle={loading ? undefined : data && data.total_applications > 0
                ? `${pct(data.hired_count, data.total_applications)}% conversion`
                : "No applications yet"}
              icon={Users}
              color="emerald"
              loading={loading}
            />
            <KpiCard
              title="Shortlisted"
              value={loading ? "—" : fmt(
                (data?.applications_by_status?.shortlisted ?? 0) +
                (data?.applications_by_status?.reviewed ?? 0)
              )}
              subtitle="Under active review"
              icon={BarChart2}
              color="violet"
              loading={loading}
            />
          </div>

          {/* Bottom Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Applications by Status */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="p-2 bg-violet-50 rounded-xl">
                  <PieChart size={15} className="text-violet-600" />
                </div>
                <h2 className="text-sm font-bold text-slate-800">Applications by Status</h2>
              </div>
              {loading ? (
                <div className="space-y-4">
                  {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-8 w-full" />)}
                </div>
              ) : !data || data.total_applications === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                  <FileText size={32} className="mb-3 text-slate-200" />
                  <p className="text-sm font-semibold">No applications yet</p>
                  <p className="text-xs mt-1">Data will appear as candidates apply</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {Object.entries(data.applications_by_status)
                    .sort((a, b) => b[1] - a[1])
                    .map(([status, count]) => (
                      <StatusBar
                        key={status}
                        label={status.replace(/_/g, " ")}
                        count={count}
                        total={data.total_applications}
                        color={statusColors[status] ?? "violet"}
                      />
                    ))}
                </div>
              )}
            </div>

            {/* Hiring Funnel */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="p-2 bg-indigo-50 rounded-xl">
                  <BarChart2 size={15} className="text-indigo-600" />
                </div>
                <h2 className="text-sm font-bold text-slate-800">Hiring Funnel</h2>
              </div>
              {loading ? (
                <div className="space-y-4">
                  {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-8 w-full" />)}
                </div>
              ) : !data || data.total_applications === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                  <BarChart2 size={32} className="mb-3 text-slate-200" />
                  <p className="text-sm font-semibold">No funnel data yet</p>
                  <p className="text-xs mt-1">Funnel builds as applications progress</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.hiring_funnel.map((item) => (
                    <FunnelBar
                      key={item.stage}
                      stage={item.stage}
                      count={item.count}
                      maxCount={funnelMax}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Candidate Availability breakdown */}
          {!loading && data && (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="p-2 bg-emerald-50 rounded-xl">
                  <Users size={15} className="text-emerald-600" />
                </div>
                <h2 className="text-sm font-bold text-slate-800">Candidate Availability</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { label: "Open to Work", count: data.available_candidates, color: "emerald" },
                  { label: "Open to Offers", count: data.open_to_offers, color: "blue" },
                  {
                    label: "Not Looking",
                    count: data.total_candidates - data.available_candidates - data.open_to_offers,
                    color: "slate"
                  },
                ].map((item) => (
                  <div key={item.label} className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">{item.label}</p>
                    <p className="text-2xl font-black text-slate-900">{fmt(item.count)}</p>
                    <p className="text-xs text-slate-400 font-semibold mt-1">
                      {pct(item.count, data.total_candidates)}% of all candidates
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Empty state when no data at all */}
          {!loading && !error && data && data.total_candidates === 0 && data.total_applications === 0 && (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-12 text-center">
              <div className="w-16 h-16 bg-violet-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <BarChart2 size={28} className="text-violet-400" />
              </div>
              <h3 className="text-base font-bold text-slate-700 mb-2">No Data Yet</h3>
              <p className="text-sm text-slate-400 font-medium max-w-sm mx-auto">
                Analytics will populate as candidates register, jobs are posted, and applications are submitted.
              </p>
            </div>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}
