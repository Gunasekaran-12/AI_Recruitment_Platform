"use client";

import React from "react";

interface SkeletonLoaderProps {
  className?: string;
  variant?: "card" | "line" | "circle";
}

export default function SkeletonLoader({ className = "", variant = "card" }: SkeletonLoaderProps) {
  if (variant === "circle") {
    return <div className={`bg-slate-100 rounded-full animate-pulse ${className}`} />;
  }
  if (variant === "line") {
    return <div className={`bg-slate-100 h-4 rounded-md animate-pulse ${className}`} />;
  }
  return (
    <div className={`bg-white border border-slate-100 rounded-2xl p-5 shadow-sm space-y-4 animate-pulse ${className}`}>
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-slate-100 rounded-lg shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-4 bg-slate-100 rounded-md w-1/3" />
          <div className="h-3 bg-slate-100 rounded-md w-1/2" />
        </div>
      </div>
      <div className="h-6 bg-slate-100 rounded-md w-full" />
      <div className="flex justify-between items-center pt-2">
        <div className="h-4 bg-slate-100 rounded-md w-1/4" />
        <div className="h-4 bg-slate-100 rounded-md w-1/4" />
      </div>
    </div>
  );
}
