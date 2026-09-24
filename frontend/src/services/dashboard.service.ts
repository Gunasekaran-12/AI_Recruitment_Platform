import { api } from "./api";

export const DashboardService = {
  getCandidateDashboard: async (userId: string) => {
    try {
      const [profileRes, appsRes, interviewsRes, recsRes, resumesRes] = await Promise.all([
        api.get("/candidate-profiles/me").catch(() => null) as Promise<any>,
        api.get("/job-applications/applications/me?page=1&size=10").catch(() => ({ items: [], total: 0 })) as Promise<any>,
        userId ? (api.get(`/interview/candidate/${userId}`).catch(() => []) as Promise<any>) : Promise.resolve([]),
        api.get("/jobs/recommendations?limit=5").catch(() => []) as Promise<any>,
        api.get("/resumes?page=1&size=10").catch(() => ({ items: [], total: 0 })) as Promise<any>,
      ]);

      const applications = appsRes?.items || [];
      const totalApplications = appsRes?.total || applications.length;

      // Group applications by status
      const statusCounts: Record<string, number> = {};
      applications.forEach((app: any) => {
        const st = app.status || "APPLIED";
        statusCounts[st] = (statusCounts[st] || 0) + 1;
      });

      // Latest resume score / ATS score
      const resumes = resumesRes?.items || [];
      const primaryResume = resumes.find((r: any) => r.is_default) || resumes[0];
      const resumeScore = primaryResume?.parsing_score || primaryResume?.overall_score || 0;

      // Recommendations & AI match scores
      const recommendedJobs = Array.isArray(recsRes) ? recsRes : (recsRes?.items || []);

      return {
        profileCompleteness: profileRes?.profile_completeness || 0,
        availabilityStatus: profileRes?.availability_status || "available",
        resumeScore,
        totalApplications,
        statusCounts,
        applications,
        interviews: Array.isArray(interviewsRes) ? interviewsRes : [],
        recommendedJobs,
      };
    } catch (error) {
      console.error("Candidate dashboard error:", error);
      return {
        profileCompleteness: 0,
        availabilityStatus: "available",
        resumeScore: 0,
        totalApplications: 0,
        statusCounts: {},
        applications: [],
        interviews: [],
        recommendedJobs: [],
      };
    }
  },

  getDashboard: async () => {
    // General fallback or recruiter dashboard fetch
    try {
      const [analyticsRes, jobsRes] = await Promise.all([
        api.get("/analytics/summary").catch(() => ({})) as Promise<any>,
        api.get("/jobs?page=1&size=5").catch(() => ({ items: [] })) as Promise<any>,
      ]);

      const analytics = analyticsRes as any;
      const jobsData = jobsRes as any;

      return {
        stats: {
          applications: analytics?.total_applications || 0,
          activeJobs: analytics?.active_jobs || 0,
          interviewsToday: analytics?.interviews_today || 0,
          averageHireDays: analytics?.average_hire_days || 0,
        },
        jobs: (jobsData.items || []).map((j: any) => ({
          id: j.id,
          title: j.title,
          status: j.status,
          applicants: j.applicants_count || 0,
          company: j.company?.name || "Company",
          dept: j.department || "General",
        })),
        interviews: [],
        activities: [],
        topCandidates: [],
        pipeline: analytics?.hiring_funnel || [],
      };
    } catch (error) {
      console.error("Dashboard error:", error);
      throw error;
    }
  },

  getRecruiterDashboard: async (userId: string) => {
    try {
      const [recruiterAnalyticsRes, myJobsRes] = await Promise.all([
        api.get("/analytics/recruiter").catch(() => null) as Promise<any>,
        userId
          ? (api.get(`/jobs?recruiter_id=${userId}&page=1&size=10`).catch(() => ({ items: [] })) as Promise<any>)
          : Promise.resolve({ items: [] }),
      ]);

      const analytics = recruiterAnalyticsRes?.data || recruiterAnalyticsRes || {};
      const myJobs = myJobsRes?.items || myJobsRes?.data?.items || [];

      return {
        stats: {
          applications: analytics.total_applications ?? analytics.applications_received ?? 0,
          activeJobs: analytics.active_jobs ?? analytics.published_jobs ?? 0,
          totalJobs: analytics.total_jobs ?? 0,
          totalCandidates: analytics.total_candidates ?? 0,
          interviewsToday: analytics.interviews_today ?? 0,
          averageHireDays: analytics.average_hire_days ?? 0,
        },
        jobs: myJobs.map((j: any) => ({
          id: j.id,
          title: j.title,
          status: j.status,
          applicants: j.applications_count || 0,
          company: j.company?.name || "Company",
          location: j.location,
          work_mode: j.work_mode,
        })),
        pipeline: analytics.hiring_funnel || [],
        recentApplications: analytics.recent_applications || [],
        recentCandidates: analytics.recent_candidates || [],
        recentJobs: analytics.top_performing_jobs || [],
        monthlyStatistics: analytics.monthly_statistics || [],
      };
    } catch (error) {
      console.error("Recruiter dashboard fetch error:", error);
      return {
        stats: {
          applications: 0,
          activeJobs: 0,
          totalJobs: 0,
          totalCandidates: 0,
          interviewsToday: 0,
          averageHireDays: 0,
        },
        jobs: [],
        pipeline: [],
        recentApplications: [],
        recentCandidates: [],
        recentJobs: [],
        monthlyStatistics: [],
      };
    }
  },

  getAdminDashboard: async () => {
    try {
      const res: any = await api.get("/analytics/admin");
      const data = res?.data || res || {};
      return {
        totalUsers: data.total_users ?? 0,
        candidates: data.candidates ?? 0,
        recruiters: data.recruiters ?? 0,
        admins: data.admins ?? 0,
        suspendedUsers: data.suspended_users ?? 0,
        companies: data.companies ?? 0,
        jobs: data.jobs ?? 0,
        publishedJobs: data.published_jobs ?? 0,
        applications: data.applications ?? 0,
        pendingApplications: data.pending_applications ?? 0,
        hiredCandidates: data.hired_candidates ?? 0,
        rejectedCandidates: data.rejected_candidates ?? 0,
        interviews: data.interviews ?? 0,
        completedInterviews: data.completed_interviews ?? 0,
        scheduledInterviews: data.scheduled_interviews ?? 0,
        resumeUploads: data.resume_uploads ?? 0,
        aiEvaluationsCount: data.ai_evaluations_count ?? 0,
        averageInterviewScore: data.average_interview_score ?? 0,
        recentUsers: data.recent_users || [],
        recentJobs: data.recent_jobs || [],
        recentApplications: data.recent_applications || [],
      };
    } catch (error) {
      console.error("Admin dashboard fetch error:", error);
      throw error;
    }
  },
};