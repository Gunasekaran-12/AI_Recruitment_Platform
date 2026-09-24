"use client";

import React from "react";
import { Bell, CheckCircle2 } from "lucide-react";
import { RoleGuard } from "@/components/auth/RoleGuard";

export default function CandidateNotificationsPage() {
  return (
    <RoleGuard allowedRoles={["candidate"]}>
      <div className="min-h-screen bg-slate-50 py-8 px-6">
        <div className="max-w-4xl mx-auto space-y-6">
          <div>
            <h1 className="text-3xl font-black text-slate-900">Notifications</h1>
            <p className="text-sm text-slate-500 mt-1">Stay updated on your application status changes and interview invites.</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center flex flex-col items-center justify-center shadow-sm">
            <Bell size={48} className="text-slate-300 mb-3" />
            <h3 className="text-lg font-bold text-slate-700">All caught up!</h3>
            <p className="text-sm text-slate-500 max-w-sm mt-1">
              You have no unread notifications right now. Important alerts will appear here.
            </p>
          </div>
        </div>
      </div>
    </RoleGuard>
  );
}
