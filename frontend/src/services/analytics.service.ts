import { api } from "./api";
import type { ApiResponse } from "@/types";

export const AnalyticsService = {
  getOverview: async (): Promise<ApiResponse<any>> => {
    return api.get("/analytics/summary");
  },
};

