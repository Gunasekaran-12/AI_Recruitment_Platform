import { api } from "./api";

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  link?: string;
  created_at: string;
}

export interface PaginatedNotifications {
  items: NotificationItem[];
  total: number;
  page: number;
  size: number;
  unread_count: number;
}

export const NotificationService = {
  getMyNotifications: async (page = 1, size = 20) => {
    return api.get(`/notifications/me?page=${page}&size=${size}`);
  },

  markAsRead: async (id: string) => {
    return api.patch(`/notifications/${id}/read`);
  },

  markAllAsRead: async () => {
    return api.patch("/notifications/read-all");
  },
};
