import { api } from "./api";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api/v1";

export const ResumeService = {
  uploadResume: async (file: File): Promise<any> => {
    const formData = new FormData();
    formData.append("file", file);

    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

    const response = await fetch(`${API_URL}/resumes/upload`, {
      method: "POST",
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: formData,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.detail || "Resume upload failed");
    }
    return data;
  },

  listMyResumes: async (page = 1, size = 10): Promise<any> => {
    return api.get(`/resumes?page=${page}&size=${size}`);
  },

  getResume: async (id: string): Promise<any> => {
    return api.get(`/resumes/${id}`);
  },

  deleteResume: async (id: string): Promise<any> => {
    return api.delete(`/resumes/${id}`);
  },

  analyzeResume: async (id: string, forceReparse = false): Promise<any> => {
    return api.post(`/resumes/${id}/analyze?force_reparse=${forceReparse}`, {});
  },

  setDefaultResume: async (id: string): Promise<any> => {
    return api.patch(`/resumes/${id}/default`, {});
  },
};

