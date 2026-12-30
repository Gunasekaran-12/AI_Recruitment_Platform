"use client";

import { RoleGuard } from "@/components/auth/RoleGuard";
import HRManagerDashboard from "@/components/dashboards/HRManagerDashboard";

export default function HRDashboardPage() {
  return (
    <RoleGuard allowedRoles={["hr_manager", "admin"]}>
      <HRManagerDashboard />
    </RoleGuard>
  );
}
