"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { Loader2 } from "lucide-react";
import dynamic from "next/dynamic";

const CandidateDashboard = dynamic(() => import("@/components/dashboards/CandidateDashboard"), {
  loading: () => <DashboardSkeleton />,
});
const RecruiterDashboard = dynamic(() => import("@/components/dashboards/RecruiterDashboard"), {
  loading: () => <DashboardSkeleton />,
});
const AdminDashboard = dynamic(() => import("@/components/dashboards/AdminDashboard"), {
  loading: () => <DashboardSkeleton />,
});
const HRManagerDashboard = dynamic(() => import("@/components/dashboards/HRManagerDashboard"), {
  loading: () => <DashboardSkeleton />,
});
const HiringManagerDashboard = dynamic(() => import("@/components/dashboards/HiringManagerDashboard"), {
  loading: () => <DashboardSkeleton />,
});

function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-slate-500">
        <Loader2 size={36} className="animate-spin text-violet-600" />
        <p className="text-sm font-medium">Loading dashboard...</p>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user, isAuthenticated } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isAuthenticated) {
      router.push("/login");
    }
  }, [isAuthenticated, router]);

  if (!user) return <DashboardSkeleton />;

  const role = user.role?.toLowerCase() || "candidate";

  if (role === "admin") return <AdminDashboard />;
  if (role === "hr_manager") return <HRManagerDashboard />;
  if (role === "hiring_manager") return <HiringManagerDashboard />;
  if (role === "recruiter") return <RecruiterDashboard />;
  return <CandidateDashboard />;
}