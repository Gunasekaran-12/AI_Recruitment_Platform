"use client";

import React from "react";

interface EmptyStateProps {
  title: string;
  desc: string;
  icon?: React.ReactNode;
}

export default function EmptyState({ title, desc, icon }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center p-8 border border-dashed border-slate-200 rounded-2xl bg-white max-w-md mx-auto my-6">
      {icon && <div className="p-4 bg-slate-50 rounded-2xl text-slate-400 mb-4">{icon}</div>}
      <h3 className="text-base font-bold text-slate-800 mb-1">{title}</h3>
      <p className="text-sm text-slate-500">{desc}</p>
    </div>
  );
}
