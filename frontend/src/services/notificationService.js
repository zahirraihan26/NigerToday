import { apiRequest } from "./apiClient";

export const NOTIFICATIONS_REFRESH_EVENT = "nigertoday-notifications-refresh";

export function triggerNotificationsRefresh() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(NOTIFICATIONS_REFRESH_EVENT));
  }
}

export const notificationService = {
  async list(limit = 30) {
    const result = await apiRequest(`/notifications?limit=${encodeURIComponent(limit)}`);
    return {
      notifications: Array.isArray(result?.notifications) ? result.notifications : [],
      unreadCount: Number(result?.unreadCount) || 0,
    };
  },

  markRead(id) {
    return apiRequest(`/notifications/${encodeURIComponent(id)}/read`, {
      method: "PATCH",
    });
  },

  markAllRead() {
    return apiRequest("/notifications/read-all", {
      method: "PATCH",
    });
  },

  remove(id) {
    return apiRequest(`/notifications/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
};
