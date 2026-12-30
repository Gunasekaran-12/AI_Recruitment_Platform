import { api } from "./api";

export interface UserItem {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: "admin" | "recruiter" | "hr_manager" | "hiring_manager" | "candidate";
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
  company_name?: string;
}

export interface UserQueryParams {
  page?: number;
  size?: number;
  search?: string;
  role?: string;
  status?: string;
}

export const UserService = {
  getUsers: async (params: UserQueryParams = {}) => {
    const query = new URLSearchParams();
    if (params.page) query.append("page", String(params.page));
    if (params.size) query.append("size", String(params.size));
    if (params.search) query.append("search", params.search);
    if (params.role) query.append("role", params.role);
    if (params.status) query.append("status", params.status);

    const queryString = query.toString() ? `?${query.toString()}` : "";
    const res: any = await api.get(`/users${queryString}`);
    return res?.data || res || { items: [], total: 0, page: 1, size: 10, pages: 1 };
  },

  updateUserStatus: async (userId: string, is_active: boolean) => {
    const res: any = await api.patch(`/users/${userId}/status`, { is_active });
    return res?.data || res;
  },

  updateProfile: async (userId: string, data: { first_name?: string; last_name?: string; company_name?: string; avatar_url?: string }) => {
    const res: any = await api.put(`/users/${userId}`, data);
    return res?.data || res;
  },

  adminCreateUser: async (data: {
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    role: string;
  }) => {
    const res: any = await api.post("/users/admin-create", data);
    return res?.data || res;
  },
};

