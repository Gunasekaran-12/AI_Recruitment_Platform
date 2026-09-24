import { api } from "./api";
import type { User } from "@/types";

export const ProfileService = {
  getProfile: async (): Promise<User> => {
    return api.get("/auth/me");
  },

  getCandidateProfile: async (): Promise<any> => {
    return api.get("/candidate-profiles/me");
  },
  
  updateCandidateProfile: async (data: any): Promise<any> => {
    return api.put("/candidate-profiles/me", data);
  },

  updateUserProfile: async (userId: string, data: { first_name?: string; last_name?: string }): Promise<User> => {
    return api.patch(`/users/${userId}`, data);
  },
  
  updatePassword: async (data: { current_password: string; new_password: string }): Promise<{ status: string; message: string }> => {
    return api.patch("/auth/change-password", data);
  },
};

