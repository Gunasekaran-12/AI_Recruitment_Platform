export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export const ENDPOINTS = {
  AUTH: {
    LOGIN: "/api/auth/login",
    REGISTER: "/api/auth/register",
    ME: "/api/auth/me",
    LOGOUT: "/api/auth/logout",
  },
  JOBS: {
    BASE: "/api/jobs",
    BY_ID: (id: string) => `/api/jobs/${id}`,
    APPLY: (id: string) => `/api/jobs/${id}/apply`,
  },
  CANDIDATES: {
    BASE: "/api/candidates",
    BY_ID: (id: string) => `/api/candidates/${id}`,
  },
  RESUMES: {
    BASE: "/api/resumes",
    UPLOAD: "/api/resumes/upload",
    BY_ID: (id: string) => `/api/resumes/${id}`,
  },
  ANALYTICS: {
    OVERVIEW: "/api/analytics/overview",
    RECRUITER: (id: string) => `/api/analytics/recruiters/${id}`,
  },
  PROFILE: {
    BASE: "/api/profile",
    PASSWORD: "/api/profile/password",
  }
};

export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  LIMIT_OPTIONS: [10, 25, 50, 100],
};

export const THEMES = {
  LIGHT: "light",
  DARK: "dark",
  SYSTEM: "system",
};

export const ROLES = {
  CANDIDATE: "CANDIDATE",
  RECRUITER: "RECRUITER",
  ADMIN: "ADMIN",
};
