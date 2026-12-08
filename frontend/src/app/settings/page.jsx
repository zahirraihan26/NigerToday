"use client";

import { useCallback, useEffect, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import { userService } from "@/services/userService";
import { settingsService } from "@/services/settingsService";
import { triggerNotificationsRefresh } from "@/services/notificationService";
import { useCustomers } from "@/context/CustomerContext";

const DEFAULT_REMINDER_PREFS = {
  autoReminderEnabled: true,
  remind7Days: true,
  remind3Days: true,
  remind1Day: true,
  remindExpired: true,
};

const REMINDER_TOGGLES = [
  {
    key: "autoReminderEnabled",
    label: "Enable automatic daily reminder emails",
    description: "Runs daily at 09:00 AM (Asia/Dhaka) for customers with an email address.",
  },
  {
    key: "remind7Days",
    label: "Remind customers 7 days before expiry",
  },
  {
    key: "remind3Days",
    label: "Remind customers 3 days before expiry",
  },
  {
    key: "remind1Day",
    label: "Remind customers 1 day before expiry",
  },
  {
    key: "remindExpired",
    label: "Remind customers 1 day after expiry",
  },
];

const LOG_STATUS_CLASSES = {
  sent: "bg-emerald-50 text-emerald-700 border-emerald-200",
  failed: "bg-rose-50 text-rose-700 border-rose-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
};

export default function SettingsPage() {
  const { showToast } = useCustomers();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [reminderPrefs, setReminderPrefs] = useState(DEFAULT_REMINDER_PREFS);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingReminders, setSavingReminders] = useState(false);

  const [reminderLogs, setReminderLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [runningAutoReminders, setRunningAutoReminders] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const logs = await settingsService.getReminderLogs(25);
      setReminderLogs(logs);
    } catch (error) {
      showToast("Could not load reminder logs", error.message, "error");
    } finally {
      setLoadingLogs(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;

    userService
      .getProfile()
      .then((user) => {
        if (!active) return;
        setName(user.fullName || [user.firstName, user.lastName].filter(Boolean).join(" "));
        setEmail(user.email || "");
      })
      .catch((error) => {
        if (active) showToast("Could not load profile", error.message, "error");
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });

    settingsService
      .getSettings()
      .then((reminders) => {
        if (!active) return;
        setReminderPrefs({ ...DEFAULT_REMINDER_PREFS, ...reminders });
      })
      .catch((error) => {
        if (active) showToast("Could not load reminder settings", error.message, "error");
      })
      .finally(() => {
        if (active) setLoadingSettings(false);
      });

    settingsService
      .getReminderLogs(25)
      .then((logs) => {
        if (active) setReminderLogs(logs);
      })
      .catch((error) => {
        if (active) showToast("Could not load reminder logs", error.message, "error");
      })
      .finally(() => {
        if (active) setLoadingLogs(false);
      });

    return () => {
      active = false;
    };
  }, [showToast]);

  const saveProfile = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    try {
      const user = await userService.updateProfile({ fullName: name.trim() });
      setName(user.fullName || name);
      setEmail(user.email || email);
      showToast("Profile updated", "Your account details were saved.", "success");
    } catch (error) {
      showToast("Could not save profile", error.message, "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setSavingPassword(true);
    try {
      await userService.changePassword(oldPassword, newPassword);
      setOldPassword("");
      setNewPassword("");
      showToast("Password changed", "Your password was updated.", "success");
    } catch (error) {
      showToast("Could not change password", error.message, "error");
    } finally {
      setSavingPassword(false);
    }
  };

  const toggleReminderSetting = async (key) => {
    if (savingReminders || loadingSettings) return;
    const previous = reminderPrefs;
    const updated = { ...reminderPrefs, [key]: !reminderPrefs[key] };
    setReminderPrefs(updated);
    setSavingReminders(true);
    try {
      const saved = await settingsService.updateSettings({ [key]: updated[key] });
      setReminderPrefs({ ...DEFAULT_REMINDER_PREFS, ...saved });
      showToast("Reminder settings saved", "Your auto-reminder preferences were updated.", "success");
    } catch (error) {
      setReminderPrefs(previous);
      showToast("Could not save reminder settings", error.message, "error");
    } finally {
      setSavingReminders(false);
    }
  };

  const handleRunAutoReminders = async () => {
    if (runningAutoReminders) return;
    setRunningAutoReminders(true);
    try {
      const summary = await settingsService.runAutoRemindersNow();
      await loadLogs();
      triggerNotificationsRefresh();
      if (summary?.skippedBecauseDisabled) {
        showToast("Auto-reminders disabled", "Enable automatic daily reminders above first.", "error");
      } else {
        showToast(
          "Auto-reminder check complete",
          `Eligible: ${summary?.eligibleCount ?? 0}, Sent: ${summary?.sentCount ?? 0}, Failed: ${summary?.failedCount ?? 0}`,
          summary?.failedCount > 0 ? "error" : "success",
        );
      }
    } catch (error) {
      showToast("Could not run auto-reminders", error.message, "error");
    } finally {
      setRunningAutoReminders(false);
    }
  };

  return (
    <DashboardLayout>
      <main className="flex-1 p-4 pb-24 sm:p-6 md:p-8 md:pb-8 space-y-6 overflow-y-auto max-w-4xl">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Settings</h1>
          <p className="text-xs text-slate-500 mt-1">Manage your account, password, and auto-reminder automation.</p>
        </div>

        <Panel className="space-y-8 p-6 lg:p-8">
          <form onSubmit={saveProfile} className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Account</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={loadingProfile}
                  required
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none text-slate-900 text-sm transition-all bg-slate-50/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">Email</label>
                <input
                  type="email"
                  value={email}
                  readOnly
                  disabled={loadingProfile}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-slate-500 text-sm bg-slate-100/70"
                />
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <Button type="submit" size="sm" disabled={loadingProfile || savingProfile} className="px-5 py-2.5">
                {savingProfile ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </form>

          <hr className="border-slate-100" />

          <form onSubmit={changePassword} className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Password</h2>
              <p className="text-xs text-slate-500 mt-0.5">Use a strong password that only you know.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">Current password</label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={oldPassword}
                  onChange={(event) => setOldPassword(event.target.value)}
                  required
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none text-slate-900 text-sm bg-slate-50/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">New password</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none text-slate-900 text-sm bg-slate-50/30"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="secondary" size="sm" disabled={savingPassword}>
                {savingPassword ? "Updating..." : "Change password"}
              </Button>
            </div>
          </form>

          <hr className="border-slate-100" />

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Auto-Reminder Settings</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure which automatic email reminders are sent daily at 09:00 AM (Asia/Dhaka).
                </p>
              </div>
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                  loadingSettings || savingReminders
                    ? "bg-amber-50 text-amber-700"
                    : "bg-emerald-50 text-emerald-700"
                }`}
              >
                {loadingSettings ? "Loading..." : savingReminders ? "Saving..." : "Synced"}
              </span>
            </div>

            <div className="space-y-2 pt-1">
              {REMINDER_TOGGLES.map((item) => {
                const enabled = Boolean(reminderPrefs[item.key]);
                const disabledByMaster =
                  item.key !== "autoReminderEnabled" && !reminderPrefs.autoReminderEnabled;

                return (
                  <div
                    key={item.key}
                    className={`flex items-center justify-between gap-4 p-3.5 rounded-xl border border-slate-100 transition-colors ${
                      disabledByMaster ? "opacity-50 bg-slate-50/60" : "hover:bg-slate-50/60"
                    }`}
                  >
                    <div>
                      <span className="text-xs font-semibold text-slate-700 block">
                        {item.label}
                      </span>
                      {item.description && (
                        <span className="text-[11px] text-slate-400 block mt-0.5">
                          {item.description}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={item.label}
                      aria-pressed={enabled}
                      disabled={loadingSettings || savingReminders || disabledByMaster}
                      onClick={() => toggleReminderSetting(item.key)}
                      className={`w-11 h-6 shrink-0 flex items-center rounded-full p-1 transition-colors disabled:cursor-not-allowed ${
                        enabled ? "bg-indigo-600" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                          enabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <hr className="border-slate-100" />

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Auto-Reminder Delivery Logs</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Recent automatic reminders triggered by the daily scheduler or manual runs.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={loadLogs}
                  disabled={loadingLogs || runningAutoReminders}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? "animate-spin" : ""}`} />
                  Refresh
                </Button>
                <Button
                  variant="brand"
                  size="sm"
                  onClick={handleRunAutoReminders}
                  disabled={runningAutoReminders}
                >
                  <Play className="w-3.5 h-3.5" />
                  {runningAutoReminders ? "Running..." : "Run now"}
                </Button>
              </div>
            </div>

            {loadingLogs ? (
              <p className="text-xs text-slate-400 py-4">Loading delivery logs...</p>
            ) : reminderLogs.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 rounded-xl border border-dashed border-slate-200 text-center">
                No automatic reminders have been logged yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-100 text-slate-400 uppercase tracking-wider font-semibold">
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Window</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reminderLogs.map((log) => (
                      <tr key={log._id} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-slate-800">
                            {log.customerId?.fullName || "Deleted customer"}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {log.customerId?.email || "—"}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 font-medium">
                          {log.reminderType}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold capitalize ${
                              LOG_STATUS_CLASSES[log.status] || LOG_STATUS_CLASSES.pending
                            }`}
                          >
                            {log.status}
                          </span>
                          {log.error && (
                            <p className="text-[10px] text-rose-600 mt-1 max-w-xs truncate" title={log.error}>
                              {log.error}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">
                          {new Date(log.sentAt || log.updatedAt || log.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Panel>
      </main>
    </DashboardLayout>
  );
}
