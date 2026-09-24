"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert, ArrowLeft, LayoutDashboard } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getRoleDashboardUrl } from "@/components/LayoutWrapper";

export default function UnauthorizedPage() {
  const { user } = useAuth();
  const dashboardUrl = getRoleDashboardUrl(user?.role);

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center p-6 bg-slate-50">
      <div className="max-w-md w-full text-center space-y-6 bg-white p-8 rounded-3xl shadow-xl border border-slate-100">
        <div className="mx-auto w-16 h-16 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center border border-red-100 shadow-sm">
          <ShieldAlert size={32} />
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">
            403 - Access Denied
          </h1>
          <p className="text-sm font-medium text-slate-500 leading-relaxed">
            You do not have permission to access this page. Your role{" "}
            <span className="font-bold text-slate-700 capitalize">
              ({user?.role || "guest"})
            </span>{" "}
            is not authorized for this resource.
          </p>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href={dashboardUrl}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-violet-600 text-white font-semibold hover:bg-violet-700 transition-all shadow-md shadow-violet-500/20"
          >
            <LayoutDashboard size={18} />
            Go to My Dashboard
          </Link>
          <Link
            href="/jobs"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-all"
          >
            <ArrowLeft size={18} />
            Browse Jobs
          </Link>
        </div>
      </div>
    </div>
  );
}
