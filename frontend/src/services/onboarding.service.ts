import { api } from "./api";

export interface OnboardingStep {
  key: string;
  title: string;
  description: string;
  href: string;
  target_selector: string;
  cta: string;
  is_completed: boolean;
}

export interface OnboardingStatus {
  role: string;
  prompted: boolean;
  choice: "guided" | "self_served" | null;
  skipped: boolean;
  completed: boolean;
  current_step: number;
  dismissed_banner: boolean;
  steps: OnboardingStep[];
  completed_count: number;
  total_steps: number;
  progress_pct: number;
  next_step: OnboardingStep | null;
}

export interface AssistantResponse {
  role: string;
  answer: string;
  links: Array<{ label: string; href: string }>;
  provider: string;
}

export const OnboardingService = {
  getStatus: async (): Promise<OnboardingStatus> => {
    return api.get("/onboarding/status");
  },

  updateStatus: async (payload: {
    prompted?: boolean;
    choice?: "guided" | "self_served";
    skipped?: boolean;
    completed?: boolean;
    current_step?: number;
    dismissed_banner?: boolean;
  }): Promise<OnboardingStatus> => {
    return api.put("/onboarding/status", payload);
  },

  restartTour: async (): Promise<OnboardingStatus> => {
    return api.post("/onboarding/restart", {});
  },

  askAssistant: async (question: string, currentPath?: string): Promise<AssistantResponse> => {
    return api.post("/ai/assistant", { question, current_path: currentPath });
  },
};
