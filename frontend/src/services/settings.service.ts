import { api } from "./api";

export interface UserSettings {
  id?: string;
  user_id?: string;
  notifications?: {
    push: boolean;
    email: boolean;
    interview: boolean;
    application: boolean;
    recruiter: boolean;
    weeklyReport: boolean;
    jobRec: boolean;
    marketing: boolean;
  };
  appearance?: {
    theme: string;
    accentColor: string;
    compactMode: boolean;
    fontSize: string;
  };
  language_region?: {
    language: string;
    country: string;
    timezone: string;
    currency: string;
    dateFormat: string;
    timeFormat: string;
  };
  privacy?: {
    publicProfile: boolean;
    resumeVisibility: string;
    contactVisibility: string;
    recruiterVisibility: boolean;
    searchEngineVisibility: boolean;
  };
  connected_accounts?: Array<{
    id: string;
    label: string;
    abbr: string;
    color: string;
    email: string | null;
    connected: boolean;
  }>;
  recovery_email?: string;
  recovery_phone?: string;
  two_factor_enabled?: boolean;
}

export interface LoginHistoryItem {
  id: string;
  device: string;
  location: string;
  ip_address?: string;
  status: string;
  date: string;
  created_at?: string;
}

export interface ActiveSessionItem {
  id: string;
  device: string;
  location: string;
  ip_address?: string;
  time: string;
  current: boolean;
}

export const SettingsService = {
  async getMySettings(): Promise<UserSettings> {
    return await api.get<UserSettings>("/settings/me");
  },

  async updateMySettings(data: Partial<UserSettings>): Promise<UserSettings> {
    return await api.put<UserSettings>("/settings/me", data);
  },

  async getLoginHistory(): Promise<LoginHistoryItem[]> {
    return await api.get<LoginHistoryItem[]>("/settings/login-history");
  },

  async getActiveSessions(): Promise<ActiveSessionItem[]> {
    return await api.get<ActiveSessionItem[]>("/settings/active-sessions");
  },

  async revokeActiveSession(sessionId: string): Promise<{ status: string; message: string }> {
    return await api.delete<{ status: string; message: string }>(`/settings/active-sessions/${sessionId}`);
  },
};
