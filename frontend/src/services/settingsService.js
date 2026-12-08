import { apiRequest } from "./apiClient";

export const settingsService = {
  async getSettings() {
    const result = await apiRequest("/settings");
    return result?.reminders || {
      autoReminderEnabled: true,
      remind7Days: true,
      remind3Days: true,
      remind1Day: true,
      remindExpired: true,
    };
  },

  async updateSettings(reminders) {
    const result = await apiRequest("/settings", {
      method: "PATCH",
      body: { reminders },
    });
    return result?.reminders || reminders;
  },

  runAutoRemindersNow() {
    return apiRequest("/cron/run-now", { method: "POST" });
  },

  async getReminderLogs(limit = 30) {
    const logs = await apiRequest(`/cron/logs?limit=${encodeURIComponent(limit)}`);
    return Array.isArray(logs) ? logs : [];
  },
};
