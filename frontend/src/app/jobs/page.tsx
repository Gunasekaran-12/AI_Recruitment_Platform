"use client";

import React, {
  useState,
  useMemo,
  useCallback,
  useEffect
} from "react";

import {
  Search,
  MapPin,
  Briefcase,
  DollarSign,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Building2,
  Clock,
  X,
  Send,
  Star,
  ChevronDown,
  SlidersHorizontal,
  CheckCircle2,
  ExternalLink,
  Users,
  Zap
} from "lucide-react";

import { Button } from "@/components/Button/Button";
import { JobService } from "@/services/job.service";
import { JobApplicationService } from "@/services/job-application.service";
import { useAuth } from "@/hooks/useAuth";
import SkeletonLoader from "@/components/UI/SkeletonLoader";
import EmptyState from "@/components/UI/EmptyState";


// ================= TYPES =================

interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  type: string;
  model: string;
  salary: string;
  salaryMin: number;
  postedAt: string;
  tags: string[];
  logo: string;
  bgColor: string;
  dept: string;
  applicants: number;
  description: string;
  requirements: string[];
  responsibilities: string[];
  featured?: boolean;
  status?: string;
}

interface Toast {
  id: number;
  message: string;
  type: "success" | "info" | "error";
}


// ================= CONSTANTS =================

const DEPARTMENTS = [
  "All",
  "Engineering",
  "Product",
  "Design",
  "Marketing",
  "Infrastructure",
  "Security",
  "Operations"
];

const MODELS = ["All", "Remote", "Hybrid", "On-site"];

const JOB_TYPES = ["All", "Full-time", "Part-time", "Contract"];

const SALARY_RANGES = ["Any", "$50k+", "$100k+", "$130k+", "$160k+"];

const SALARY_RANGE_MIN: Record<string, number> = {
  Any: 0,
  "$50k+": 50000,
  "$100k+": 100000,
  "$130k+": 130000,
  "$160k+": 160000
};

const SORT_OPTIONS = [
  { value: "newest", label: "Newest First" },
  { value: "salary", label: "Salary: High to Low" },
  { value: "applicants", label: "Most Applicants" }
];

const JOBS_PER_PAGE = 6;


// ================= HELPERS =================

const normalizeJob = (job: any): Job => {
  return {
    id: job.id,
    title: job.title ?? "Untitled Job",
    company: job.company?.name ?? job.company_name ?? "Company",
    location: job.location ?? "Remote",
    type: job.employment_type ?? job.type ?? "Full-time",
    model: job.work_mode ?? "Remote",
    salary: job.salary ?? "Not disclosed",
    salaryMin: job.salary_min ?? 0,
    postedAt: job.created_at
      ? new Date(job.created_at).toLocaleDateString()
      : "Recently",
    tags: job.skills ?? [],
    logo: (job.company?.name ?? "C").substring(0, 1).toUpperCase(),
    bgColor: "#6366f1",
    dept: job.department ?? "Engineering",
    applicants: job.applicants_count ?? 0,
    description: job.description ?? "",
    requirements: Array.isArray(job.requirements)
      ? job.requirements
      : typeof job.requirements === "string"
      ? job.requirements.split("\n").map((x: string) => x.trim()).filter(Boolean)
      : [],
    responsibilities: Array.isArray(job.responsibilities)
      ? job.responsibilities
      : typeof job.responsibilities === "string"
      ? job.responsibilities.split("\n").map((x: string) => x.trim()).filter(Boolean)
      : [],
    featured: job.featured ?? false,
    status: job.status ?? "published",
  };
};

