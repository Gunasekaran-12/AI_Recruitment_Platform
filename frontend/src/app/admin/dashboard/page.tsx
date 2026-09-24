"use client";

import React from "react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import AdminDashboard from "@/components/dashboards/AdminDashboard";

export default function AdminDashboardPage() {
  return (
    <RoleGuard allowedRoles={["admin"]}>
      <AdminDashboard />
    </RoleGuard>
  );
}
