"use client";

import React from "react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import CandidateDashboard from "@/components/dashboards/CandidateDashboard";

export default function CandidateDashboardPage() {
  return (
    <RoleGuard allowedRoles={["candidate"]}>
      <CandidateDashboard />
    </RoleGuard>
  );
}
