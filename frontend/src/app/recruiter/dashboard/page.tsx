"use client";

import React from "react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import RecruiterDashboard from "@/components/dashboards/RecruiterDashboard";

export default function RecruiterDashboardPage() {
  return (
    <RoleGuard allowedRoles={["recruiter", "admin"]}>
      <RecruiterDashboard />
    </RoleGuard>
  );
}
