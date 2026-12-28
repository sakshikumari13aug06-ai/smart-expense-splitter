"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Check,
  CheckCheck,
  Loader2,
  MailCheck,
  RefreshCw,
  X,
} from "lucide-react";
import type { UserNotificationView } from "@/lib/notifications";

function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Just now";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getCategoryStyle(category: UserNotificationView["category"]): {
  label: string;
  badgeClass: string;
} {
  switch (category) {
    case "SECURITY":
      return {
        label: "Security",
        badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
      };
    case "REMINDER":
      return {
        label: "Reminder",
        badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
      };
    case "SETTLEMENT":
      return {
        label: "Settlement",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    case "ANNOUNCEMENT":
      return {
        label: "Announcement",
        badgeClass: "border-slate-300 bg-slate-100 text-[#0B1411]",
      };
    default:
      return {
        label: "System",
        badgeClass: "border-slate-200 bg-slate-50 text-slate-600",
      };
  }
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [notifications, setNotifications] = useState<UserNotificationView[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);

  const applyPayload = useCallback(
    (data: { notifications?: UserNotificationView[]; unreadCount?: number }) => {
      if (Array.isArray(data.notifications)) {
        setNotifications(data.notifications);
      }
      if (typeof data.unreadCount === "number") {
        setUnreadCount(data.unreadCount);
      }
    },
    [],
  );

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        notifications?: UserNotificationView[];
        unreadCount?: number;
      };
      applyPayload(data);
    } catch {
      // Ignore background fetch failures cleanly
    } finally {
      setLoading(false);
    }
  }, [applyPayload]);

  useEffect(() => {
    let active = true;
    fetch("/api/notifications", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          applyPayload(data);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [applyPayload]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handleOutsideClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [open]);

  async function markRead(notificationId?: string) {
    if (!notificationId) setMarkingAll(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          notificationId ? { notificationId } : { markAll: true },
        ),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { unreadCount?: number };
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((item) =>
          !notificationId || item.id === notificationId
            ? { ...item, readAt: item.readAt ?? nowIso }
            : item,
        ),
      );
      if (typeof data.unreadCount === "number") {
        setUnreadCount(data.unreadCount);
      }
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadNotifications();
        }}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 hover:text-[#0B1411]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            aria-label={`${unreadCount} unread notifications`}
            className="absolute -right-1 -top-1 flex min-w-[18px] items-center justify-center rounded-full bg-emerald-600 px-1 py-0.5 text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-x-3 top-16 z-50 flex max-h-[80dvh] flex-col overflow-hidden rounded-2xl border border-slate-900/10 bg-white shadow-[0_24px_60px_-20px_rgba(11,20,17,0.28)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-96"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <p className="text-sm font-bold text-[#0B1411]">Notifications</p>
                <p className="text-[11px] text-slate-500">
                  {unreadCount > 0
                    ? `${unreadCount} unread message${unreadCount === 1 ? "" : "s"}`
                    : "You are all caught up"}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    disabled={markingAll}
                    onClick={() => markRead()}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
                  >
                    {markingAll ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <CheckCheck className="h-3.5 w-3.5" />
                    )}
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={loadNotifications}
                  aria-label="Refresh notifications"
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close notifications"
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {loading && notifications.length === 0 ? (
                <div className="flex items-center justify-center gap-2 px-4 py-10 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading notifications...
                </div>
              ) : notifications.length === 0 ? (
                <div className="px-6 py-10 text-center">
                  <Bell className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-xs font-semibold text-slate-700">
                    No notifications yet
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Dispatches and workspace alerts will appear here.
                  </p>
                </div>
              ) : (
                notifications.map((item) => {
                  const category = getCategoryStyle(item.category);
                  const isUnread = item.readAt === null;
                  return (
                    <div
                      key={item.id}
                      className={`px-4 py-3.5 transition ${
                        isUnread ? "bg-emerald-50/35" : "bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isUnread && (
                            <span className="h-2 w-2 rounded-full bg-emerald-600" />
                          )}
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${category.badgeClass}`}
                          >
                            {category.label}
                          </span>
                          {item.emailDelivered && (
                            <span
                              title="Also delivered to email"
                              className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-500"
                            >
                              <MailCheck className="h-3 w-3 text-emerald-600" />
                              Email
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                          {formatNotificationTime(item.createdAt)}
                        </span>
                      </div>

                      <p className="mt-1.5 text-xs font-bold text-[#0B1411]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600 whitespace-pre-line">
                        {item.message}
                      </p>

                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => markRead(item.id)}
                          className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                        >
                          <Check className="h-3 w-3" />
                          Mark read
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
