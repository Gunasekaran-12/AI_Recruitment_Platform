"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Users,
  Briefcase,
  Calendar,
  TrendingUp,
  CheckCircle2,
  ChevronRight,
  Building,
  X,
  Plus,
  Download,
  BarChart2,
  UserCheck,
  Video,
  Phone,
  MapPin,
  Zap,
  Bell,
  Target,
  Star,
  FileText,
  RefreshCw,
  Eye,
} from "lucide-react";

import { Button } from "@/components/Button/Button";
import { DashboardService } from "@/services/dashboard.service";
import { JobService } from "@/services/job.service";
import { InterviewService } from "@/services/interview.service";
import { api } from "@/services/api";
import { useAuth } from "@/hooks/useAuth";

// ================= TYPES =================

interface Toast {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}


interface Job {
  id?: string;
  title: string;
  status: string;
  applicants: number;
  company: string;
  dept: string;
}


interface Interview {
  id: string;
  candidate: string;
  role: string;
  time: string;
  type: string;
  avatar?: string;
}


interface Activity {
  id: string;
  action: string;
  time: string;
  type: string;
}


interface DashboardStats {
  applications: number;
  activeJobs: number;
  totalJobs: number;
  totalCandidates: number;
  interviewsToday: number;
  averageHireDays: number;
}


// ================= TOAST =================

function ToastContainer({
  toasts,
  onRemove
}: {
  toasts: Toast[];
  onRemove: (id: number) => void
}) {

  return (

    <div className="fixed top-20 right-4 z-[100] space-y-2">

      {
        toasts.map(t => (

          <div
            key={t.id}
            className="
flex items-center gap-3 px-4 py-3
rounded-xl shadow-lg border
bg-white text-sm font-semibold
">

            <CheckCircle2 size={16} />

            <span>{t.message}</span>

            <button
              onClick={() => onRemove(t.id)}
            >
              <X size={14} />
            </button>

          </div>

        ))
      }

    </div>

  )

}



// ================= DASHBOARD =================

