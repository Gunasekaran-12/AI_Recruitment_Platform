"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Lock, User as UserIcon, Building2, Briefcase, Sparkles, CheckCircle2, Shield, Compass } from 'lucide-react';
import { Button } from '@/components/Button/Button';
import { Input } from '@/components/Input/Input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/Card/Card';
import { useAuth } from '@/hooks/useAuth';
import { AuthService } from '@/services';

export default function RegisterPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [role, setRole] = useState<'candidate' | 'recruiter'>('candidate');
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    company: '',
  });
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (formData.password.length < 8) {
      setError("Password must be at least 8 characters long");
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const response = await AuthService.register({
        email: formData.email,
        password: formData.password,
        first_name: formData.firstName.trim() || formData.firstName,
        last_name: formData.lastName.trim() || formData.lastName,
        role: role,
        company_name: role === 'recruiter' ? formData.company.trim() : undefined,
      });
      if (response.success && response.data) {
        login(response.data.token, response.data.user);
      } else {
        setError(response.error as any || 'Registration failed');
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred during registration');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col md:flex-row items-stretch bg-slate-50 font-sans">
      {/* Left Column: Visual Panel */}
      <div className="hidden lg:flex w-1/2 bg-gradient-to-br from-primary-950 via-primary-900 to-indigo-950 p-12 text-white flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute -top-40 -right-40 w-96 h-96 bg-purple-500 rounded-full blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-indigo-500 rounded-full blur-3xl" />
        </div>

        <div className="flex items-center gap-3 relative z-10">
          <div className="h-10 w-10 bg-white/10 rounded-xl flex items-center justify-center backdrop-blur-md border border-white/20">
            <Sparkles className="text-white" size={20} />
          </div>
          <span className="text-2xl font-black tracking-tight">AI Recruit</span>
        </div>

        <div className="my-auto space-y-8 relative z-10 max-w-lg">
          <h2 className="text-4xl font-extrabold leading-tight text-white">
            Access global developer pipelines powered by artificial intelligence.
          </h2>
          <p className="text-slate-300 text-lg leading-relaxed font-medium">
            Join thousands of founders, hiring leads, and candidates using smart resume indexing to find their optimal job matches.
          </p>

          <div className="space-y-4 pt-4">
            {[
              { title: "Dynamic Talent Matching", desc: "Our AI model matches candidate experience matrices to job parameters in real-time.", icon: Compass },
              { title: "Smart Profile Synthesis", desc: "No more parsing PDFs manually. We translate documents to structured, searchable developer data.", icon: CheckCircle2 },
              { title: "Verify with Confidence", desc: "Security and candidate information privacy are fully encrypted and GDPR compliant.", icon: Shield }
            ].map((feature, idx) => (
              <div key={idx} className="flex gap-4 items-start">
                <div className="p-2 bg-white/10 rounded-lg backdrop-blur-md border border-white/10 mt-1">
                  <feature.icon className="text-primary-300" size={18} />
                </div>
                <div>
                  <h4 className="font-semibold text-white">{feature.title}</h4>
                  <p className="text-sm text-slate-300 mt-0.5">{feature.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-400 relative z-10">
          © 2026 AI Recruitment Platform. All rights reserved.
        </p>
      </div>

      {/* Right Column: Portal Register Card */}
      <div className="flex-1 flex flex-col justify-center items-center px-6 py-12 md:px-12 bg-white">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center lg:hidden">
            <div className="flex justify-center mb-6">
              <div className="h-11 w-11 bg-primary-600 rounded-xl flex items-center justify-center shadow-lg shadow-primary-500/10">
                <Sparkles className="text-white" size={22} />
              </div>
            </div>
            <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">AI Recruit</h1>
            <p className="text-slate-500 mt-2">Enterprise Talent Portal</p>
          </div>

          <Card className="border border-slate-100 shadow-premium-lg md:p-4">
            <CardHeader className="space-y-1.5 pb-4">
              <CardTitle className="text-2xl text-slate-800 text-center font-bold">Create Account</CardTitle>
              <CardDescription className="text-center text-slate-500 font-medium">
                Choose your enterprise portal role below
              </CardDescription>
            </CardHeader>
            <CardContent>
              {error && (
                <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-xl text-sm border border-red-100 font-semibold flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-600 shrink-0"></span>
                  {error}
                </div>
              )}

              {/* Role Selector Tabs */}
              <div className="grid grid-cols-2 gap-3 mb-6 bg-slate-50 p-1 rounded-xl border border-slate-100">
                <button
                  type="button"
                  onClick={() => setRole('candidate')}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                    role === 'candidate' 
                      ? 'bg-white text-primary-700 shadow-premium-sm border border-slate-100' 
                      : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/50'
                  }`}
                >
                  <UserIcon size={16} />
                  <span>Candidate</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRole('recruiter')}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                    role === 'recruiter' 
                      ? 'bg-white text-primary-700 shadow-premium-sm border border-slate-100' 
                      : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/50'
                  }`}
                >
                  <Briefcase size={16} />
                  <span>Recruiter</span>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="First Name"
                    type="text"
                    placeholder="John"
                    icon={<UserIcon />}
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    required
                  />
                  <Input
                    label="Last Name"
                    type="text"
                    placeholder="Doe"
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    required
                  />
                </div>
                
                <Input
                  label="Work Email"
                  type="email"
                  placeholder="you@company.com"
                  icon={<Mail />}
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                />

                {role === 'recruiter' && (
                  <Input
                    label="Company Name"
                    type="text"
                    placeholder="TechNova Inc."
                    icon={<Building2 />}
                    value={formData.company}
                    onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                    required
                  />
                )}
                
                <Input
                  label="Password"
                  type="password"
                  placeholder="••••••••"
                  icon={<Lock />}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required
                />

                <Input
                  label="Confirm Password"
                  type="password"
                  placeholder="••••••••"
                  icon={<Lock />}
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                  required
                />

                <div className="flex items-start space-x-2.5 mt-2.5 select-none">
                  <input 
                    type="checkbox" 
                    id="terms" 
                    required
                    className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 h-4 w-4 mt-0.5 cursor-pointer" 
                  />
                  <label htmlFor="terms" className="text-xs text-slate-500 font-medium leading-relaxed">
                    I agree to the <Link href="/terms" className="text-primary-600 hover:underline font-semibold">Terms of Service</Link> and <Link href="/privacy" className="text-primary-600 hover:underline font-semibold">Privacy Policy</Link>
                  </label>
                </div>

                <Button type="submit" fullWidth isLoading={isLoading} className="mt-5" size="lg">
                  Create Account
                </Button>
              </form>
            </CardContent>
            <CardFooter className="flex justify-center border-t border-slate-50 pt-5">
              <p className="text-sm text-slate-600 font-medium">
                Already have an account?{' '}
                <Link href="/login" className="font-bold text-primary-600 hover:text-primary-700 transition-colors">
                  Sign in
                </Link>
              </p>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}
