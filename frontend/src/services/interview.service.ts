import { api } from "./api";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api/v1";

export const InterviewService = {
  getCandidateInterviews: async (candidateId: string) => {
    return api.get(`/interview/candidate/${candidateId}`);
  },

  getRecruiterInterviews: async (recruiterId: string) => {
    return api.get(`/interview/recruiter/${recruiterId}`);
  },

  getInterviewDetails: async (interviewId: string) => {
    return api.get(`/interview/${interviewId}`);
  },

  startInterviewSession: async (interviewId: string) => {
    return api.post(`/interview/${interviewId}/start`);
  },

  completeInterviewSession: async (interviewId: string) => {
    return api.post(`/interview/${interviewId}/complete`);
  },

  getInterviewTranscript: async (interviewId: string) => {
    return api.get(`/interview/${interviewId}/transcript`);
  },

  getInterviewEvaluation: async (interviewId: string) => {
    return api.get(`/interview/${interviewId}/evaluation`);
  },

  scheduleInterview: async (data: any) => {
    return api.post("/interview/", data);
  },

  batchAssignInterviews: async (data: {
    candidate_ids: string[];
    job_id: string;
    scheduled_date: string;
    interview_round?: string;
    interview_type?: string;
    allow_reassign?: boolean;
  }) => {
    return api.post("/interview/batch-assign", data);
  },

  reassignInterview: async (interviewId: string, data: {
    scheduled_date: string;
    interview_round?: string;
    interview_type?: string;
    interviewer_name?: string;
    notes?: string;
  }) => {
    return api.post(`/interview/${interviewId}/reassign`, data);
  },

  logEvent: async (interviewId: string, eventData: {
    event_type: string;
    severity?: string;
    duration?: number;
    description?: string;
    metadata?: any;
    occurred_at?: string;
  }) => {
    return api.post(`/interview/${interviewId}/events`, eventData);
  },

  getInterviewEvents: async (interviewId: string) => {
    return api.get(`/interview/${interviewId}/events`);
  },

  getWebSocketUrl: (interviewId: string, token: string) => {
    let wsBase = API_URL.replace(/^http/, "ws");
    return `${wsBase}/interview/ws/${interviewId}?token=${encodeURIComponent(token)}`;
  }
};
