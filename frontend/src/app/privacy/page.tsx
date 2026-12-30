import React from "react";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-slate-50 py-12 px-6">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 sm:p-10 shadow-sm space-y-6">
        <Link href="/register" className="inline-flex items-center gap-2 text-xs font-bold text-violet-600 hover:text-violet-700">
          <ArrowLeft size={14} /> Back to Registration
        </Link>
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-violet-50 text-violet-600 rounded-xl"><Lock size={20} /></div>
          <div>
            <h1 className="text-2xl font-black text-slate-900">Privacy & Proctoring Policy</h1>
            <p className="text-xs text-slate-500">Transparent Data Handling & Candidate Consent</p>
          </div>
        </div>
        <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
          <p><strong>1. Explicit Proctoring Consent:</strong> Camera, microphone, screen-sharing, and window-focus monitoring only activate after you review the notice and give explicit consent.</p>
          <p><strong>2. No Spyware or Background Inspection:</strong> All browser monitoring uses standard Web APIs (MediaDevices, Page Visibility, Fullscreen). The platform does not inspect unrelated applications, OS files, or other browser tabs.</p>
          <p><strong>3. Data Control:</strong> Candidates can review their submitted resumes, applications, and interview records, and exercise GDPR self-service deletion rights in Profile Settings.</p>
        </div>
      </div>
    </div>
  );
}
