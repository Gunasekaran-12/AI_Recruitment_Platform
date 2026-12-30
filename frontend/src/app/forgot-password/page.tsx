"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mail, Lock, KeyRound, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/Card/Card";
import { api } from "@/services/api";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res: any = await api.post("/auth/forgot-password", { email });
      setSuccessMsg(res?.message || "If an active account exists for that email, reset instructions have been processed.");
      setStep("reset");
    } catch (err: any) {
      setError(err?.message || "Unable to process password reset request.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res: any = await api.post("/auth/reset-password", {
        email,
        reset_token: resetToken.trim(),
        new_password: newPassword,
      });
      setSuccessMsg(res?.message || "Password reset successfully. You can now sign in.");
    } catch (err: any) {
      setError(err?.message || "Invalid or expired reset token.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center bg-slate-50 px-4 py-12 font-sans">
      <div className="w-full max-w-md">
        <Card className="border border-slate-100 shadow-premium-lg p-2">
          <CardHeader className="space-y-1.5 text-center">
            <CardTitle className="text-2xl font-bold text-slate-900">
              {step === "request" ? "Reset Password" : "Enter Reset Token"}
            </CardTitle>
            <CardDescription className="text-slate-500">
              {step === "request"
                ? "Enter your registered email address to request a password reset."
                : "Enter the short-lived reset token and choose a new password."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && (
              <div className="p-3 bg-red-50 text-red-700 rounded-xl text-sm border border-red-100 font-semibold">
                {error}
              </div>
            )}
            {successMsg && (
              <div className="p-3 bg-emerald-50 text-emerald-700 rounded-xl text-sm border border-emerald-100 font-semibold flex items-start gap-2">
                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {step === "request" ? (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <Input
                  label="Email Address"
                  type="email"
                  placeholder="you@company.com"
                  icon={<Mail />}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <Button type="submit" fullWidth isLoading={loading} size="lg">
                  Send Reset Request
                </Button>
                <button
                  type="button"
                  onClick={() => setStep("reset")}
                  className="w-full text-xs font-semibold text-violet-600 hover:text-violet-700 cursor-pointer pt-1"
                >
                  Already have a reset token? Enter it here
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-4">
                <Input
                  label="Email Address"
                  type="email"
                  placeholder="you@company.com"
                  icon={<Mail />}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <Input
                  label="Reset Token"
                  type="text"
                  placeholder="Paste reset token"
                  icon={<KeyRound />}
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  required
                />
                <Input
                  label="New Password"
                  type="password"
                  placeholder="Minimum 8 characters"
                  icon={<Lock />}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <Input
                  label="Confirm Password"
                  type="password"
                  placeholder="Re-enter new password"
                  icon={<Lock />}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                <Button type="submit" fullWidth isLoading={loading} size="lg">
                  Reset Password
                </Button>
              </form>
            )}
          </CardContent>
          <CardFooter className="flex justify-center border-t border-slate-100 pt-4">
            <Link href="/login" className="inline-flex items-center gap-1.5 text-sm font-bold text-primary-600 hover:text-primary-700">
              <ArrowLeft size={14} /> Back to Sign In
            </Link>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
