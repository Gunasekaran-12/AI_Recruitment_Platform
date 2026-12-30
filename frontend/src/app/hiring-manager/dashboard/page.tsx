"use client";

import { RoleGuard } from "@/components/auth/RoleGuard";
import HiringManagerDashboard from "@/components/dashboards/HiringManagerDashboard";

export default function HiringManagerDashboardPage() {
  return (
    <RoleGuard allowedRoles={["hiring_manager", "hr_manager", "admin"]}>
      <HiringManagerDashboard />
    </RoleGuard>
  );
}