export default function RecruiterDashboard() {

  const { user } = useAuth();
  const router = useRouter();

  const [toasts, setToasts] = useState<Toast[]>([]);

  const [loading, setLoading] = useState(true);

  const [greeting, setGreeting] = useState("Good morning");


  const [jobs, setJobs] = useState<Job[]>([]);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [topCandidates, setTopCandidates] = useState<any[]>([]);
  const [pipeline, setPipeline] = useState<any[]>([]);


  const [stats, setStats] = useState<DashboardStats>({
    applications: 0,
    activeJobs: 0,
    totalJobs: 0,
    totalCandidates: 0,
    interviewsToday: 0,
    averageHireDays: 0
  });

  const [showPostJobModal, setShowPostJobModal] = useState(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [companies, setCompanies] = useState<any[]>([]);
  const [formValues, setFormValues] = useState({
    title: "",
    company_id: "",
    description: "",
    requirements: "",
    responsibilities: "",
    skills: "",
    employment_type: "full_time",
    experience_level: "mid",
    salary_min: "",
    salary_max: "",
    currency: "USD",
    location: "",
    work_mode: "on_site",
    openings: 1,
    application_deadline: "",
    is_featured: false,
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submittingJob, setSubmittingJob] = useState(false);

  // Application Actions & Scheduling States
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [selectedAppForSchedule, setSelectedAppForSchedule] = useState<any | null>(null);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("10:00");
  const [scheduleRound, setScheduleRound] = useState("TECHNICAL");
  const [submittingSchedule, setSubmittingSchedule] = useState(false);
  const [viewingCoverLetterApp, setViewingCoverLetterApp] = useState<any | null>(null);



  const addToast = useCallback(
    (message: string, type: Toast["type"] = "success") => {

      const id = Date.now();

      setToasts(t => [
        ...t,
        {
          id,
          message,
          type
        }
      ]);


      setTimeout(() => {

        setToasts(t => t.filter(x => x.id !== id));

      }, 3000);


    }, []);



  const removeToast = (id: number) => {

    setToasts(t => t.filter(x => x.id !== id));

  };


  const loadCompanies = async () => {
    try {
      const myCompany: any = await api.get("/companies/me").catch(() => null);
      if (myCompany && myCompany.id) {
        setCompanies([myCompany]);
        setFormValues(prev => ({ ...prev, company_id: myCompany.id }));
        return;
      }
      const response: any = await api.get("/companies?size=100");
      const data = response.data || response;
      const list = (data.items || []).filter((c: any) => !user?.id || c.created_by === user.id || user.role?.toLowerCase() === "admin");
      setCompanies(list);
      if (list.length > 0) {
        setFormValues(prev => ({ ...prev, company_id: list[0].id }));
      }
    } catch (error) {
      console.error("Failed loading companies", error);
    }
  };


  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!formValues.title.trim()) errors.title = "Job title is required";
    else if (formValues.title.length < 3) errors.title = "Job title must be at least 3 characters";

    if (!formValues.company_id) errors.company_id = "Company selection is required";

    if (!formValues.description.trim()) errors.description = "Job description is required";
    else if (formValues.description.length < 10) errors.description = "Job description must be at least 10 characters";

    if (!formValues.location.trim()) errors.location = "Location is required";
    else if (formValues.location.length < 2) errors.location = "Location must be at least 2 characters";

    if (formValues.salary_min !== "") {
      const sMin = Number(formValues.salary_min);
      if (isNaN(sMin) || sMin < 0) errors.salary_min = "Minimum salary must be a positive number";
    }

    if (formValues.salary_max !== "") {
      const sMax = Number(formValues.salary_max);
      if (isNaN(sMax) || sMax < 0) {
        errors.salary_max = "Maximum salary must be a positive number";
      } else if (formValues.salary_min !== "" && sMax < Number(formValues.salary_min)) {
        errors.salary_max = "Maximum salary must be greater than or equal to minimum salary";
      }
    }

    if (Number(formValues.openings) < 1) {
      errors.openings = "Openings must be at least 1";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };


  const handleSubmitJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmittingJob(true);
    try {
      const payload: any = {
        title: formValues.title,
        company_id: formValues.company_id,
        description: formValues.description,
        employment_type: formValues.employment_type,
        experience_level: formValues.experience_level,
        currency: formValues.currency,
        location: formValues.location,
        work_mode: formValues.work_mode,
        openings: Number(formValues.openings),
        is_featured: formValues.is_featured,
      };

      if (formValues.requirements.trim()) {
        payload.requirements = formValues.requirements;
      }
      if (formValues.responsibilities.trim()) {
        payload.responsibilities = formValues.responsibilities;
      }
      if (formValues.skills.trim()) {
        payload.skills = formValues.skills.split(",").map(s => s.trim()).filter(Boolean);
      }
      if (formValues.salary_min !== "") {
        payload.salary_min = Number(formValues.salary_min);
      }
      if (formValues.salary_max !== "") {
        payload.salary_max = Number(formValues.salary_max);
      }
      if (formValues.application_deadline) {
        payload.application_deadline = new Date(formValues.application_deadline).toISOString();
      }

      await JobService.createJob(payload);
      addToast("Job posted successfully!");
      setShowPostJobModal(false);

      setFormValues({
        title: "",
        company_id: companies[0]?.id || "",
        description: "",
        requirements: "",
        responsibilities: "",
        skills: "",
        employment_type: "full_time",
        experience_level: "mid",
        salary_min: "",
        salary_max: "",
        currency: "USD",
        location: "",
        work_mode: "on_site",
        openings: 1,
        application_deadline: "",
        is_featured: false,
      });
      setFormErrors({});

      await loadDashboard();
    } catch (error: any) {
      console.error("Failed to post job", error);
      const detail = error.message || "Failed to post job";
      addToast(detail, "error");
    } finally {
      setSubmittingJob(false);
    }
  };


  const handleDownloadReport = async (format: "pdf" | "excel") => {
    try {
      addToast(`Generating and downloading ${format.toUpperCase()} report...`, "info");

      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api/v1";
      const token = localStorage.getItem("token");

      const response = await fetch(`${API_URL}/analytics/recruiter/export?format=${format}`, {
        method: "GET",
        headers: {
          ...(token && { Authorization: `Bearer ${token}` }),
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to export report: ${response.statusText}`);
      }

      const blob = await response.blob();
      const contentDisposition = response.headers.get("Content-Disposition");
      let filename = `Recruiter_Report_${new Date().toISOString().split("T")[0]}.${format === "excel" ? "xlsx" : "pdf"}`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^";]+)"?/);
        if (match && match[1]) {
          filename = match[1];
        }
      }

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      addToast("Report downloaded successfully!");
    } catch (error: any) {
      console.error("Report download failed", error);
      addToast(error.message || "Failed to download report", "error");
    }
  };


  const [recentApps, setRecentApps] = useState<any[]>([]);

  const loadDashboard = async () => {
    if (!user?.id) return;
    try {
      setLoading(true);
      const [data, interviewsRes, appsRes]: [any, any, any] = await Promise.all([
        DashboardService.getRecruiterDashboard(user.id),
        InterviewService.getRecruiterInterviews(user.id).catch(() => ({ items: [] })),
        api.get("/job-applications?size=20").catch(() => ({ items: [] }))
      ]);

      const dashboardData = data || {};
      setJobs(dashboardData.jobs || []);
      const appItems = appsRes?.items || appsRes?.data?.items || dashboardData.recentApplications || [];
      setRecentApps(appItems);

      const rawInterviews = interviewsRes?.items || interviewsRes || [];
      const formattedInterviews = Array.isArray(rawInterviews) ? rawInterviews.map((inv: any) => ({
        id: inv.id,
        candidate: inv.candidate ? `${inv.candidate.first_name} ${inv.candidate.last_name}` : "Candidate",
        role: inv.job?.title || "Role",
        time: inv.scheduled_date ? new Date(inv.scheduled_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Scheduled",
        type: inv.interview_type || "VIDEO",
        status: inv.interview_status || "SCHEDULED",
        score: inv.overall_score || 0
      })) : [];

      setInterviews(formattedInterviews);
      setTopCandidates(dashboardData.recentCandidates || []);
      setPipeline(dashboardData.pipeline || []);
      setActivities(dashboardData.activities || []);

      setStats(
        dashboardData.stats || {
          applications: appItems.length || dashboardData.stats?.applications || 0,
          activeJobs: 0,
          totalJobs: 0,
          totalCandidates: 0,
          interviewsToday: 0,
          averageHireDays: 0,
        }
      );
    } catch (error) {
      console.error("Dashboard API Error", error);
      if (user?.id) {
        addToast("Failed loading recruiter dashboard data", "error");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOpenScheduleModal = (appItem: any) => {
    setSelectedAppForSchedule(appItem);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setScheduleDate(tomorrow.toISOString().split("T")[0]);
    setShowScheduleModal(true);
  };

  const handleConfirmSchedule = async () => {
    if (!selectedAppForSchedule || !scheduleDate) {
      addToast("Please select interview date", "error");
      return;
    }
    try {
      setSubmittingSchedule(true);
      const datetimeStr = `${scheduleDate}T${scheduleTime}:00Z`;
      const createdInv: any = await InterviewService.scheduleInterview({
        application_id: selectedAppForSchedule.id,
        candidate_id: selectedAppForSchedule.candidate_id || selectedAppForSchedule.candidate?.id,
        job_id: selectedAppForSchedule.job_id || selectedAppForSchedule.job?.id,
        scheduled_date: datetimeStr,
        interview_round: scheduleRound,
        interview_type: "VIDEO",
      });
      addToast("AI Voice Interview scheduled successfully!", "success");
      setShowScheduleModal(false);
      loadDashboard();
      if (createdInv?.id) {
        router.push(`/recruiter/interviews/${createdInv.id}`);
      }
    } catch (e: any) {
      console.error("Failed scheduling interview", e);
      addToast(e?.message || "Failed to schedule interview", "error");
    } finally {
      setSubmittingSchedule(false);
    }
  };

  useEffect(() => {
    if (user?.id) {
      loadDashboard();
      loadCompanies();
    }

    const hour = new Date().getHours();
    if (hour >= 12 && hour < 17) setGreeting("Good afternoon");
    else if (hour >= 17) setGreeting("Good evening");
    else setGreeting("Good morning");
  }, [user?.id]);



  const statsCards = [
    {
      title: "Active Jobs",
      value: stats.activeJobs,
      subtitle: `${stats.totalJobs} total jobs`,
      icon: Briefcase
    },
    {
      title: "Total Applications",
      value: stats.applications,
      subtitle: "Across all postings",
      icon: Users
    },
    {
      title: "Total Candidates",
      value: stats.totalCandidates,
      subtitle: "Unique applicants",
      icon: UserCheck
    },
    {
      title: "Interviews Today",
      value: stats.interviewsToday,
      subtitle: "Scheduled for today",
      icon: Calendar
    },
    {
      title: "Avg. Time to Hire",
      value: `${stats.averageHireDays} Days`,
      subtitle: "Based on hired candidates",
      icon: TrendingUp
    }
  ];



  const activityColors: any = {

    application: "bg-violet-100 text-violet-600",
    interview: "bg-blue-100 text-blue-600",
    score: "bg-amber-100 text-amber-600",
    job: "bg-cyan-100 text-cyan-600",
    hire: "bg-emerald-100 text-emerald-600"

  };



  const filteredJobs = jobs;



  return (

    <>
      <ToastContainer
        toasts={toasts}
        onRemove={removeToast}
      />


      <div className="
min-h-screen
bg-slate-50
">


        <div className="
max-w-[1440px]
mx-auto
px-6
py-8
space-y-8
">


          {/* HEADER */}

          <div className="
flex justify-between items-center
">


            <div>

              <p className="
text-sm
font-semibold
text-slate-500
">

                {greeting},

                <span className="text-violet-700 font-bold ml-1">

                  {user?.first_name || "User"}

                </span>👋

              </p>


              <h1 className="
text-3xl
font-black
text-slate-900
">

                Recruitment Dashboard

              </h1>


              <p className="
text-sm
text-slate-500
mt-1
">

                Here&apos;s your pipeline overview.

              </p>


            </div>



            <div className="flex gap-3">


              <Button
                variant="outline"
                leftIcon={<Download size={15} />}
                onClick={() => setShowDownloadMenu(true)}
              >

                Download Report

              </Button>


              <Button
                data-tour="recruiter-jobs"
                leftIcon={<Plus size={15} />}
                onClick={() => setShowPostJobModal(true)}
              >

                Post New Job

              </Button>


            </div>


          </div>
          {/* KPI CARDS */}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">

            {
              statsCards.map((stat, index) => {

                const Icon = stat.icon;

                return (

                  <div
                    key={index}
                    className="
bg-white
rounded-2xl
border
border-slate-100
shadow-sm
p-6
hover:shadow-lg
transition
">

                    <div className="
flex
justify-between
items-center
mb-4
">

                      <p className="
text-xs
font-bold
uppercase
tracking-widest
text-slate-500
">

                        {stat.title}

                      </p>


                      <div className="
p-3
rounded-xl
bg-violet-50
text-violet-600
">

                        <Icon size={18} />

                      </div>


                    </div>



                    <p className="
text-3xl
font-black
text-slate-900
">

                      {stat.value}

                    </p>



                    <div className="mt-3 flex items-center gap-2">
                      <span className="text-xs text-slate-500 font-medium">
                        {stat.subtitle}
                      </span>
                    </div>
                  </div>


                )


              })

            }

          </div>




          {/* QUICK ACTIONS */}

          <div className="
grid
grid-cols-2
sm:grid-cols-3
lg:grid-cols-6
gap-4
">


            {
              [
                {
                  name: "View Analytics",
                  icon: BarChart2,
                  path: "/analytics"
                },
                {
                  name: "View Candidates",
                  icon: Users,
                  path: "/candidates"
                },
                {
                  name: "Browse Jobs",
                  icon: Briefcase,
                  path: "/jobs"
                },
                {
                  name: "Upload Resume",
                  icon: FileText,
                  path: "/upload"
                },
                {
                  name: "Notifications",
                  icon: Bell
                },
                {
                  name: "Refresh Data",
                  icon: RefreshCw
                }

              ].map((item, index) => {


                const Icon = item.icon;


                return (

                  <button
                    key={index}
                    onClick={() => {

                      if (item.path)
                        router.push(item.path);

                      else
                        loadDashboard();

                    }}

                    className="
bg-white
border
border-slate-100
rounded-2xl
p-4
flex
flex-col
items-center
gap-3
hover:shadow-md
transition
"
                  >


                    <div className="
p-3
rounded-xl
bg-violet-50
text-violet-600
">

                      <Icon size={20} />

                    </div>


                    <span className="
text-xs
font-bold
text-slate-600
">

                      {item.name}

                    </span>


                  </button>

                )


              })

            }


          </div>






          {/* MAIN CONTENT */}


          <div className="
grid
grid-cols-1
xl:grid-cols-3
gap-6
">



            {/* LEFT: JOB TABLE + CANDIDATE APPLICATIONS TABLE (stacked, spans 2 columns) */}

            <div className="xl:col-span-2 space-y-6">

              <div className="
bg-white
rounded-2xl
border
border-slate-100
shadow-sm
overflow-hidden
">


                <div className="
flex
justify-between
items-center
p-5
border-b
">

                  <div>

                    <h3 className="
font-bold
text-slate-800
">

                      Active Job Postings

                    </h3>


                    <p className="
text-xs
text-slate-400
">

                      Manage and track open roles

                    </p>


                  </div>



                  <button
                    onClick={() => router.push("/jobs")}
                    className="
text-xs
font-bold
text-violet-600
flex
items-center
gap-1
">

                    View All

                    <ChevronRight size={14} />

                  </button>



                </div>





                <div className="
overflow-x-auto
">


                  <table className="
w-full
text-sm
">


                    <thead
                      className="
bg-slate-50
"
                    >

                      <tr>


                        {
                          [
                            "Job Title",
                            "Status",
                            "Applicants",
                            "Department",
                            "Actions"

                          ].map(head => (

                            <th
                              key={head}
                              className="
px-5
py-3
text-left
text-xs
font-bold
text-slate-400
uppercase
"
                            >

                              {head}

                            </th>


                          ))

                        }


                      </tr>


                    </thead>



                    <tbody
                      className="
divide-y
"
                    >


                      {
                        loading ? (

                          <tr>

                            <td
                              colSpan={5}
                              className="
text-center
py-10
text-slate-400
">

                              Loading jobs...

                            </td>

                          </tr>


                        )

                          :

                          filteredJobs.length === 0 ?

                            (

                              <tr>

                                <td
                                  colSpan={5}
                                  className="
text-center
py-10
text-slate-400
">

                                  No jobs found

                                </td>

                              </tr>

                            )


                            :

                            filteredJobs.map((job, index) => (


                              <tr
                                key={job.id || index}
                                className="
hover:bg-slate-50
"
                              >


                                <td className="
px-5
py-4
">

                                  <div className="
flex
items-center
gap-3
">


                                    <div className="
w-8
h-8
rounded-lg
bg-violet-50
text-violet-600
flex
items-center
justify-center
">

                                      <Building size={14} />

                                    </div>


                                    <div>

                                      <p className="
font-bold
text-slate-800
">

                                        {job.title}

                                      </p>


                                      <p className="
text-xs
text-slate-400
">

                                        {job.company}

                                      </p>


                                    </div>


                                  </div>


                                </td>



                                <td className="
px-5
py-4
">


                                  <span className="
px-3
py-1
rounded-full
text-xs
font-bold
bg-emerald-50
text-emerald-700
">

                                    {job.status}

                                  </span>


                                </td>



                                <td className="
px-5
py-4
font-bold
">

                                  {job.applicants}

                                </td>



                                <td className="
px-5
py-4
text-slate-500
">

                                  {job.dept}

                                </td>



                                <td className="
px-5
py-4
">

                                  <button
                                    onClick={() => addToast(`Viewing ${job.title}`, "info")}
                                  >

                                    <Eye size={15} />

                                  </button>


                                </td>



                              </tr>


                            ))


                      }


                    </tbody>



                  </table>

                </div>

              </div>

              {/* CANDIDATE APPLICATIONS TABLE */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="flex justify-between items-center p-5 border-b">
                  <div>
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                      <UserCheck size={18} className="text-violet-600" />
                      Candidate Job Applications
                    </h3>
                    <p className="text-xs text-slate-400">
                      Candidates who applied for your open positions. Review resume, skills, and schedule AI Interviews directly.
                    </p>
                  </div>
                  <span className="text-xs font-bold bg-violet-50 text-violet-700 px-3 py-1 rounded-full">
                    {recentApps.length} Applications
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50">
                      <tr>
                        {["Candidate", "Applied For", "Applied Date", "Resume & Skills", "Cover Letter", "Status", "Action"].map((head) => (
                          <th key={head} className="px-5 py-3 text-left text-xs font-bold text-slate-400 uppercase">
                            {head}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading ? (
                        <tr>
                          <td colSpan={7} className="text-center py-10 text-slate-400">
                            Loading applications...
                          </td>
                        </tr>
                      ) : recentApps.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center py-10 text-slate-400">
                            No job applications received yet.
                          </td>
                        </tr>
                      ) : (
                        recentApps.map((appItem: any) => {
                          const candName = appItem.candidate
                            ? `${appItem.candidate.first_name || ""} ${appItem.candidate.last_name || ""}`.trim() || "Candidate"
                            : "Candidate";
                          const candEmail = appItem.candidate?.email || "No email";
                          const jobTitle = appItem.job?.title || "Role";
                          const jobDept = appItem.job?.department || "General";
                          const skills = Array.isArray(appItem.job?.skills) ? appItem.job.skills : [];
                          const appliedDateStr = appItem.applied_at
                            ? new Date(appItem.applied_at).toLocaleDateString()
                            : "Recently";
                          const resumeUrl = appItem.resume?.file_url;
                          const resumeName = appItem.resume?.original_file_name || "Resume.pdf";

                          return (
                            <tr key={appItem.id} className="hover:bg-slate-50/80 transition-colors">
                              {/* Candidate Info */}
                              <td className="px-5 py-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 font-bold text-xs flex items-center justify-center shrink-0 uppercase">
                                    {candName.substring(0, 2)}
                                  </div>
                                  <div>
                                    <p className="font-bold text-slate-900 text-sm">{candName}</p>
                                    <p className="text-xs text-slate-400">{candEmail}</p>
                                  </div>
                                </div>
                              </td>

                              {/* Applied Job */}
                              <td className="px-5 py-4">
                                <p className="font-bold text-slate-800 text-sm">{jobTitle}</p>
                                <p className="text-xs text-slate-400">{jobDept}</p>
                              </td>

                              {/* Applied Date */}
                              <td className="px-5 py-4 text-xs text-slate-500 font-medium">
                                <div className="flex items-center gap-1.5">
                                  <Calendar size={13} className="text-slate-400" />
                                  <span>{appliedDateStr}</span>
                                </div>
                              </td>

                              {/* Resume & Skills */}
                              <td className="px-5 py-4">
                                <div className="space-y-1.5">
                                  {resumeUrl ? (
                                    <a
                                      href={resumeUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-xs font-bold text-violet-600 hover:text-violet-700 bg-violet-50 hover:bg-violet-100 px-2.5 py-1 rounded-lg transition-colors"
                                    >
                                      <FileText size={13} />
                                      {resumeName.length > 18 ? `${resumeName.slice(0, 15)}...` : resumeName}
                                    </a>
                                  ) : (
                                    <span className="text-xs text-slate-400 italic">No resume file</span>
                                  )}
                                  {skills.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                      {skills.slice(0, 2).map((sk: string, i: number) => (
                                        <span key={i} className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium">
                                          {sk}
                                        </span>
                                      ))}
                                      {skills.length > 2 && (
                                        <span className="text-[10px] text-slate-400 font-medium">+{skills.length - 2}</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </td>

                              {/* Cover Letter */}
                              <td className="px-5 py-4">
                                {appItem.cover_letter ? (
                                  <button
                                    onClick={() => setViewingCoverLetterApp(appItem)}
                                    className="text-xs font-bold text-slate-600 hover:text-violet-600 bg-slate-100 hover:bg-violet-50 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                  >
                                    <Eye size={12} /> View Note
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400 italic">None</span>
                                )}
                              </td>

                              {/* Status Badge */}
                              <td className="px-5 py-4">
                                <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${appItem.status === "HIRED" ? "bg-emerald-100 text-emerald-700 border border-emerald-200" :
                                  appItem.status === "REJECTED" ? "bg-rose-100 text-rose-700 border border-rose-200" :
                                    appItem.status === "INTERVIEWED" ? "bg-blue-100 text-blue-700 border border-blue-200" :
                                      appItem.status === "INTERVIEW_SCHEDULED" ? "bg-violet-100 text-violet-700 border border-violet-200" :
                                        appItem.status === "SHORTLISTED" ? "bg-cyan-100 text-cyan-700 border border-cyan-200" :
                                          "bg-amber-50 text-amber-700 border border-amber-200"
                                  }`}>
                                  {appItem.status?.replace("_", " ") || "APPLIED"}
                                </span>
                              </td>

                              {/* Action: Schedule AI Interview or View Report */}
                              <td className="px-5 py-4">
                                {appItem.status === "INTERVIEWED" || appItem.status === "HIRED" || appItem.status === "REJECTED" ? (
                                  <button
                                    onClick={() => router.push(`/recruiter/interviews`)}
                                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Eye size={13} /> View AI Report
                                  </button>
                                ) : (
                                  <Button
                                    size="sm"
                                    onClick={() => handleOpenScheduleModal(appItem)}
                                    className="bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold py-1.5 px-3 rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
                                  >
                                    <Video size={13} /> Schedule Interview
                                  </Button>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
            {/* RIGHT SIDE WIDGETS (sidebar column) */}

            <div className="
space-y-6
">


              {/* HIRING PIPELINE */}

              <div className="
bg-white
rounded-2xl
border
border-slate-100
shadow-sm
p-5
">


                <div className="
flex
justify-between
items-center
mb-5
">

                  <div>

                    <h3 className="
font-bold
text-slate-800
">

                      Hiring Pipeline

                    </h3>


                    <p className="
text-xs
text-slate-400
">

                      Live funnel across all positions

                    </p>


                  </div>


                  <button
                    onClick={() => router.push("/analytics")}
                    className="
text-xs
font-bold
text-violet-600
flex
items-center
gap-1
">

                    Full Analytics

                    <ChevronRight size={13} />

                  </button>


                </div>




                <div className="
space-y-4
">


                  {
                    pipeline.length === 0 ? (

                      <p className="
text-sm
text-slate-400
">

                        No pipeline data available

                      </p>


                    )

                      :

                      pipeline.map((stage, index) => {


                        const max =
                          pipeline[0]?.count || 1;


                        const percentage =
                          Math.round(
                            (stage.count / max) * 100
                          );



                        return (

                          <div
                            key={index}
                            className="
flex
items-center
gap-3
">


                            <span className="
w-20
text-xs
font-bold
text-slate-500
">

                              {stage.label}

                            </span>



                            <div className="
flex-1
h-2
bg-slate-100
rounded-full
overflow-hidden
">

                              <div
                                className="
h-full
bg-violet-600
rounded-full
"
                                style={{
                                  width: `${percentage}%`
                                }}
                              />


                            </div>



                            <span className="
text-xs
font-black
text-slate-700
">

                              {stage.count}

                            </span>



                          </div>


                        )


                      })


                  }


                </div>



              </div>






              {/* INTERVIEWS */}


              <div className="
bg-white
rounded-2xl
border
border-slate-100
shadow-sm
overflow-hidden
">


                <div className="
p-5
border-b
flex
justify-between
items-center
">


                  <div>

                    <h3 className="
font-bold
text-slate-800
">

                      Today&apos;s Interviews

                    </h3>


                    <p className="
text-xs
text-slate-400
">

                      {interviews.length} scheduled

                    </p>


                  </div>


                  <button
                    onClick={() => addToast(
                      "Interview scheduler opened",
                      "info"
                    )}
                  >

                    <Plus size={15} />

                  </button>


                </div>





                <div className="
divide-y
">


                  {

                    interviews.length === 0 ?

                      (

                        <p className="
p-5
text-sm
text-slate-400
">

                          No interviews scheduled

                        </p>

                      )

                      :

                      interviews.map((item, index) => (


                        <div
                          key={item.id || index}
                          className="
p-4
flex
gap-3
hover:bg-slate-50
"
                        >


                          <div className="
w-12
h-12
rounded-xl
bg-violet-50
text-violet-700
flex
flex-col
items-center
justify-center
">

                            <Calendar size={14} />

                          </div>



                          <div className="
flex-1
">

                            <p className="
font-bold
text-sm
text-slate-800
">

                              {item.candidate}

                            </p>


                            <p className="
text-xs
text-slate-400
">

                              {item.role}

                            </p>



                            <div className="
flex
items-center
gap-2
mt-2
text-xs
text-slate-500
">


                              {
                                item.type === "Video Call"
                                  ?
                                  <Video size={12} />
                                  :
                                  item.type === "Phone Call"
                                    ?
                                    <Phone size={12} />
                                    :
                                    <MapPin size={12} />
                              }



                              {item.type}



                            </div>



                          </div>



                          <button
                            onClick={() => addToast(
                              "Joining interview",
                              "info"
                            )}
                            className="
text-xs
font-bold
text-violet-600
">

                            Join

                          </button>


                        </div>


                      ))


                  }



                </div>



              </div>







              {/* AI TOP CANDIDATES */}

              <div className="
bg-white
rounded-2xl
border
border-slate-100
shadow-sm
overflow-hidden
">


                <div className="
p-5
border-b
flex
justify-between
">

                  <div>

                    <h3 className="
font-bold
text-slate-800
">

                      Top Candidates

                    </h3>


                    <p className="
text-xs
text-slate-400
">

                      Highest AI match scores

                    </p>


                  </div>


                  <Target size={16} />


                </div>




                <div>


                  {

                    topCandidates.length === 0 ?

                      <p className="
p-5
text-sm
text-slate-400
">

                        No AI ranking available

                      </p>


                      :

                      topCandidates.map((candidate, index) => (


                        <div
                          key={index}
                          className="
flex
items-center
gap-3
p-4
border-b
"
                        >


                          <div className="
w-8
h-8
rounded-full
bg-violet-600
text-white
flex
items-center
justify-center
text-xs
font-bold
">

                            {index + 1}

                          </div>



                          <div className="
flex-1
">

                            <p className="
font-bold
text-sm
text-slate-800
">

                              {candidate.name}

                            </p>


                            <p className="
text-xs
text-slate-400
">

                              {candidate.role}

                            </p>


                          </div>



                          <div className="
flex
items-center
gap-1
">

                            <Star
                              size={12}
                              className="
text-yellow-400
"
                            />


                            <span className="
font-black
text-sm
">

                              {candidate.score || candidate.match_score}%

                            </span>


                          </div>



                        </div>


                      ))


                  }


                </div>



              </div>








              {/* RECENT ACTIVITY */}


              <div className="
bg-white
rounded-2xl
border
border-slate-100
shadow-sm
overflow-hidden
">


                <div className="
p-5
border-b
">

                  <h3 className="
font-bold
text-slate-800
">

                    Recent Activity

                  </h3>


                  <p className="
text-xs
text-slate-400
">

                    Latest recruitment updates

                  </p>


                </div>




                <div className="
p-4
space-y-4
">


                  {

                    activities.length === 0 ?

                      <p className="
text-sm
text-slate-400
">

                        No activity found

                      </p>


                      :

                      activities.map((activity, index) => (


                        <div
                          key={index}
                          className="
flex
gap-3
"
                        >


                          <div className="
w-7
h-7
rounded-lg
bg-violet-100
text-violet-600
flex
items-center
justify-center
">

                            <CheckCircle2 size={13} />

                          </div>



                          <div>

                            <p className="
text-xs
font-semibold
text-slate-700
">

                              {activity.action}

                            </p>


                            <p className="
text-[10px]
text-slate-400
">

                              {activity.time}

                            </p>


                          </div>



                        </div>


                      ))


                  }


                </div>



              </div>




            </div>


          </div>






          {/* FOOTER */}

          <div className="
flex
justify-between
items-center
pb-5
">


            <p className="
text-xs
text-slate-400
">

              <CheckCircle2
                size={12}
                className="
inline
mr-1
text-emerald-500
"
              />

              All data synced

            </p>



            <div className="
flex
items-center
gap-2
">


              <span className="
w-2
h-2
bg-emerald-500
rounded-full
animate-pulse
"/>


              <span className="
text-xs
text-slate-400
">

                Live

              </span>


            </div>



          </div>




        </div>


      </div>


      {/* Post Job Modal */}
      {showPostJobModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setShowPostJobModal(false)}
          />

          <div className="relative bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl z-10 p-6 md:p-8">
            <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-xl font-black text-slate-900">Post New Job</h3>
                <p className="text-sm text-slate-500 mt-1">Create a new job posting on the platform</p>
              </div>
              <button
                onClick={() => setShowPostJobModal(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitJob} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Job Title *
                  </label>
                  <input
                    type="text"
                    value={formValues.title}
                    onChange={e => setFormValues(prev => ({ ...prev, title: e.target.value }))}
                    className={`w-full px-4 py-2.5 rounded-xl border ${formErrors.title ? "border-rose-500" : "border-slate-200"
                      } text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20`}
                    placeholder="e.g. Senior Software Engineer"
                  />
                  {formErrors.title && <span className="text-xs text-rose-500 mt-1 block">{formErrors.title}</span>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Company *
                  </label>
                  <select
                    value={formValues.company_id}
                    onChange={e => setFormValues(prev => ({ ...prev, company_id: e.target.value }))}
                    className={`w-full px-4 py-2.5 rounded-xl border ${formErrors.company_id ? "border-rose-500" : "border-slate-200"
                      } text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20`}
                  >
                    {companies.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {formErrors.company_id && <span className="text-xs text-rose-500 mt-1 block">{formErrors.company_id}</span>}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Job Description *
                </label>
                <textarea
                  value={formValues.description}
                  onChange={e => setFormValues(prev => ({ ...prev, description: e.target.value }))}
                  rows={4}
                  className={`w-full px-4 py-2.5 rounded-xl border ${formErrors.description ? "border-rose-500" : "border-slate-200"
                    } text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20`}
                  placeholder="Describe the job role, responsibilities, and team..."
                />
                {formErrors.description && <span className="text-xs text-rose-500 mt-1 block">{formErrors.description}</span>}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Requirements
                  </label>
                  <textarea
                    value={formValues.requirements}
                    onChange={e => setFormValues(prev => ({ ...prev, requirements: e.target.value }))}
                    rows={3}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                    placeholder="Enter requirements (e.g. 5+ years experience...)"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Responsibilities
                  </label>
                  <textarea
                    value={formValues.responsibilities}
                    onChange={e => setFormValues(prev => ({ ...prev, responsibilities: e.target.value }))}
                    rows={3}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                    placeholder="Enter responsibilities (e.g. Design APIs...)"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Skills (comma separated)
                </label>
                <input
                  type="text"
                  value={formValues.skills}
                  onChange={e => setFormValues(prev => ({ ...prev, skills: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  placeholder="e.g. React, Node.js, Python, AWS"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Employment Type
                  </label>
                  <select
                    value={formValues.employment_type}
                    onChange={e => setFormValues(prev => ({ ...prev, employment_type: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  >
                    <option value="full_time">Full-time</option>
                    <option value="part_time">Part-time</option>
                    <option value="contract">Contract</option>
                    <option value="internship">Internship</option>
                    <option value="freelance">Freelance</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Experience Level
                  </label>
                  <select
                    value={formValues.experience_level}
                    onChange={e => setFormValues(prev => ({ ...prev, experience_level: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  >
                    <option value="entry">Entry Level</option>
                    <option value="mid">Mid Level</option>
                    <option value="senior">Senior Level</option>
                    <option value="lead">Lead</option>
                    <option value="executive">Executive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Work Mode
                  </label>
                  <select
                    value={formValues.work_mode}
                    onChange={e => setFormValues(prev => ({ ...prev, work_mode: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  >
                    <option value="on_site">On-site</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="remote">Remote</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Min Salary
                  </label>
                  <input
                    type="number"
                    value={formValues.salary_min}
                    onChange={e => setFormValues(prev => ({ ...prev, salary_min: e.target.value }))}
                    className={`w-full px-4 py-2.5 rounded-xl border ${formErrors.salary_min ? "border-rose-500" : "border-slate-200"
                      } text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20`}
                    placeholder="e.g. 80000"
                  />
                  {formErrors.salary_min && <span className="text-xs text-rose-500 mt-1 block">{formErrors.salary_min}</span>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Max Salary
                  </label>
                  <input
                    type="number"
                    value={formValues.salary_max}
                    onChange={e => setFormValues(prev => ({ ...prev, salary_max: e.target.value }))}
                    className={`w-full px-4 py-2.5 rounded-xl border ${formErrors.salary_max ? "border-rose-500" : "border-slate-200"
                      } text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20`}
                    placeholder="e.g. 120000"
                  />
                  {formErrors.salary_max && <span className="text-xs text-rose-500 mt-1 block">{formErrors.salary_max}</span>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Currency
                  </label>
                  <input
                    type="text"
                    value={formValues.currency}
                    onChange={e => setFormValues(prev => ({ ...prev, currency: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Openings
                  </label>
                  <input
                    type="number"
                    value={formValues.openings}
                    onChange={e => setFormValues(prev => ({ ...prev, openings: Number(e.target.value) }))}
                    className={`w-full px-4 py-2.5 rounded-xl border ${formErrors.openings ? "border-rose-500" : "border-slate-200"
                      } text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20`}
                    min="1"
                  />
                  {formErrors.openings && <span className="text-xs text-rose-500 mt-1 block">{formErrors.openings}</span>}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Location *
                  </label>
                  <input
                    type="text"
                    value={formValues.location}
                    onChange={e => setFormValues(prev => ({ ...prev, location: e.target.value }))}
                    className={`w-full px-4 py-2.5 rounded-xl border ${formErrors.location ? "border-rose-500" : "border-slate-200"
                      } text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20`}
                    placeholder="e.g. San Francisco, CA"
                  />
                  {formErrors.location && <span className="text-xs text-rose-500 mt-1 block">{formErrors.location}</span>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Application Deadline
                  </label>
                  <input
                    type="date"
                    value={formValues.application_deadline}
                    onChange={e => setFormValues(prev => ({ ...prev, application_deadline: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="is_featured"
                  checked={formValues.is_featured}
                  onChange={e => setFormValues(prev => ({ ...prev, is_featured: e.target.checked }))}
                  className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                />
                <label htmlFor="is_featured" className="text-sm font-semibold text-slate-700">
                  Mark as Featured Job
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100 mt-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowPostJobModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submittingJob}
                >
                  {submittingJob ? "Posting..." : "Post Job"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Download Report Modal */}
      {showDownloadMenu && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setShowDownloadMenu(false)}
          />

          <div className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl z-10 p-6">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <h3 className="text-lg font-black text-slate-900">Download Report</h3>
              <button
                onClick={() => setShowDownloadMenu(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-sm text-slate-500 mb-6">
              Generate a real performance report based on your company recruiting activity.
            </p>

            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => {
                  handleDownloadReport("pdf");
                  setShowDownloadMenu(false);
                }}
                className="flex flex-col items-center justify-center p-5 rounded-2xl border border-slate-100 hover:border-violet-200 hover:bg-violet-50/50 transition group"
              >
                <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mb-3 group-hover:scale-110 transition">
                  <FileText size={24} />
                </div>
                <span className="font-bold text-sm text-slate-700">PDF Report</span>
                <span className="text-xs text-slate-400 mt-1">Structured layout</span>
              </button>

              <button
                onClick={() => {
                  handleDownloadReport("excel");
                  setShowDownloadMenu(false);
                }}
                className="flex flex-col items-center justify-center p-5 rounded-2xl border border-slate-100 hover:border-violet-200 hover:bg-violet-50/50 transition group"
              >
                <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3 group-hover:scale-110 transition">
                  <Download size={24} />
                </div>
                <span className="font-bold text-sm text-slate-700">Excel (.xlsx)</span>
                <span className="text-xs text-slate-400 mt-1">Data analysis ready</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Interview Modal */}
      {showScheduleModal && selectedAppForSchedule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setShowScheduleModal(false)}
          />

          <div className="relative bg-white w-full max-w-lg rounded-3xl shadow-2xl z-10 p-6 space-y-6">
            <div className="flex justify-between items-start pb-4 border-b border-slate-100">
              <div>
                <span className="text-xs font-bold text-violet-600 uppercase tracking-wider">AI Voice Interview Setup</span>
                <h3 className="text-xl font-black text-slate-900 mt-0.5">Schedule AI Interview</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Candidate: <strong>{selectedAppForSchedule.candidate?.first_name} {selectedAppForSchedule.candidate?.last_name}</strong> for <strong>{selectedAppForSchedule.job?.title}</strong>
                </p>
              </div>
              <button
                onClick={() => setShowScheduleModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  Interview Date
                </label>
                <input
                  type="date"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium focus:ring-2 focus:ring-violet-500 focus:border-violet-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium focus:ring-2 focus:ring-violet-500 focus:border-violet-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    Interview Round
                  </label>
                  <select
                    value={scheduleRound}
                    onChange={(e) => setScheduleRound(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium focus:ring-2 focus:ring-violet-500 focus:border-violet-500 outline-none"
                  >
                    <option value="TECHNICAL">Technical Round</option>
                    <option value="BEHAVIORAL">Behavioral Round</option>
                    <option value="SYSTEM_DESIGN">System Design Round</option>
                    <option value="FINAL_ROUND">Final Round</option>
                  </select>
                </div>
              </div>

              <div className="bg-violet-50/60 p-4 rounded-2xl border border-violet-100 text-xs text-slate-600 space-y-1">
                <p className="font-bold text-violet-800 flex items-center gap-1.5">
                  <Zap size={14} className="text-violet-600" /> Automated AI Real-Time Voice Interview
                </p>
                <p className="text-slate-600 leading-relaxed">
                  The candidate will receive an immediate notification with an interview link. When they enter the room, the AI will evaluate their answers live based on their resume and job requirements.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => setShowScheduleModal(false)}
                disabled={submittingSchedule}
              >
                Cancel
              </Button>
              <Button
                onClick={handleConfirmSchedule}
                disabled={submittingSchedule}
                className="bg-violet-600 hover:bg-violet-700 text-white font-bold"
              >
                {submittingSchedule ? "Scheduling..." : "Confirm & Send Invite"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* View Cover Letter Modal */}
      {viewingCoverLetterApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setViewingCoverLetterApp(null)}
          />

          <div className="relative bg-white w-full max-w-lg rounded-3xl shadow-2xl z-10 p-6 space-y-4">
            <div className="flex justify-between items-start pb-3 border-b border-slate-100">
              <div>
                <span className="text-xs font-bold text-violet-600 uppercase tracking-wider">Candidate Note</span>
                <h3 className="text-lg font-black text-slate-900 mt-0.5">
                  {viewingCoverLetterApp.candidate?.first_name} {viewingCoverLetterApp.candidate?.last_name}
                </h3>
                <p className="text-xs text-slate-500">
                  Application for: {viewingCoverLetterApp.job?.title}
                </p>
              </div>
              <button
                onClick={() => setViewingCoverLetterApp(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 max-h-64 overflow-y-auto">
              <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                {viewingCoverLetterApp.cover_letter}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setViewingCoverLetterApp(null)}
              >
                Close
              </Button>
              <Button
                onClick={() => {
                  const target = viewingCoverLetterApp;
                  setViewingCoverLetterApp(null);
                  handleOpenScheduleModal(target);
                }}
                className="bg-violet-600 hover:bg-violet-700 text-white font-bold"
              >
                Schedule Interview
              </Button>
            </div>
          </div>
        </div>
      )}

    </>
  );

}