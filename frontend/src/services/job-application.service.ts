import { api } from "./api";

export const JobApplicationService = {
  applyJob: async (data: {
    job_id: string;
    cover_letter?: string;
    resume_id?: string;
  }) => {
    return api.post("/job-applications", data);
  },

  getMyApplications: async (params?: {
    page?: number;
    size?: number;
    status?: string;
    sort?: string;
    order?: string;
  }) => {
    const query = new URLSearchParams();
    if (params) {
      if (params.page !== undefined) query.append("page", String(params.page));
      if (params.size !== undefined) query.append("size", String(params.size));
      if (params.status) query.append("status", params.status);
      if (params.sort) query.append("sort", params.sort);
      if (params.order) query.append("order", params.order);
    }
    const qStr = query.toString();
    return api.get(`/job-applications/me${qStr ? `?${qStr}` : ""}`);
  },

  getApplicationDetails: async (applicationId: string) => {
    return api.get(`/job-applications/${applicationId}`);
  },

  withdrawApplication: async (applicationId: string) => {
    return api.patch(`/job-applications/${applicationId}/status`, {
      status: "WITHDRAWN",
    });
  },

  hireCandidate: async (applicationId: string, recruiterNotes?: string) => {
    return api.post(`/job-applications/${applicationId}/hire`, {
      recruiter_notes: recruiterNotes,
    });
  },

  rejectCandidate: async (applicationId: string, recruiterNotes?: string, rejectionReason?: string) => {
    return api.post(`/job-applications/${applicationId}/reject`, {
      recruiter_notes: recruiterNotes,
      rejection_reason: rejectionReason,
    });
  },

  updateApplicationStatus: async (applicationId: string, status: string, recruiterNotes?: string, rejectionReason?: string) => {
    return api.patch(`/job-applications/${applicationId}/status`, {
      status,
      recruiter_notes: recruiterNotes,
      rejection_reason: rejectionReason,
    });
  },

  getJobApplications: async (jobId: string, page = 1, size = 10) => {
    return api.get(`/job-applications/job/${jobId}?page=${page}&size=${size}`);
  },

  getApplications: async (params?: Record<string, any>) => {
    const query = new URLSearchParams(params || {}).toString();
    return api.get(`/job-applications${query ? `?${query}` : ""}`);
  },

  updateStatus: async (applicationId: string, status: string, recruiterNotes?: string, rejectionReason?: string) => {
    return api.patch(`/job-applications/${applicationId}/status`, {
      status,
      recruiter_notes: recruiterNotes,
      rejection_reason: rejectionReason,
    });
  },
};