export default function JobsPage() {
  const { user } = useAuth();

  // ================= STATES =================

  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [department, setDepartment] = useState("All");
  const [model, setModel] = useState("All");
  const [jobType, setJobType] = useState("All");
  const [salaryRange, setSalaryRange] = useState("Any");

  const [sortBy, setSortBy] = useState("newest");

  const [currentPage, setCurrentPage] = useState(1);
  const [totalJobs, setTotalJobs] = useState(0);

  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [savedJobs, setSavedJobs] = useState<string[]>([]);
  const [appliedJobIds, setAppliedJobIds] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);

  const [showApplyModal, setShowApplyModal] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [applying, setApplying] = useState(false);

  const [toasts, setToasts] = useState<Toast[]>([]);


  // ================= LOAD JOBS FROM BACKEND =================

  const loadJobs = async () => {
    try {
      setLoading(true);
      setError("");

      const response: any = await JobService.getJobs({
        search: searchQuery,
        location: locationQuery,
        department: department === "All" ? "" : department,
        work_mode: model === "All" ? "" : model,
        job_type: jobType === "All" ? "" : jobType,
        page: currentPage,
        size: JOBS_PER_PAGE
      });

      const data = response.data ?? response;
      const jobList = data.items ?? data.jobs ?? [];

      setJobs(jobList.map((job: any) => normalizeJob(job)));
      setTotalJobs(data.total ?? jobList.length);
    } catch (error: any) {
      console.error("Failed loading jobs", error);
      setError(error.message || "Failed loading jobs");
    } finally {
      setLoading(false);
    }
  };

  // Load Candidate Applied Jobs
  useEffect(() => {
    if (user && user.role?.toLowerCase() === "candidate") {
      JobApplicationService.getMyApplications({ size: 100 })
        .then((res: any) => {
          const apps = res.items || res.data?.items || res || [];
          const ids = apps.map((a: any) => a.job_id || a.job?.id).filter(Boolean);
          setAppliedJobIds(ids);
        })
        .catch((e) => console.warn("Could not load user applications", e));
    }
  }, [user]);


  // ================= API CALL =================

  useEffect(() => {
    if (typeof window !== "undefined") {
      const kw = new URLSearchParams(window.location.search).get("keyword");
      if (kw) setSearchQuery(kw);
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [searchQuery, locationQuery, department, model, jobType, currentPage, sortBy]);


  // ================= TOAST =================

  const addToast = useCallback(
    (message: string, type: Toast["type"] = "success") => {
      const id = Date.now();

      setToasts(prev => [...prev, { id, message, type }]);

      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
      }, 3000);
    },
    []
  );

  const toggleSave = (id: string) => {
    setSavedJobs(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );

    addToast(
      savedJobs.includes(id)
        ? "Job removed from saved list"
        : "Job saved successfully",
      "success"
    );
  };

  const submitApplication = async () => {
    if (!selectedJob) {
      return;
    }

    try {
      setApplying(true);

      await JobApplicationService.applyJob({
        job_id: selectedJob.id,
        cover_letter: coverLetter
      });

      setAppliedJobIds((prev) => [...prev, selectedJob.id]);
      addToast(
        appliedJobIds.includes(selectedJob.id)
          ? "Application details updated successfully"
          : "Application submitted successfully",
        "success"
      );

      setShowApplyModal(false);
      setCoverLetter("");
      loadJobs();
    } catch (error: any) {
      console.error("Application result:", error);
      if (error?.message?.includes("already submitted")) {
        setAppliedJobIds((prev) => [...prev, selectedJob.id]);
        addToast("You have already applied for this job!", "info");
        setShowApplyModal(false);
      } else {
        addToast(error.message || "Failed to apply", "error");
      }
    } finally {
      setApplying(false);
    }
  };

  const isRecruiterOrAdmin = user?.role?.toLowerCase() === "recruiter" || user?.role?.toLowerCase() === "admin";

  const handlePublishJob = async (jobId: string) => {
    try {
      await JobService.publishJob(jobId);
      addToast("Job published successfully!", "success");
      loadJobs();
      setSelectedJob(null);
    } catch (err: any) {
      addToast(err?.message || "Failed to publish job", "error");
    }
  };

  const handleCloseJob = async (jobId: string) => {
    try {
      await JobService.closeJob(jobId);
      addToast("Job closed successfully!", "info");
      loadJobs();
      setSelectedJob(null);
    } catch (err: any) {
      addToast(err?.message || "Failed to close job", "error");
    }
  };

  const handleReopenJob = async (jobId: string) => {
    try {
      await JobService.reopenJob(jobId);
      addToast("Job reopened successfully!", "success");
      loadJobs();
      setSelectedJob(null);
    } catch (err: any) {
      addToast(err?.message || "Failed to reopen job", "error");
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      await JobService.deleteJob(jobId);
      addToast("Job deleted successfully!", "info");
      loadJobs();
      setSelectedJob(null);
    } catch (err: any) {
      addToast(err?.message || "Failed to delete job", "error");
    }
  };

  const totalPages = Math.ceil(totalJobs / JOBS_PER_PAGE);


  // ================= SORT + FILTER REAL BACKEND DATA =================

  const displayedJobs = useMemo(() => {
    let result = [...jobs];

    // Client-side salary floor filter (backend doesn't accept a salary param)
    if (salaryRange !== "Any") {
      const min = SALARY_RANGE_MIN[salaryRange] ?? 0;
      result = result.filter(job => job.salaryMin >= min);
    }

    if (sortBy === "salary") {
      result.sort((a, b) => b.salaryMin - a.salaryMin);
    }

    if (sortBy === "applicants") {
      result.sort((a, b) => b.applicants - a.applicants);
    }

    return result;
  }, [jobs, sortBy, salaryRange]);


  // ================= PAGINATION =================

  const goToPage = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };


  // ================= SAVE JOB =================

  const isSaved = (id: string) => {
    return savedJobs.includes(id);
  };


  // ================= RENDER =================

  return (
    <div className="min-h-screen bg-slate-50 pb-16">

      {/* ================= TOASTS ================= */}
      <div className="fixed top-5 right-5 z-[100] flex flex-col gap-2">
        {toasts.map(toast => (
          <div
            key={toast.id}
            className={`px-4 py-3 rounded-xl shadow-lg text-sm font-bold text-white ${
              toast.type === "success"
                ? "bg-emerald-500"
                : toast.type === "error"
                ? "bg-rose-500"
                : "bg-slate-800"
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>

      {/* ================= HEADER / SEARCH / FILTERS ================= */}
      <div data-tour="jobs-browser" className="bg-white border-b border-slate-100 px-6 py-8">
        <div className="max-w-6xl mx-auto">

          <h1 className="text-3xl font-black text-slate-900">
            Find your next role
          </h1>

          <p className="text-slate-500 mt-1">
            Browse open positions across the company
          </p>

          <div className="flex flex-col md:flex-row gap-3 mt-6">

            <div className="flex-1 flex items-center gap-2 border border-slate-200 rounded-xl px-4 py-3">
              <Search size={18} className="text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Job title, keyword, or company"
                className="w-full outline-none text-sm"
              />
            </div>

            <div className="flex-1 flex items-center gap-2 border border-slate-200 rounded-xl px-4 py-3">
              <MapPin size={18} className="text-slate-400" />
              <input
                value={locationQuery}
                onChange={(e) => {
                  setLocationQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Location"
                className="w-full outline-none text-sm"
              />
            </div>

            <button
              onClick={() => setShowFilters(prev => !prev)}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-200 font-bold text-sm text-slate-600 hover:bg-slate-50"
            >
              <SlidersHorizontal size={16} />
              Filters
              <ChevronDown
                size={14}
                className={`transition-transform ${showFilters ? "rotate-180" : ""}`}
              />
            </button>
          </div>

          {showFilters && (
            <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50 rounded-xl p-4">

              <div>
                <label className="text-xs font-bold text-slate-400">
                  Department
                </label>
                <select
                  value={department}
                  onChange={(e) => {
                    setDepartment(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm"
                >
                  {DEPARTMENTS.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400">
                  Work Mode
                </label>
                <select
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm"
                >
                  {MODELS.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400">
                  Job Type
                </label>
                <select
                  value={jobType}
                  onChange={(e) => {
                    setJobType(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm"
                >
                  {JOB_TYPES.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400">
                  Salary
                </label>
                <select
                  value={salaryRange}
                  onChange={(e) => {
                    setSalaryRange(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm"
                >
                  {SALARY_RANGES.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="flex justify-end mt-4">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-slate-200 p-2 text-sm font-bold text-slate-600"
            >
              {SORT_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 mt-8 space-y-8">

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-600 rounded-xl p-4 text-sm font-semibold">
            {error}
          </div>
        )}

        {/* ================= JOB STATISTICS ================= */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-500">Total Jobs</p>
              <Briefcase size={20} className="text-violet-600" />
            </div>
            <h2 className="text-3xl font-black text-slate-900 mt-3">{totalJobs}</h2>
            <p className="text-xs text-slate-400 mt-1">Available positions</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-500">Showing</p>
              <Users size={20} className="text-blue-600" />
            </div>
            <h2 className="text-3xl font-black text-slate-900 mt-3">{jobs.length}</h2>
            <p className="text-xs text-slate-400 mt-1">Jobs loaded now</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-500">Saved Jobs</p>
              <BookmarkCheck size={20} className="text-emerald-600" />
            </div>
            <h2 className="text-3xl font-black text-slate-900 mt-3">{savedJobs.length}</h2>
            <p className="text-xs text-slate-400 mt-1">Your saved jobs</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-500">Page</p>
              <Zap size={20} className="text-amber-500" />
            </div>
            <h2 className="text-3xl font-black text-slate-900 mt-3">
              {currentPage}/{totalPages || 1}
            </h2>
            <p className="text-xs text-slate-400 mt-1">Current pagination</p>
          </div>

        </div>

        {/* ================= REALTIME JOB LIST ================= */}
        <div className="space-y-5">

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <SkeletonLoader key={i} />
              ))}
            </div>
          ) : displayedJobs.length === 0 ? (
            <EmptyState
              title="No jobs found"
              desc="Try changing your filters or keyword query."
              icon={<Briefcase size={40} />}
            />
          ) : (
            displayedJobs.map((job) => (
              <div
                key={job.id}
                className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 hover:shadow-lg transition-all"
              >

                {/* HEADER */}
                <div className="flex justify-between gap-4">
                  <div className="flex gap-4">
                    <div
                      className="h-12 w-12 rounded-xl text-white flex items-center justify-center font-black text-lg"
                      style={{ backgroundColor: job.bgColor }}
                    >
                      {job.logo}
                    </div>

                    <div>
                      <h3 className="text-lg font-black text-slate-900">{job.title}</h3>
                      <p className="text-sm text-slate-500 font-medium">{job.company}</p>
                    </div>
                  </div>

                  <button onClick={() => toggleSave(job.id)} className="cursor-pointer">
                    {isSaved(job.id) ? (
                      <BookmarkCheck className="text-violet-600" />
                    ) : (
                      <Bookmark className="text-slate-400" />
                    )}
                  </button>
                </div>

                {/* DETAILS */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-5">
                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <MapPin size={15} />
                    {job.location}
                  </div>

                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <Briefcase size={15} />
                    {job.type}
                  </div>

                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <Building2 size={15} />
                    {job.dept}
                  </div>

                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <DollarSign size={15} />
                    {job.salary}
                  </div>
                </div>

                {/* TAGS */}
                <div className="flex flex-wrap gap-2 mt-5">
                  {job.tags.map((tag, index) => (
                    <span
                      key={index}
                      className="px-3 py-1 bg-violet-50 text-violet-700 rounded-full text-xs font-bold"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                {/* FOOTER */}
                <div className="flex justify-between items-center mt-6 pt-5 border-t border-slate-100">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Clock size={13} />
                    {job.postedAt}
                  </div>

                  <div className="flex gap-2 flex-wrap items-center">
                    <button
                      onClick={() => setSelectedJob(job)}
                      className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      View
                    </button>

                    {isRecruiterOrAdmin ? (
                      <>
                        {(job.status === "draft" || job.status === "closed") && (
                          <button
                            onClick={() => handlePublishJob(job.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                          >
                            Publish
                          </button>
                        )}
                        {job.status === "published" && (
                          <button
                            onClick={() => handleCloseJob(job.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 cursor-pointer"
                          >
                            Close
                          </button>
                        )}
                        {job.status === "closed" && (
                          <button
                            onClick={() => handleReopenJob(job.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 cursor-pointer"
                          >
                            Reopen
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteJob(job.id)}
                          className="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 border border-red-100 text-xs font-bold hover:bg-red-100 cursor-pointer"
                        >
                          Delete
                        </button>
                      </>
                    ) : appliedJobIds.includes(job.id) ? (
                      <span className="px-3.5 py-1.5 rounded-xl bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center gap-1">
                        <CheckCircle2 size={13} className="text-emerald-600" /> Applied
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          setSelectedJob(job);
                          setShowApplyModal(true);
                        }}
                        className="px-4 py-1.5 rounded-xl bg-violet-600 text-white text-xs font-bold hover:bg-violet-700 cursor-pointer"
                      >
                        Apply
                      </button>
                    )}
                  </div>
                </div>

              </div>
            ))
          )}

        </div>

        {/* ================= PAGINATION ================= */}
        {!loading && totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-4">
            <button
              onClick={() => goToPage(currentPage - 1)}
              disabled={currentPage === 1}
              className="p-2 rounded-xl border border-slate-200 disabled:opacity-40"
            >
              <ChevronLeft size={18} />
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
              <button
                key={page}
                onClick={() => goToPage(page)}
                className={`h-9 w-9 rounded-xl text-sm font-bold ${
                  page === currentPage
                    ? "bg-violet-600 text-white"
                    : "border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {page}
              </button>
            ))}

            <button
              onClick={() => goToPage(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="p-2 rounded-xl border border-slate-200 disabled:opacity-40"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}

      </div>

      {/* ================= JOB DETAIL MODAL ================= */}
      {selectedJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setSelectedJob(null)}
          />

          <div className="relative bg-white w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl">

            {/* HEADER */}
            <div className="flex justify-between items-start p-6 border-b border-slate-100">
              <div className="flex gap-4">
                <div
                  className="h-14 w-14 rounded-xl text-white flex items-center justify-center text-xl font-black"
                  style={{ backgroundColor: selectedJob.bgColor }}
                >
                  {selectedJob.logo}
                </div>

                <div>
                  <h2 className="text-2xl font-black text-slate-900">{selectedJob.title}</h2>
                  <p className="text-slate-500 font-medium">{selectedJob.company}</p>
                </div>
              </div>

              <button
                onClick={() => setSelectedJob(null)}
                className="p-2 rounded-xl hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            {/* BODY */}
            <div className="p-6 space-y-6">

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-slate-50 rounded-xl p-4">
                  <p className="text-xs text-slate-400 font-bold">Location</p>
                  <p className="font-bold text-slate-700 mt-1">{selectedJob.location}</p>
                </div>

                <div className="bg-slate-50 rounded-xl p-4">
                  <p className="text-xs text-slate-400 font-bold">Type</p>
                  <p className="font-bold text-slate-700 mt-1">{selectedJob.type}</p>
                </div>

                <div className="bg-slate-50 rounded-xl p-4">
                  <p className="text-xs text-slate-400 font-bold">Work Mode</p>
                  <p className="font-bold text-slate-700 mt-1">{selectedJob.model}</p>
                </div>

                <div className="bg-slate-50 rounded-xl p-4">
                  <p className="text-xs text-slate-400 font-bold">Salary</p>
                  <p className="font-bold text-slate-700 mt-1">{selectedJob.salary}</p>
                </div>
              </div>

              {/* DESCRIPTION */}
              <div>
                <h3 className="text-lg font-black text-slate-800 mb-2">Job Description</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {selectedJob.description || "No description available"}
                </p>
              </div>

              {/* REQUIREMENTS */}
              <div>
                <h3 className="text-lg font-black text-slate-800 mb-3">Requirements</h3>
                {selectedJob.requirements.length > 0 ? (
                  <ul className="space-y-2">
                    {selectedJob.requirements.map((item, index) => (
                      <li key={index} className="flex gap-2 text-sm text-slate-600">
                        <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
                        {item}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-400">No requirements added</p>
                )}
              </div>

              {/* RESPONSIBILITIES */}
              <div>
                <h3 className="text-lg font-black text-slate-800 mb-3">Responsibilities</h3>
                {selectedJob.responsibilities.length > 0 ? (
                  <ul className="space-y-2">
                    {selectedJob.responsibilities.map((item, index) => (
                      <li key={index} className="flex gap-2 text-sm text-slate-600">
                        <CheckCircle2 size={16} className="text-violet-500 shrink-0" />
                        {item}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-400">No responsibilities added</p>
                )}
              </div>

            </div>

            {/* FOOTER */}
            <div className="flex justify-between items-center gap-3 p-6 border-t border-slate-100 flex-wrap">
              <button
                onClick={() => setSelectedJob(null)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
              >
                Close
              </button>

              <div className="flex gap-3 items-center flex-wrap">
                {isRecruiterOrAdmin ? (
                  <>
                    {(selectedJob.status === "draft" || selectedJob.status === "closed") && (
                      <button
                        onClick={() => handlePublishJob(selectedJob.id)}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 cursor-pointer"
                      >
                        Publish Job
                      </button>
                    )}
                    {selectedJob.status === "published" && (
                      <button
                        onClick={() => handleCloseJob(selectedJob.id)}
                        className="px-5 py-2.5 rounded-xl bg-amber-500 text-white font-bold hover:bg-amber-600 cursor-pointer"
                      >
                        Close Job
                      </button>
                    )}
                    {selectedJob.status === "closed" && (
                      <button
                        onClick={() => handleReopenJob(selectedJob.id)}
                        className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold hover:bg-blue-700 cursor-pointer"
                      >
                        Reopen Job
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteJob(selectedJob.id)}
                      className="px-5 py-2.5 rounded-xl bg-red-50 text-red-600 border border-red-100 font-bold hover:bg-red-100 cursor-pointer"
                    >
                      Delete Job
                    </button>
                  </>
                ) : appliedJobIds.includes(selectedJob.id) ? (
                  <button
                    onClick={() => setShowApplyModal(true)}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold flex items-center gap-2 cursor-pointer hover:bg-emerald-700"
                  >
                    <CheckCircle2 size={16} />
                    Applied (Update Note)
                  </button>
                ) : (
                  <button
                    onClick={() => setShowApplyModal(true)}
                    className="px-5 py-2.5 rounded-xl bg-violet-600 text-white font-bold flex items-center gap-2 cursor-pointer hover:bg-violet-700"
                  >
                    <Send size={16} />
                    Apply Now
                  </button>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ================= APPLY JOB MODAL ================= */}
      {showApplyModal && selectedJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setShowApplyModal(false)}
          />

          <div className="relative bg-white w-full max-w-lg rounded-2xl shadow-2xl p-6">

            {/* HEADER */}
            <div className="flex justify-between items-start mb-5">
              <div>
                <h2 className="text-xl font-black text-slate-900">
                  Apply for {selectedJob.title}
                </h2>
                <p className="text-sm text-slate-500 mt-1">{selectedJob.company}</p>
              </div>

              <button
                onClick={() => setShowApplyModal(false)}
                className="p-2 rounded-xl hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            {/* COVER LETTER */}
            <div>
              <label className="text-sm font-bold text-slate-700">Cover Letter</label>
              <textarea
                className="mt-2 w-full h-32 rounded-xl border border-slate-200 p-3 text-sm outline-none focus:ring-2 focus:ring-violet-500"
                placeholder="Explain why you are suitable for this job..."
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
              />
            </div>

            {/* ACTIONS */}
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowApplyModal(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-600"
              >
                Cancel
              </button>

              <button
                onClick={submitApplication}
                disabled={applying}
                className="px-5 py-2.5 rounded-xl bg-violet-600 text-white font-bold flex items-center gap-2 disabled:opacity-50"
              >
                {applying ? "Submitting..." : (
                  <>
                    <Send size={16} />
                    Submit Application
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}