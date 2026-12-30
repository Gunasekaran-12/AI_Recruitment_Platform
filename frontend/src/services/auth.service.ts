import { api } from "./api";
import type { User, ApiResponse } from "@/types";

export const AuthService = {

  login: async (credentials: {
    email: string;
    password: string;
  }): Promise<ApiResponse<{ token: string; user: User }>> => {
    try {
      const response: any = await api.post("/auth/login", credentials);

      // Store refresh token for token rotation
      if (response.refresh_token) {
        localStorage.setItem("refresh_token", response.refresh_token);
      }

      return {
        success: true,
        data: {
          token: response.access_token,
          user: response.user || null,
        },
      };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Invalid email or password",
      };
    }
  },

  register: async (userData: {
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    role?: string;
    company_name?: string;
  }): Promise<ApiResponse<{ token: string; user: User }>> => {
    try {
      // Step 1: Create the user account via POST /users
      await api.post("/users", {
        email: userData.email,
        password: userData.password,
        first_name: userData.first_name,
        last_name: userData.last_name,
        role: userData.role ?? "candidate",
      });

      // Step 2: Login to obtain JWT tokens
      const loginResponse: any = await api.post("/auth/login", {
        email: userData.email,
        password: userData.password,
      });

      if (loginResponse.refresh_token) {
        localStorage.setItem("refresh_token", loginResponse.refresh_token);
      }
      if (loginResponse.access_token) {
        localStorage.setItem("token", loginResponse.access_token);
      }

      // Step 3: If recruiter provided a company name, create initial company record cleanly
      if ((userData.role || "").toLowerCase() === "recruiter" && userData.company_name?.trim()) {
        try {
          await api.post("/companies", { name: userData.company_name.trim() });
        } catch (compErr) {
          console.warn("Initial company provisioning skipped:", compErr);
        }
      }

      return {
        success: true,
        data: {
          token: loginResponse.access_token,
          user: loginResponse.user,
        },
      };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Registration failed",
      };
    }
  },

  logout: async (): Promise<ApiResponse<void>> => {
    try {
      const refresh_token = typeof window !== "undefined" ? localStorage.getItem("refresh_token") : null;
      await api.post("/auth/logout", refresh_token ? { refresh_token } : {});
    } catch {
      // Silently ignore logout API errors — always clear local state
    } finally {
      localStorage.removeItem("refresh_token");
    }
    return { success: true };
  },

  getCurrentUser: async (): Promise<ApiResponse<User>> => {
    try {
      const response: any = await api.get("/auth/me");
      return { success: true, data: response };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch current user",
      };
    }
  },

  refreshToken: async (): Promise<ApiResponse<{ token: string }>> => {
    try {
      const refresh_token = localStorage.getItem("refresh_token");
      if (!refresh_token) return { success: false, error: { code: "NO_TOKEN", details: "No refresh token stored" } };

      const response: any = await api.post("/auth/refresh", { refresh_token });

      if (response.refresh_token) {
        localStorage.setItem("refresh_token", response.refresh_token);
      }

      return {
        success: true,
        data: { token: response.access_token },
      };
    } catch (error: any) {
      return {
        success: false,
        error: { code: "REFRESH_FAILED", details: error?.message || "Token refresh failed" },
      };
    }
  },
};