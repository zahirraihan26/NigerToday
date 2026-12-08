"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, Trash2, X } from "lucide-react";
import {
  NOTIFICATIONS_REFRESH_EVENT,
  notificationService,
} from "@/services/notificationService";
import { useCustomers } from "@/context/CustomerContext";

function formatTimeAgo(dateValue) {
  if (!dateValue) return "";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const PRIORITY_STYLES = {
  high: "bg-rose-50 text-rose-700 border-rose-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-indigo-50 text-indigo-700 border-indigo-200",
};

export default function NotificationBell({ variant = "popover", onOpenChange }) {
  const { showToast } = useCustomers();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const containerRef = useRef(null);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await notificationService.list(30);
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Keep quiet during background refreshes so normal navigation isn't interrupted.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const syncNotifications = () => {
      notificationService
        .list(30)
        .then((data) => {
          if (!active) return;
          setNotifications(data.notifications);
          setUnreadCount(data.unreadCount);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    syncNotifications();

    const interval = setInterval(syncNotifications, 30000);
    window.addEventListener(NOTIFICATIONS_REFRESH_EVENT, syncNotifications);
    window.addEventListener("focus", syncNotifications);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener(NOTIFICATIONS_REFRESH_EVENT, syncNotifications);
      window.removeEventListener("focus", syncNotifications);
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        onOpenChange?.(false);
      }
    };

    const handleClickOutside = (event) => {
      if (
        variant === "popover" &&
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
        onOpenChange?.(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open, onOpenChange, variant]);

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    onOpenChange?.(next);
    if (next) loadNotifications();
  };

  const handleMarkRead = async (item) => {
    if (item.status === "read") return;
    try {
      await notificationService.markRead(item._id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === item._id ? { ...n, status: "read" } : n)),
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (error) {
      showToast("Could not update notification", error.message, "error");
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, status: "read" })));
      setUnreadCount(0);
    } catch (error) {
      showToast("Could not mark all as read", error.message, "error");
    }
  };

  const handleDelete = async (event, item) => {
    event.stopPropagation();
    try {
      await notificationService.remove(item._id);
      setNotifications((prev) => prev.filter((n) => n._id !== item._id));
      if (item.status === "unread") {
        setUnreadCount((count) => Math.max(0, count - 1));
      }
    } catch (error) {
      showToast("Could not delete notification", error.message, "error");
    }
  };

  const listPanel = (
    <div className="flex flex-col max-h-[70vh] sm:max-h-[420px]">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Notifications</h3>
          <p className="text-[11px] text-slate-500">
            {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark all read
            </button>
          )}
          {variant === "modal" && (
            <button
              type="button"
              onClick={toggleOpen}
              aria-label="Close notifications"
              className="p-1 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="overflow-y-auto divide-y divide-slate-100">
        {loading ? (
          <p className="p-6 text-center text-xs text-slate-400">Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-400">
            No notifications yet. Auto-reminders and subscription updates will appear here.
          </p>
        ) : (
          notifications.map((item) => {
            const isUnread = item.status === "unread";
            const priorityClass = PRIORITY_STYLES[item.priority] || PRIORITY_STYLES.low;
            return (
              <div
                key={item._id}
                onClick={() => handleMarkRead(item)}
                className={`px-4 py-3 flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                  isUnread ? "bg-indigo-50/40 hover:bg-indigo-50/70" : "hover:bg-slate-50"
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    {isUnread && (
                      <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                    )}
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {item.title || "Notification"}
                    </p>
                    <span
                      className={`px-1.5 py-0.5 rounded-full border text-[10px] font-semibold capitalize ${priorityClass}`}
                    >
                      {item.type || "info"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.content}</p>
                  <p className="text-[10px] text-slate-400">
                    {formatTimeAgo(item.createdAt)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(event) => handleDelete(event, item)}
                  aria-label="Delete notification"
                  className="p-1 text-slate-300 hover:text-rose-500 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  if (variant === "modal") {
    return (
      <>
        <button
          type="button"
          onClick={toggleOpen}
          className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 text-xs font-semibold text-slate-700"
        >
          <span className="flex items-center gap-3">
            <Bell className="w-5 h-5 text-slate-400" />
            Notifications
          </span>
          {unreadCount > 0 && (
            <span className="bg-indigo-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>

        {open && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-sm p-0 sm:p-4">
            <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
              {listPanel}
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-label="Open notifications"
        aria-expanded={open}
        className="relative p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-indigo-600 transition-colors shadow-xs"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-slate-200 shadow-xl z-50 overflow-hidden">
          {listPanel}
        </div>
      )}
    </div>
  );
}
