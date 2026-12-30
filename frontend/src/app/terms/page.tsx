import React from "react";
import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-slate-50 py-12 px-6">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 sm:p-10 shadow-sm space-y-6">
        <Link href="/register" className="inline-flex items-center gap-2 text-xs font-bold text-violet-600 hover:text-violet-700">
          <ArrowLeft size={14} /> Back to Registration
        </Link>
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-violet-50 text-violet-600 rounded-xl"><Shield size={20} /></div>
          <div>
            <h1 className="text-2xl font-black text-slate-900">Terms of Service</h1>
            <p className="text-xs text-slate-500">AI Recruitment Platform Enterprise Terms</p>
          </div>
        </div>
        <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
          <p><strong>1. Platform Purpose:</strong> AI Recruitment Platform provides applicant tracking, resume analysis, scheduling, and AI-assisted structured interviews for authorized candidates and hiring organizations.</p>
          <p><strong>2. Fair Hiring & AI Advisory Role:</strong> AI interview scores and proctoring signals serve solely as advisory decision-support for authorized human reviewers. Automated rejections are not executed solely on unverified AI signals.</p>
          <p><strong>3. Account Integrity:</strong> Users agree to provide accurate registration and resume information and to respect authorized role boundaries.</p>
        </div>
      </div>
    </div>
  );
}
