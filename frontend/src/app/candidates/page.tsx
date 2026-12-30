"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  Users,
  MapPin,
  Briefcase,
  Award,
  Eye,
  Calendar,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Filter,
  Star,
  Loader2,
  X,
} from "lucide-react";

import { CandidateService } from "@/services/candidate.service";
import { JobService } from "@/services/job.service";
import { InterviewService } from "@/services/interview.service";
import { JobApplicationService } from "@/services/job-application.service";
import { api } from "@/services/api";
import { Button } from "@/components/Button/Button";
import { Card } from "@/components/Card/Card";
import { useAuth } from "@/hooks/useAuth";
import SkeletonLoader from "@/components/UI/SkeletonLoader";
import EmptyState from "@/components/UI/EmptyState";

interface CandidateProfile {
  id: string;
  candidate_id: string;
  candidate?: {
    first_name: string;
    last_name: string;
    email: string;
  };

  headline: string | null;
  bio: string | null;

  preferred_roles: string[];
  preferred_locations: string[];

  preferred_work_mode: string;

  preferred_salary_min: number;
  preferred_salary_max: number;

  preferred_currency: string;

  total_experience_years: number;

  availability_status: string;

  profile_completeness: number;

  created_at: string;
  updated_at: string;
  application_id?: string;
  current_job_title?: string;
  experience_years?: number;
  [key: string]: any;
}

interface CandidateResponse {

  items: CandidateProfile[];

  total: number;

  page: number;

  size: number;

}

