import { api } from "./api";

export interface AuditLogItem {
  id: string;
  user_id?: string;
  user_email?: string;
  action: string;
  resource: string;
  details?: string;
  ip_address?: string;
  status: string;
  created_at: string;
}

export const AuditLogService = {
  getLogs: async (params: { page?: number; size?: number; search?: string } = {}) => {
    const query = new URLSearchParams();
    if (params.page) query.append("page", String(params.page));
    if (params.size) query.append("size", String(params.size));
    if (params.search) query.append("search", params.search);

    const queryString = query.toString() ? `?${query.toString()}` : "";
    const res: any = await api.get(`/audit-logs${queryString}`);
    return res?.data || res || { items: [], total: 0, page: 1, size: 10, pages: 1 };
  },
};
