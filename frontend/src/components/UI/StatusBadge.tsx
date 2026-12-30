"use client";

import React from "react";

type BadgeVariant = "neutral" | "info" | "success" | "warning" | "danger" | "primary";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
  info: "bg-blue-50 text-blue-700 border-blue-200",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-red-50 text-red-700 border-red-200",
  primary: "bg-violet-50 text-violet-700 border-violet-200",
};

const STATUS_TO_VARIANT: Record<string, BadgeVariant> = {
  APPLIED: "info",
  PENDING: "neutral",
  UNDER_REVIEW: "primary",
  REVIEWED: "primary",
  SHORTLISTED: "primary",
  INTERVIEW_INVITED: "warning",
  INVITED: "warning",
  INTERVIEW_ACCEPTED: "info",
  ACCEPTED: "info",
  INTERVIEW_SCHEDULED: "info",
  SCHEDULED: "info",
  IN_PROGRESS: "primary",
  INTERVIEW_COMPLETED: "success",
  COMPLETED: "success",
  OFFER: "success",
  HIRED: "success",
  ACTIVE: "success",
  PUBLISHED: "success",
  REJECTED: "danger",
  DECLINED: "danger",
  CANCELLED: "danger",
  EXPIRED: "danger",
  SUSPENDED: "danger",
};

export interface StatusBadgeProps {
  status: string;
  label?: string;
  variant?: BadgeVariant;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  variant,
  className = "",
}) => {
  const key = (status || "").toUpperCase();
  const resolvedVariant = variant ?? STATUS_TO_VARIANT[key] ?? "neutral";
  const display = label ?? key.replaceAll("_", " ");

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${VARIANT_CLASSES[resolvedVariant]} ${className}`}
    >
      {display}
    </span>
  );
};

export default StatusBadge;