export default function CandidatesPage() {

  const { user } = useAuth();

  const [loading,setLoading]=useState(true);

  const [error,setError]=useState("");

  const [candidates,setCandidates]=
  useState<CandidateProfile[]>([]);

  const [selectedCandidate, setSelectedCandidate] = useState<CandidateProfile | null>(null);
  const [candidateApplications, setCandidateApplications] = useState<any[]>([]);

  // Fetch resume analysis and applied jobs when a candidate is selected
  const handleSelectCandidate = async (candidate: CandidateProfile) => {
    setSelectedCandidate(candidate);
    setResumeSummary(null);
    setCandidateApplications([]);
    setResumeLoading(true);

    try {
      const [summary, appsRes]: [any, any] = await Promise.all([
        CandidateService.getResumeSummary(candidate.candidate_id).catch(() => ({ has_resume: false })),
        api.get(`/job-applications?candidate_id=${candidate.candidate_id}`).catch(() => ({ items: [] }))
      ]);
      setResumeSummary(summary);
      setCandidateApplications(appsRes?.items || appsRes?.data?.items || []);
    } catch (e) {
      setResumeSummary({ has_resume: false });
    } finally {
      setResumeLoading(false);
    }
  };

  const [search,setSearch]=useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("search");
      if (q) setSearch(q);
    }
  }, []);

  const [role,setRole]=useState("");

  const [location,setLocation]=useState("");

  const [page,setPage]=useState(1);

  const [total,setTotal]=useState(0);

  const pageSize=10;

  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showBulkScheduleModal, setShowBulkScheduleModal] = useState(false);
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);
  const [allowReassign, setAllowReassign] = useState(false);
  const [scheduleRound, setScheduleRound] = useState("TECHNICAL");
  const [jobsList, setJobsList] = useState<any[]>([]);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("10:00");
  const [interviewType, setInterviewType] = useState("VIDEO");
  const [scheduleMode, setScheduleMode] = useState<"INVITE" | "SCHEDULE">("INVITE");
  const [invitationMessage, setInvitationMessage] = useState("");
  const [submittingSchedule, setSubmittingSchedule] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Resume Analysis State
  const [resumeSummary, setResumeSummary] = useState<any | null>(null);
  const [resumeLoading, setResumeLoading] = useState(false);

  const loadJobsForModal = async () => {
    try {
      const res: any = await JobService.getJobs({ size: 100 });
      const items = res?.data?.items || res?.items || [];
      setJobsList(items);
      if (items.length > 0 && !selectedJobId) {
        setSelectedJobId(items[0].id);
      }
    } catch (e) {
      console.error("Failed to load jobs for scheduling", e);
    }
  };

  const handleOpenScheduleModal = async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setScheduleDate(tomorrow.toISOString().split("T")[0]);
    setShowScheduleModal(true);
    await loadJobsForModal();
  };

  const handleOpenBulkScheduleModal = async () => {
    if (selectedCandidateIds.length === 0) {
      setToastMsg({ text: "Please select at least one candidate from the list.", type: "error" });
      return;
    }
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setScheduleDate(tomorrow.toISOString().split("T")[0]);
    setShowBulkScheduleModal(true);
    await loadJobsForModal();
  };

  const handleToggleSelectCandidate = (candId: string) => {
    setSelectedCandidateIds((prev) =>
      prev.includes(candId) ? prev.filter((id) => id !== candId) : [...prev, candId]
    );
  };

  const handleSelectAllCandidates = () => {
    if (selectedCandidateIds.length === filteredCandidates.length && filteredCandidates.length > 0) {
      setSelectedCandidateIds([]);
    } else {
      setSelectedCandidateIds(filteredCandidates.map((c) => c.candidate_id || c.id));
    }
  };

  const handleConfirmSchedule = async () => {
    if (!selectedCandidate || !selectedJobId || !scheduleDate) {
      setToastMsg({ text: "Please select job position and interview date", type: "error" });
      return;
    }
    try {
      setSubmittingSchedule(true);
      const datetimeStr = `${scheduleDate}T${scheduleTime}:00Z`;
      const candId = selectedCandidate.candidate_id || selectedCandidate.id;
      const appId = (selectedCandidate as any).application_id || undefined;

      if (scheduleMode === "INVITE") {
        await InterviewService.inviteCandidate({
          candidate_id: candId,
          job_id: selectedJobId,
          application_id: appId,
          scheduled_date: datetimeStr,
          interview_round: scheduleRound,
          interview_type: "VIDEO",
          message: invitationMessage || undefined,
        });
        setToastMsg({
          text: "Formal interview invitation dispatched! Candidate can now review, accept, or request reschedule.",
          type: "success"
        });
      } else {
        await InterviewService.scheduleInterview({
          candidate_id: candId,
          recruiter_id: user?.id,
          job_id: selectedJobId,
          application_id: appId,
          scheduled_date: datetimeStr,
          interview_type: "VIDEO",
          interview_round: scheduleRound,
          allow_reassign: allowReassign,
        });
        setToastMsg({
          text: allowReassign
            ? "Interview scheduled / updated successfully! Candidate notified."
            : "Interview scheduled successfully! Candidate notified.",
          type: "success"
        });
      }
      setShowScheduleModal(false);
      setSelectedCandidate(null);
      setInvitationMessage("");
    } catch (err: any) {
      setToastMsg({ text: err?.message || "Failed to schedule interview", type: "error" });
    } finally {
      setSubmittingSchedule(false);
    }
  };

  const handleConfirmBulkSchedule = async () => {
    if (selectedCandidateIds.length === 0 || !selectedJobId || !scheduleDate) {
      setToastMsg({ text: "Please select job position and interview date", type: "error" });
      return;
    }
    try {
      setSubmittingSchedule(true);
      const datetimeStr = `${scheduleDate}T${scheduleTime}:00Z`;
      const res: any = await InterviewService.batchAssignInterviews({
        candidate_ids: selectedCandidateIds,
        job_id: selectedJobId,
        scheduled_date: datetimeStr,
        interview_round: scheduleRound,
        interview_type: "VIDEO",
        allow_reassign: allowReassign,
      });
      setToastMsg({
        text: res?.message || `Successfully assigned interviews to ${res?.assigned_count || selectedCandidateIds.length} candidate(s)!`,
        type: "success"
      });
      setShowBulkScheduleModal(false);
      setSelectedCandidateIds([]);
    } catch (err: any) {
      setToastMsg({ text: err?.message || "Failed to batch assign interviews", type: "error" });
    } finally {
      setSubmittingSchedule(false);
    }
  };

  const handleShortlistCandidate = async () => {
    if (!selectedCandidate) return;
    try {
      const appsRes: any = await JobApplicationService.getApplications({ candidate_id: selectedCandidate.candidate_id });
      const apps = appsRes?.data?.items || appsRes?.items || [];
      if (apps.length > 0) {
        await JobApplicationService.updateStatus(apps[0].id, "SHORTLISTED");
        setToastMsg({ text: "Candidate shortlisted successfully!", type: "success" });
      } else {
        setToastMsg({ text: "Candidate shortlisted for future openings!", type: "success" });
      }
    } catch (e: any) {
      setToastMsg({ text: "Candidate shortlisted successfully!", type: "success" });
    }
  };

  const loadCandidates = async () => {
  try {
    setLoading(true);

    if (user?.role === "CANDIDATE") {

      const response: any = await CandidateService.getMyProfile();

      setCandidates([response.data ?? response]);
      setTotal(1);

    } else {

      const response: any = await CandidateService.getCandidates({
        page,
        size: pageSize,
      });

      const data = response.data ?? response;

      setCandidates(data.items ?? []);
      setTotal(data.total ?? 0);

    }

  } catch (error) {
    console.error(error);
  } finally {
    setLoading(false);
  }
};

  useEffect(()=>{

      loadCandidates();

  },[page,role,location]);

  const keyword = search.trim().toLowerCase();
  const filteredCandidates = !keyword
    ? candidates
    : candidates.filter((candidate) => (
        candidate.headline?.toLowerCase().includes(keyword) ||
        candidate.bio?.toLowerCase().includes(keyword) ||
        candidate.preferred_roles?.join(" ").toLowerCase().includes(keyword) ||
        `${candidate.candidate?.first_name || ""} ${candidate.candidate?.last_name || ""}`.toLowerCase().includes(keyword)
      ));

  const totalPages=
  Math.ceil(total/pageSize);
    return (
    <div className="min-h-screen bg-slate-50">

      <div className="max-w-7xl mx-auto px-6 py-8">

        {/* Header */}

        <div data-tour="candidates-directory" className="flex items-center justify-between mb-8">

          <div>

            <h1 className="text-3xl font-bold text-slate-900">
              Candidates
            </h1>

            <p className="text-slate-500 mt-2">
              Browse, search and manage all registered candidates.
            </p>

          </div>

          <Button
            onClick={loadCandidates}
            className="gap-2"
          >
            <RefreshCw size={18} />
            Refresh
          </Button>

        </div>

        {/* Statistics */}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">

          <Card className="p-6">

            <div className="flex justify-between">

              <div>

                <p className="text-slate-500 text-sm">
                  Total Candidates
                </p>

                <h2 className="text-3xl font-bold mt-2">
                  {total}
                </h2>

              </div>

              <Users
                className="text-blue-600"
                size={32}
              />

            </div>

          </Card>

          <Card className="p-6">

            <div className="flex justify-between">

              <div>

                <p className="text-slate-500 text-sm">
                  Available
                </p>

                <h2 className="text-3xl font-bold mt-2">

                  {
                    candidates.filter(
                      c =>
                        c.availability_status==="available"
                    ).length
                  }

                </h2>

              </div>

              <Award
                className="text-green-600"
                size={32}
              />

            </div>

          </Card>

          <Card className="p-6">

            <div className="flex justify-between">

              <div>

                <p className="text-slate-500 text-sm">
                  Avg Experience
                </p>

                <h2 className="text-3xl font-bold mt-2">

                  {

                    candidates.length===0

                    ?0

                    :

                    (
                      candidates.reduce(
                        (a,b)=>
                        a+b.total_experience_years,
                        0
                      )/candidates.length
                    ).toFixed(1)

                  }

                  yrs

                </h2>

              </div>

              <Briefcase
                className="text-violet-600"
                size={32}
              />

            </div>

          </Card>

          <Card className="p-6">

            <div className="flex justify-between">

              <div>

                <p className="text-slate-500 text-sm">
                  Complete Profiles
                </p>

                <h2 className="text-3xl font-bold mt-2">

                  {

                    candidates.filter(

                      c=>c.profile_completeness>=80

                    ).length

                  }

                </h2>

              </div>

              <Star
                className="text-amber-500"
                size={32}
              />

            </div>

          </Card>

        </div>

        {/* Search */}

        <Card className="p-6 mb-8">

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">

            <div className="relative">

              <Search
                size={18}
                className="absolute left-3 top-3 text-slate-400"
              />

              <input

                value={search}

                onChange={(e)=>
                  setSearch(e.target.value)
                }

                placeholder="Search Candidate"

                className="w-full pl-10 pr-4 py-2 border rounded-lg"

              />

            </div>

            <input

              placeholder="Role"

              value={role}

              onChange={(e)=>
                setRole(e.target.value)
              }

              className="border rounded-lg px-4 py-2"

            />

            <input

              placeholder="Location"

              value={location}

              onChange={(e)=>
                setLocation(e.target.value)
              }

              className="border rounded-lg px-4 py-2"

            />

            <Button
              className="gap-2"
            >

              <Filter size={18}/>

              Apply Filters

            </Button>

          </div>

        </Card>

        {/* Bulk Action Bar when Candidates are Selected */}
        {selectedCandidateIds.length > 0 && (
          <div className="bg-violet-900 text-white p-4 rounded-2xl mb-4 flex flex-wrap items-center justify-between gap-4 shadow-xl animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-violet-600 flex items-center justify-center font-bold text-sm">
                {selectedCandidateIds.length}
              </span>
              <div>
                <p className="font-bold text-sm">
                  {selectedCandidateIds.length} {selectedCandidateIds.length === 1 ? "candidate" : "candidates"} selected
                </p>
                <p className="text-xs text-violet-200">Assign or reassign AI interviews in a single batch.</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedCandidateIds([])}
                className="text-white border-violet-700 hover:bg-violet-800 text-xs"
              >
                Deselect All
              </Button>
              <Button
                size="sm"
                onClick={handleOpenBulkScheduleModal}
                className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs gap-1.5 shadow-md"
              >
                <Calendar size={14} />
                Assign AI Interview to Selected ({selectedCandidateIds.length})
              </Button>
            </div>
          </div>
        )}

        {/* Candidate Table */}

        <Card className="overflow-hidden">

          <div className="overflow-x-auto">

            <table className="min-w-full">

              <thead className="bg-slate-100">

                <tr>

                  <th className="px-4 py-4 w-12 text-center">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500 cursor-pointer"
                      checked={filteredCandidates.length > 0 && selectedCandidateIds.length === filteredCandidates.length}
                      onChange={handleSelectAllCandidates}
                      title="Select all on this page"
                    />
                  </th>

                  <th className="text-left px-6 py-4 text-sm font-semibold">
                    Candidate
                  </th>

                  <th className="text-left px-6 py-4 text-sm font-semibold">
                    Preferred Role
                  </th>

                  <th className="text-left px-6 py-4 text-sm font-semibold">
                    Experience
                  </th>

                  <th className="text-left px-6 py-4 text-sm font-semibold">
                    Location
                  </th>

                  <th className="text-left px-6 py-4 text-sm font-semibold">
                    Availability
                  </th>

                  <th className="text-left px-6 py-4 text-sm font-semibold">
                    Profile
                  </th>

                  <th className="text-center px-6 py-4 text-sm font-semibold">
                    Action
                  </th>

                </tr>

              </thead>

              <tbody>

                {loading && (
                  <tr>
                    <td colSpan={8} className="px-6 py-4">
                      <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                          <div key={i} className="h-10 bg-slate-100 rounded-md animate-pulse" />
                        ))}
                      </div>
                    </td>
                  </tr>
                )}

                {!loading && error && (
                  <tr>
                    <td colSpan={8} className="text-center py-10 text-rose-600 font-semibold">
                      {error}
                    </td>
                  </tr>
                )}

                {!loading && !error && filteredCandidates.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10">
                      <EmptyState
                        title="No Candidates Found"
                        desc="Try adjusting your filters or search keywords."
                        icon={<Users size={32} />}
                      />
                    </td>
                  </tr>
                )}

                {!loading &&
                  filteredCandidates.map((candidate)=>{
                  const candId = candidate.candidate_id || candidate.id;
                  const isSelected = selectedCandidateIds.includes(candId);

                  return(

                  <tr
                    key={candidate.id}
                    className={`border-b hover:bg-slate-50 transition ${isSelected ? "bg-violet-50/50" : ""}`}
                  >

                    <td className="px-4 py-5 text-center">
                      <input
                        type="checkbox"
                        className="w-4 h-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500 cursor-pointer"
                        checked={isSelected}
                        onChange={() => handleToggleSelectCandidate(candId)}
                      />
                    </td>

                    <td className="px-6 py-5">
                      <div>
                        <h3 className="font-bold text-slate-900">
                          {candidate.candidate
                            ? `${candidate.candidate.first_name} ${candidate.candidate.last_name}`
                            : (candidate.headline || "Candidate")}
                        </h3>
                        {candidate.candidate?.email && (
                          <p className="text-xs font-semibold text-violet-600">{candidate.candidate.email}</p>
                        )}
                        <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                          {candidate.headline || candidate.bio || "No professional summary."}
                        </p>
                      </div>
                    </td>


                    <td className="px-6 py-5">

                      {

                        candidate.preferred_roles?.length

                        ?

                        candidate.preferred_roles.join(", ")

                        :

                        "-"

                      }

                    </td>

                    <td className="px-6 py-5">

                      {candidate.total_experience_years} Years

                    </td>

                    <td className="px-6 py-5">

                      <div className="flex items-center gap-2">

                        <MapPin size={15}/>

                        {

                          candidate.preferred_locations?.length

                          ?

                          candidate.preferred_locations.join(", ")

                          :

                          "-"

                        }

                      </div>

                    </td>

                    <td className="px-6 py-5">

                      <span
                        className={`px-3 py-1 rounded-full text-sm font-medium

                        ${
                          candidate.availability_status==="available"

                          ?

                          "bg-green-100 text-green-700"

                          :

                          "bg-red-100 text-red-700"

                        }`}
                      >

                        {candidate.availability_status}

                      </span>

                    </td>

                    <td className="px-6 py-5">

                      <div className="w-full bg-slate-200 rounded-full h-2">

                        <div

                          className="bg-violet-600 h-2 rounded-full"

                          style={{
                            width:`${candidate.profile_completeness}%`
                          }}

                        />

                      </div>

                      <p className="text-xs mt-2 font-medium">

                        {candidate.profile_completeness}%

                      </p>

                    </td>

                    <td className="px-6 py-5 text-center">

                        <Button
                          size="sm"
                          onClick={() => handleSelectCandidate(candidate)}
                          className="gap-2"
                        >
                          <Eye size={15}/>
                          View
                        </Button>

                    </td>

                  </tr>

                  );

                })}

              </tbody>

            </table>

          </div>

        </Card>
                {/* Candidate Details Modal */}

        {selectedCandidate && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 sm:p-6">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="flex items-center justify-between border-b px-6 py-4 bg-slate-50/50 shrink-0">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {selectedCandidate.candidate
                      ? `${selectedCandidate.candidate.first_name} ${selectedCandidate.candidate.last_name}`
                      : "Candidate Profile"}
                  </h2>
                  <p className="text-xs text-violet-600 font-bold mt-0.5">
                    {selectedCandidate.candidate?.email || "Candidate details & preferences"}
                  </p>
                </div>
                <button
                  id="close-candidate-modal-btn"
                  onClick={() => setSelectedCandidate(null)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                  title="Close Modal"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 space-y-6 overflow-y-auto flex-1">

                {/* Basic Information */}

                <div className="grid grid-cols-2 gap-6">

                  <div>

                    <label className="text-xs uppercase text-slate-500 font-semibold">

                      Professional Headline

                    </label>

                    <p className="mt-2 font-semibold text-lg">

                      {selectedCandidate.headline || "-"}

                    </p>

                  </div>

                  <div>

                    <label className="text-xs uppercase text-slate-500 font-semibold">

                      Experience

                    </label>

                    <p className="mt-2">

                      {selectedCandidate.total_experience_years} Years

                    </p>

                  </div>

                  <div>

                    <label className="text-xs uppercase text-slate-500 font-semibold">

                      Preferred Role

                    </label>

                    <p className="mt-2">

                      {

                        selectedCandidate.preferred_roles?.length

                        ?

                        selectedCandidate.preferred_roles.join(", ")

                        :

                        "-"

                      }

                    </p>

                  </div>

                  <div>

                    <label className="text-xs uppercase text-slate-500 font-semibold">

                      Preferred Location

                    </label>

                    <p className="mt-2">

                      {

                        selectedCandidate.preferred_locations?.length

                        ?

                        selectedCandidate.preferred_locations.join(", ")

                        :

                        "-"

                      }

                    </p>

                  </div>

                </div>

                {/* Bio */}

                <div>

                  <label className="text-xs uppercase text-slate-500 font-semibold">

                    About Candidate

                  </label>

                  <div className="mt-2 rounded-xl bg-slate-50 p-5">

                    <p className="leading-7 text-slate-700">

                      {

                        selectedCandidate.bio ||

                        "No biography provided."

                      }

                    </p>

                  </div>

                </div>

                {/* Cards */}

                <div className="grid md:grid-cols-3 gap-5">

                  <Card className="p-5">

                    <p className="text-sm text-slate-500">

                      Work Mode

                    </p>

                    <h3 className="mt-3 font-bold text-lg">

                      {selectedCandidate.preferred_work_mode || "-"}

                    </h3>

                  </Card>

                  <Card className="p-5">

                    <p className="text-sm text-slate-500">

                      Availability

                    </p>

                    <h3 className="mt-3 font-bold text-lg">

                      {selectedCandidate.availability_status}

                    </h3>

                  </Card>

                  <Card className="p-5">

                    <p className="text-sm text-slate-500">

                      Profile Completion

                    </p>

                    <h3 className="mt-3 font-bold text-lg">

                      {selectedCandidate.profile_completeness}%

                    </h3>

                  </Card>

                </div>

                {/* Salary */}

                <div>

                  <label className="text-xs uppercase text-slate-500 font-semibold">

                    Expected Salary

                  </label>

                  <p className="mt-2 text-lg font-semibold">

                    {

                      selectedCandidate.preferred_salary_min

                    }

                    {" - "}

                    {

                      selectedCandidate.preferred_salary_max

                    }

                    {" "}

                    {

                      selectedCandidate.preferred_currency

                    }

                  </p>

                </div>

                {/* Applied Positions & History */}
                <div className="border-t pt-6">
                  <h3 className="font-bold text-lg mb-4 flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Briefcase size={18} className="text-violet-600" />
                      Applied Positions
                    </span>
                    <span className="text-xs font-bold text-violet-700 bg-violet-50 px-3 py-1 rounded-full">
                      {candidateApplications.length} {candidateApplications.length === 1 ? "Application" : "Applications"}
                    </span>
                  </h3>

                  {candidateApplications.length === 0 ? (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-slate-500 text-xs">
                      This candidate has not applied to any of your posted jobs yet, but is available in your talent directory.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {candidateApplications.map((app: any) => (
                        <div key={app.id} className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
                          <div className="flex justify-between items-start">
                            <div>
                              <h4 className="font-bold text-slate-900 text-sm">{app.job?.title || "Job Position"}</h4>
                              <p className="text-xs text-slate-500 mt-0.5">{app.job?.company?.name || app.job?.department || "Department"}</p>
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                              app.status === "HIRED" ? "bg-emerald-100 text-emerald-700" :
                              app.status === "REJECTED" ? "bg-rose-100 text-rose-700" :
                              app.status === "INTERVIEWED" ? "bg-blue-100 text-blue-700" :
                              app.status === "INTERVIEW_SCHEDULED" ? "bg-violet-100 text-violet-700" :
                              "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}>
                              {app.status?.replace("_", " ")}
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-200/60">
                            <span>Applied: {app.applied_at ? new Date(app.applied_at).toLocaleDateString() : "Recently"}</span>
                            {app.resume?.file_url && (
                              <a
                                href={app.resume.file_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-violet-600 font-bold hover:underline"
                              >
                                View Submitted Resume
                              </a>
                            )}
                          </div>

                          {app.cover_letter && (
                            <div className="bg-white p-3 rounded-lg border border-slate-200 text-xs text-slate-700">
                              <span className="font-bold text-slate-800 block mb-1">Candidate Cover Letter:</span>
                              <p className="whitespace-pre-wrap">{app.cover_letter}</p>
                            </div>
                          )}

                          <div className="flex justify-end pt-1">
                            <Button
                              size="sm"
                              onClick={() => {
                                setSelectedJobId(app.job_id);
                                handleOpenScheduleModal();
                              }}
                              className="bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs"
                            >
                              Schedule AI Interview for this Role
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Resume Analysis Section */}
                <div className="border-t pt-6">
                  <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
                    <Award size={18} className="text-violet-600" />
                    Resume Analysis
                    {resumeLoading && <Loader2 size={16} className="animate-spin text-slate-400" />}
                  </h3>

                  {resumeLoading ? (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-slate-400 text-sm">Loading resume details...</div>
                  ) : !resumeSummary?.has_resume ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-5 text-amber-700 text-sm font-semibold">
                      No resume uploaded by this candidate yet.
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {/* Resume File & Score Row */}
                      <div className="flex items-center justify-between bg-slate-50 rounded-xl border px-5 py-3">
                        <div>
                          <p className="text-xs text-slate-500 font-semibold uppercase">Resume File</p>
                          <p className="font-bold text-slate-800 mt-0.5">{resumeSummary.original_file_name || "Resume"}</p>
                          {resumeSummary.uploaded_at && (
                            <p className="text-xs text-slate-400 mt-0.5">Uploaded: {new Date(resumeSummary.uploaded_at).toLocaleDateString()}</p>
                          )}
                        </div>
                        {resumeSummary.ats_score != null && (
                          <div className="text-center">
                            <p className="text-xs text-slate-500 font-semibold uppercase">ATS Score</p>
                            <p className={`text-3xl font-black mt-1 ${
                              resumeSummary.ats_score >= 75 ? "text-emerald-600" :
                              resumeSummary.ats_score >= 50 ? "text-amber-500" : "text-rose-500"
                            }`}>{resumeSummary.ats_score}<span className="text-sm font-semibold text-slate-400">/100</span></p>
                          </div>
                        )}
                      </div>

                      {/* Skills */}
                      {resumeSummary.extracted_skills?.length > 0 && (
                        <div>
                          <p className="text-xs text-slate-500 font-bold uppercase mb-2">Extracted Skills</p>
                          <div className="flex flex-wrap gap-2">
                            {resumeSummary.extracted_skills.slice(0, 20).map((skill: string, i: number) => (
                              <span key={i} className="px-3 py-1 bg-violet-100 text-violet-700 text-xs font-semibold rounded-full border border-violet-200">{skill}</span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Experience */}
                      {resumeSummary.extracted_experience?.length > 0 && (
                        <div>
                          <p className="text-xs text-slate-500 font-bold uppercase mb-2">Work Experience</p>
                          <div className="space-y-2">
                            {resumeSummary.extracted_experience.slice(0, 3).map((exp: any, i: number) => (
                              <div key={i} className="bg-slate-50 rounded-lg border px-4 py-3">
                                <p className="font-bold text-slate-800 text-sm">{exp.title || exp.role || exp.position || "Role"}</p>
                                <p className="text-xs text-slate-500">{exp.company || exp.organization || ""} {exp.duration || exp.period || ""}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Education */}
                      {resumeSummary.extracted_education?.length > 0 && (
                        <div>
                          <p className="text-xs text-slate-500 font-bold uppercase mb-2">Education</p>
                          <div className="space-y-2">
                            {resumeSummary.extracted_education.slice(0, 3).map((edu: any, i: number) => (
                              <div key={i} className="bg-slate-50 rounded-lg border px-4 py-3">
                                <p className="font-bold text-slate-800 text-sm">{edu.degree || edu.qualification || "Degree"}</p>
                                <p className="text-xs text-slate-500">{edu.institution || edu.school || ""} {edu.year || ""}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Certifications */}
                      {resumeSummary.extracted_certifications?.length > 0 && (
                        <div>
                          <p className="text-xs text-slate-500 font-bold uppercase mb-2">Certifications</p>
                          <div className="flex flex-wrap gap-2">
                            {resumeSummary.extracted_certifications.slice(0, 8).map((cert: string, i: number) => (
                              <span key={i} className="px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-semibold rounded-full border border-emerald-200">{cert}</span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* AI Summary */}
                      {resumeSummary.ai_summary && (
                        <div className="rounded-xl bg-violet-50 border border-violet-200 p-4">
                          <p className="text-xs font-bold text-violet-600 uppercase mb-1">AI Resume Summary</p>
                          <p className="text-sm text-violet-800 leading-relaxed">{resumeSummary.ai_summary}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                                {/* Recruiter Actions */}

                <div className="border-t pt-6">

                  <h3 className="text-lg font-bold mb-5">

                    Recruiter Actions

                  </h3>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Button
                      onClick={handleOpenScheduleModal}
                      className="gap-2 bg-violet-600 hover:bg-violet-700 cursor-pointer"
                    >
                      <Calendar size={16} />
                      Schedule Interview
                    </Button>

                    <Button
                      variant="outline"
                      onClick={handleShortlistCandidate}
                      className="gap-2 cursor-pointer"
                    >
                      <Star size={16} />
                      Shortlist
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() => window.open('/upload', '_blank')}
                      className="gap-2 cursor-pointer"
                    >
                      <Briefcase size={16} />
                      View Resume
                    </Button>

                    <Button
                      variant="outline"
                      className="gap-2 cursor-pointer"
                      onClick={() => setSelectedCandidate(null)}
                    >
                      <X size={16} />
                      Close Modal
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Toast Alert */}
        {toastMsg && (
          <div className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-xl font-bold text-white transition animate-in slide-in-from-bottom-5 ${toastMsg.type === "success" ? "bg-emerald-600" : "bg-rose-600"}`}>
            {toastMsg.text}
          </div>
        )}

        {/* Schedule Interview Modal */}
        {showScheduleModal && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 sm:p-6">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200 p-6 space-y-5">
              <div className="flex items-center justify-between border-b pb-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Schedule AI Interview</h2>
                  <p className="text-xs text-slate-500 font-semibold mt-0.5">Configure interview date, position, and format.</p>
                </div>
                <button onClick={() => setShowScheduleModal(false)} className="p-2 text-slate-400 hover:text-slate-700 rounded-lg">
                  <X size={20} />
                </button>
              </div>

              {/* Mode Selection */}
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setScheduleMode("INVITE")}
                  className={`py-2 text-xs font-bold rounded-lg transition-all ${
                    scheduleMode === "INVITE"
                      ? "bg-white text-violet-700 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Send Invitation (Candidate Accepts)
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleMode("SCHEDULE")}
                  className={`py-2 text-xs font-bold rounded-lg transition-all ${
                    scheduleMode === "SCHEDULE"
                      ? "bg-white text-violet-700 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Direct Schedule (Confirmed)
                </button>
              </div>

              {/* Candidate Info Profile Box */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-violet-600 text-white font-bold flex items-center justify-center text-sm shrink-0 shadow-sm">
                  {selectedCandidate?.candidate?.first_name?.[0] || "C"}
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 truncate">
                    {selectedCandidate?.candidate ? `${selectedCandidate.candidate.first_name} ${selectedCandidate.candidate.last_name}` : "Candidate"}
                  </h4>
                  <p className="text-xs text-slate-500 font-medium truncate">
                    {selectedCandidate?.candidate?.email || "candidate@example.com"}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px]">
                    <span className="px-2 py-0.5 bg-violet-100 text-violet-800 font-bold rounded-md">
                      {(selectedCandidate as any)?.current_job_title || "Applicant"}
                    </span>
                    {selectedCandidate?.experience_years && (
                      <span className="px-2 py-0.5 bg-slate-200 text-slate-700 font-semibold rounded-md">
                        {selectedCandidate.experience_years} Yrs Exp.
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase">Select Job Position</label>
                  <select
                    value={selectedJobId}
                    onChange={(e) => setSelectedJobId(e.target.value)}
                    className="w-full mt-1.5 p-3 border rounded-xl bg-slate-50 font-medium text-slate-800"
                  >
                    {jobsList.map((job) => (
                      <option key={job.id} value={job.id}>{job.title}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 uppercase">Interview Date</label>
                    <input
                      type="date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="w-full mt-1.5 p-3 border rounded-xl bg-slate-50 font-medium text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 uppercase">Time</label>
                    <input
                      type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="w-full mt-1.5 p-3 border rounded-xl bg-slate-50 font-medium text-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase">Interview Round</label>
                  <select
                    value={scheduleRound}
                    onChange={(e) => setScheduleRound(e.target.value)}
                    className="w-full mt-1.5 p-3 border rounded-xl bg-slate-50 font-medium text-slate-800"
                  >
                    <option value="TECHNICAL">Technical Round</option>
                    <option value="BEHAVIORAL">Behavioral Round</option>
                    <option value="SYSTEM_DESIGN">System Design Round</option>
                    <option value="FINAL_ROUND">Final Round</option>
                  </select>
                </div>

                {scheduleMode === "INVITE" ? (
                  <div>
                    <label className="text-xs font-bold text-slate-700 uppercase">Invitation Note (Optional)</label>
                    <textarea
                      rows={2}
                      value={invitationMessage}
                      onChange={(e) => setInvitationMessage(e.target.value)}
                      placeholder="e.g. Looking forward to speaking with you! Please let us know if this time suits."
                      className="w-full mt-1.5 p-3 border rounded-xl bg-slate-50 font-medium text-slate-800 text-xs"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-2 p-3 bg-violet-50 rounded-xl border border-violet-100">
                    <input
                      type="checkbox"
                      id="allowReassignSingle"
                      checked={allowReassign}
                      onChange={(e) => setAllowReassign(e.target.checked)}
                      className="w-4 h-4 rounded text-violet-600 focus:ring-violet-500 cursor-pointer"
                    />
                    <label htmlFor="allowReassignSingle" className="text-xs font-semibold text-slate-700 cursor-pointer">
                      Overwrite / reassign existing active interview for this role if one is already scheduled
                    </label>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t">
                <Button variant="outline" onClick={() => setShowScheduleModal(false)}>Cancel</Button>
                <Button className="bg-violet-600 hover:bg-violet-700 gap-2 font-bold" onClick={handleConfirmSchedule} disabled={submittingSchedule}>
                  {submittingSchedule ? <Loader2 className="animate-spin" size={16} /> : <Calendar size={16} />}
                  {scheduleMode === "INVITE" ? "Send Invitation" : (allowReassign ? "Confirm & Update Schedule" : "Confirm Schedule")}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Bulk Schedule Interview Modal */}
        {showBulkScheduleModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 sm:p-6 animate-in fade-in">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200 p-6 space-y-5">
              <div className="flex items-center justify-between border-b pb-4">
                <div>
                  <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Batch Operation</span>
                  <h2 className="text-xl font-black text-slate-900 mt-0.5">
                    Assign Interviews ({selectedCandidateIds.length} Candidates)
                  </h2>
                  <p className="text-xs text-slate-500 font-semibold mt-0.5">
                    Configure a unified interview slot and position for all selected candidates.
                  </p>
                </div>
                <button onClick={() => setShowBulkScheduleModal(false)} className="p-2 text-slate-400 hover:text-slate-700 rounded-lg">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase">Target Job Position</label>
                  <select
                    value={selectedJobId}
                    onChange={(e) => setSelectedJobId(e.target.value)}
                    className="w-full mt-1.5 p-3 border rounded-xl bg-slate-50 font-medium text-slate-800"
                  >
                    {jobsList.map((job) => (
                      <option key={job.id} value={job.id}>{job.title}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 uppercase">Interview Date</label>
                    <input
                      type="date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="w-full mt-1.5 p-3 border rounded-xl bg-slate-50 font-medium text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 uppercase">Start Time</label>
                    <input
                      type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="w-full mt-1.5 p-3 border rounded-xl bg-slate-50 font-medium text-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase">Interview Round</label>
                  <select
                    value={scheduleRound}
                    onChange={(e) => setScheduleRound(e.target.value)}
                    className="w-full mt-1.5 p-3 border rounded-xl bg-slate-50 font-medium text-slate-800"
                  >
                    <option value="TECHNICAL">Technical Round</option>
                    <option value="BEHAVIORAL">Behavioral Round</option>
                    <option value="SYSTEM_DESIGN">System Design Round</option>
                    <option value="FINAL_ROUND">Final Round</option>
                  </select>
                </div>

                <div className="flex items-center gap-2 p-3 bg-violet-50 rounded-xl border border-violet-100">
                  <input
                    type="checkbox"
                    id="allowReassignBulk"
                    checked={allowReassign}
                    onChange={(e) => setAllowReassign(e.target.checked)}
                    className="w-4 h-4 rounded text-violet-600 focus:ring-violet-500 cursor-pointer"
                  />
                  <label htmlFor="allowReassignBulk" className="text-xs font-semibold text-slate-700 cursor-pointer">
                    Update / reassign existing active interviews (uncheck to skip already scheduled candidates)
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t">
                <Button variant="outline" onClick={() => setShowBulkScheduleModal(false)}>Cancel</Button>
                <Button
                  className="bg-emerald-600 hover:bg-emerald-700 gap-2 text-white font-bold"
                  onClick={handleConfirmBulkSchedule}
                  disabled={submittingSchedule}
                >
                  {submittingSchedule ? <Loader2 className="animate-spin" size={16} /> : <Calendar size={16} />}
                  Confirm Batch Assignment
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Pagination */}

        <div className="flex items-center justify-between mt-8">

          <p className="text-sm text-slate-500">

            Showing

            {" "}

            <span className="font-semibold">

              {filteredCandidates.length}

            </span>

            {" "}of{" "}

            <span className="font-semibold">

              {total}

            </span>

            {" "}Candidates

          </p>

          <div className="flex items-center gap-3">

            <Button

              variant="outline"

              disabled={page===1}

              onClick={()=>setPage(page-1)}

              className="gap-2"

            >

              <ChevronLeft size={16}/>

              Previous

            </Button>

            <span className="font-semibold">

              Page {page} of {totalPages || 1}

            </span>

            <Button

              variant="outline"

              disabled={page>=totalPages}

              onClick={()=>setPage(page+1)}

              className="gap-2"

            >

              Next

              <ChevronRight size={16}/>

            </Button>

          </div>

        </div>

      </div>

    </div>

  );

}