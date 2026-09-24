import { api } from "./api";

export const CandidateService = {
  getCandidates: async (params?: {
    roles?: string;
    locations?: string;
    work_mode?: string;
    min_experience?: number;
    max_experience?: number;
    availability_status?: string;
    page?: number;
    size?: number;
  }) => {

    const query = new URLSearchParams();

    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
          query.append(key, String(value));
        }
      });
    }

    return api.get(
      `/candidate-profiles/search?${query.toString()}`
    );
  },

  getCandidateById: async (candidateId: string) => {
    return api.get(
      `/candidate-profiles/${candidateId}`
    );
  },

  getMyProfile: async () => {
    return api.get(
      "/candidate-profiles/me"
    );
  },

  updateMyProfile: async (data: any) => {
    return api.put(
      "/candidate-profiles/me",
      data
    );
  },

  createProfile: async (data: any) => {
    return api.post(
      "/candidate-profiles",
      data
    );
  },

  syncResume: async () => {
    return api.post(
      "/candidate-profiles/sync-resume",
      {}
    );
  },

  getResumeSummary: async (candidateId: string) => {
    return api.get(`/candidate-profiles/${candidateId}/resume-summary`);
  }
};