"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  BarChart3,
  Bell,
  CheckCircle2,
  Clock,
  Download,
  History,
  Loader2,
  Lock,
  Mail,
  Megaphone,
  PauseCircle,
  Phone,
  PlayCircle,
  RefreshCw,
  Repeat,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type {
  AdminUserRecord,
  AdminUsersOverview,
  LoginAuditRecord,
} from "@/lib/admin";
import type {
  AdminDispatchHistoryItem,
  NotificationAudience,
  NotificationCategory,
  NotificationDeliveryChannel,
} from "@/lib/notifications";

export interface OtpGatewayDiagnosticsView {
  emailConfigured: boolean;
  smsConfigured: boolean;
  gatewayMode: "auto" | "gmail" | "resend";
  activeEmailProvider: "GMAIL_SMTP" | "RESEND" | null;
  gmailConfigured: boolean;
  resendConfigured: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  maskedSenderEmail: string | null;
}

type FilterMode = "ALL" | "VERIFIED" | "UNVERIFIED";

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatLoginTimestamp(iso: string | null): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U"
  );
}

function UserBadges({ user }: { user: AdminUserRecord }) {
  const isVerified = Boolean(user.emailVerifiedAt || user.mobileVerifiedAt);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!user.isActive && (
        <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
          Suspended
        </span>
      )}
      {user.isAdmin && (
        <span className="inline-flex items-center gap-1 rounded-md border border-slate-900/15 bg-[#0B1411] px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
          <ShieldCheck className="h-3 w-3" />
          Admin
        </span>
      )}
      {user.isDemo && (
        <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
          Demo
        </span>
      )}
      {isVerified ? (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200/80 bg-emerald-50/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
          <BadgeCheck className="h-3 w-3 text-emerald-700" />
          Verified
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
          <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
          Standard
        </span>
      )}
    </div>
  );
}

export function AdminPanelClient({
  initialOverview,
  currentAdminId,
  currentAdminEmail,
  initialGateway,
  initialDispatches = [],
  initialAudits = [],
  initialTrend = [],
}: {
  initialOverview: AdminUsersOverview;
  currentAdminId: string;
  currentAdminEmail: string;
  initialGateway: OtpGatewayDiagnosticsView;
  initialDispatches?: AdminDispatchHistoryItem[];
  initialAudits?: LoginAuditRecord[];
  initialTrend?: {
    dateKey: string;
    label: string;
    signups: number;
    logins: number;
  }[];
}) {
  const [overview, setOverview] = useState<AdminUsersOverview>(initialOverview);
  const [audits, setAudits] = useState<LoginAuditRecord[]>(initialAudits);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);
  const [bulkSelectedIds, setBulkSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [runningCron, setRunningCron] = useState(false);
  const [gateway, setGateway] = useState<OtpGatewayDiagnosticsView>(initialGateway);
  const [gatewayBusy, setGatewayBusy] = useState<"verify" | "send_test" | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [gatewayNotice, setGatewayNotice] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const dispatcherRef = useRef<HTMLDivElement>(null);
  const [dispatches, setDispatches] =
    useState<AdminDispatchHistoryItem[]>(initialDispatches);
  const [audience, setAudience] = useState<NotificationAudience>("ALL");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [notifyCategory, setNotifyCategory] =
    useState<NotificationCategory>("ANNOUNCEMENT");
  const [notifyChannel, setNotifyChannel] =
    useState<NotificationDeliveryChannel>("BOTH");
  const [notifyTitle, setNotifyTitle] = useState("");
  const [notifyMessage, setNotifyMessage] = useState("");
  const [dispatchingNotice, setDispatchingNotice] = useState(false);
  const [dispatchFeedback, setDispatchFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("ALL");
  const [refreshing, setRefreshing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const fetchUsers = useCallback(async () => {
    setRefreshing(true);
    try {
      const [usersRes, notifyRes, auditRes] = await Promise.all([
        fetch("/api/admin/users", { cache: "no-store" }),
        fetch("/api/admin/notifications", { cache: "no-store" }),
        fetch("/api/admin/audit-logs", { cache: "no-store" }),
      ]);
      const data = await usersRes.json();
      if (!usersRes.ok) {
        setFeedback({
          type: "error",
          message: data.error ?? "Unable to refresh user directory.",
        });
        return;
      }
      setOverview({ users: data.users, stats: data.stats });
      if (notifyRes.ok) {
        const notifyData = await notifyRes.json();
        if (Array.isArray(notifyData.dispatches)) {
          setDispatches(notifyData.dispatches);
        }
      }
      if (auditRes.ok) {
        const auditData = await auditRes.json();
        if (Array.isArray(auditData.audits)) {
          setAudits(auditData.audits);
        }
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while refreshing user directory.",
      });
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!deleteTarget) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deleting) {
        setDeleteTarget(null);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [deleteTarget, deleting]);

  const visibleUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return overview.users.filter((user) => {
      if (
        filterMode === "VERIFIED" &&
        !user.emailVerifiedAt &&
        !user.mobileVerifiedAt
      ) {
        return false;
      }
      if (
        filterMode === "UNVERIFIED" &&
        (user.emailVerifiedAt || user.mobileVerifiedAt)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        user.name.toLowerCase().includes(q) ||
        user.email.toLowerCase().includes(q) ||
        (user.mobileNumber?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [overview.users, search, filterMode]);

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: data.error ?? "Failed to remove user.",
        });
        setDeleteTarget(null);
        return;
      }

      setFeedback({
        type: "success",
        message: `Removed ${data.deletedName} (${data.deletedEmail})${
          data.deletedGroupsCount > 0
            ? ` and ${data.deletedGroupsCount} owned group${
                data.deletedGroupsCount === 1 ? "" : "s"
              }`
            : ""
        }.`,
      });
      setDeleteTarget(null);
      await fetchUsers();
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while removing user. Please try again.",
      });
    } finally {
      setDeleting(false);
    }
  }

  async function handleGatewayAction(action: "verify" | "send_test") {
    setGatewayBusy(action);
    setGatewayNotice(null);
    try {
      const res = await fetch("/api/admin/otp-gateway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "send_test" && testEmail.trim()
            ? { testEmail: testEmail.trim().toLowerCase() }
            : {}),
        }),
      });
      const data = await res.json();
      if (data.diagnostics) {
        setGateway(data.diagnostics);
      }
      if (!res.ok) {
        setGatewayNotice({
          ok: false,
          message: data.error ?? "Gateway check failed.",
        });
        return;
      }
      if (action === "verify" && data.verification) {
        setGatewayNotice({
          ok: Boolean(data.verification.ok),
          message: data.verification.message,
        });
      } else {
        setGatewayNotice({
          ok: true,
          message: `Test OTP dispatched to ${data.target} via ${data.dispatchedVia}${
            data.fallbackUsed ? " (Gmail fallback)" : ""
          }.`,
        });
      }
    } catch {
      setGatewayNotice({
        ok: false,
        message: "Network error checking OTP Gateway.",
      });
    } finally {
      setGatewayBusy(null);
    }
  }

  async function handleToggleUserStatus(user: AdminUserRecord) {
    if (togglingUserId) return;
    setTogglingUserId(user.id);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(user.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !user.isActive }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: data.error ?? "Failed to update account status.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: user.isActive
          ? `Suspended ${user.name} (${user.email}) and revoked active sessions.`
          : `Reactivated ${user.name} (${user.email}).`,
      });
      await fetchUsers();
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while updating account status.",
      });
    } finally {
      setTogglingUserId(null);
    }
  }

  function handleTargetUserForNotify(user: AdminUserRecord) {
    setAudience("SELECTED");
    setSelectedUserIds([user.id]);
    setDispatchFeedback(null);
    dispatcherRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function toggleSelectedUser(userId: string) {
    setSelectedUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  }

  async function handleDispatchNotification(e: React.FormEvent) {
    e.preventDefault();
    if (dispatchingNotice) return;
    setDispatchingNotice(true);
    setDispatchFeedback(null);
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audience,
          targetUserIds: audience === "SELECTED" ? selectedUserIds : undefined,
          title: notifyTitle,
          message: notifyMessage,
          category: notifyCategory,
          channel: notifyChannel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDispatchFeedback({
          ok: false,
          message: data.error ?? "Failed to dispatch notification.",
        });
        return;
      }

      if (Array.isArray(data.dispatches)) {
        setDispatches(data.dispatches);
      }

      const r = data.result as {
        recipientCount: number;
        inAppCount: number;
        emailsSent: number;
        emailsFailed: number;
        lastEmailError: string | null;
      };
      setNotifyTitle("");
      setNotifyMessage("");
      setDispatchFeedback({
        ok: r.emailsFailed === 0,
        message: `Dispatched to ${r.recipientCount} user${r.recipientCount === 1 ? "" : "s"} (${r.inAppCount} in-app${
          notifyChannel !== "IN_APP"
            ? `, ${r.emailsSent} email sent${
                r.emailsFailed > 0 ? `, ${r.emailsFailed} failed` : ""
              }`
            : ""
        }).${r.lastEmailError ? ` Email note: ${r.lastEmailError}` : ""}`,
      });
    } catch {
      setDispatchFeedback({
        ok: false,
        message: "Network error while dispatching notification.",
      });
    } finally {
      setDispatchingNotice(false);
    }
  }

  function toggleBulkUser(userId: string) {
    setBulkSelectedIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  }

  async function handleBulkAction(action: "SUSPEND" | "REACTIVATE" | "DELETE") {
    if (bulkBusy || bulkSelectedIds.length === 0) return;
    if (
      action === "DELETE" &&
      !window.confirm(
        `Permanently remove ${bulkSelectedIds.length} selected account(s) and their owned groups?`,
      )
    ) {
      return;
    }
    setBulkBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/users/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, userIds: bulkSelectedIds }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: data.error ?? "Bulk user action failed.",
        });
        return;
      }
      const s = data.summary as { processedCount: number; skippedCount: number };
      setBulkSelectedIds([]);
      setFeedback({
        type: "success",
        message: `Bulk ${action.toLowerCase()} completed: ${s.processedCount} updated${
          s.skippedCount > 0 ? `, ${s.skippedCount} skipped` : ""
        }.`,
      });
      await fetchUsers();
    } catch {
      setFeedback({
        type: "error",
        message: "Network error executing bulk user action.",
      });
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleRunDueRecurring() {
    if (runningCron) return;
    setRunningCron(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/cron/recurring", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: data.error ?? "Could not process recurring bills.",
        });
        return;
      }
      const s = data.summary as { processedCount: number; failedCount: number };
      setFeedback({
        type: "success",
        message: `Processed ${s.processedCount} due recurring expense rule(s)${
          s.failedCount > 0 ? ` (${s.failedCount} failed)` : ""
        }.`,
      });
      await fetchUsers();
    } catch {
      setFeedback({
        type: "error",
        message: "Network error triggering recurring bill cron.",
      });
    } finally {
      setRunningCron(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-col gap-4 border-b border-slate-900/10 pb-6 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <div className="inline-flex items-center gap-2 border-l-2 border-emerald-700 pl-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            Admin Console · {currentAdminEmail}
          </div>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-[#0B1411] sm:text-3xl">
            User Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect registered SettleFlow accounts, verify OTP delivery, and
            remove users safely.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/admin/export?format=users"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-emerald-700" />
            Export Users CSV
          </a>
          <button
            type="button"
            onClick={handleRunDueRecurring}
            disabled={runningCron}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
          >
            {runningCron ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Repeat className="h-3.5 w-3.5 text-emerald-700" />
            )}
            Run Due Bills
          </button>
          <button
            type="button"
            onClick={fetchUsers}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B1411] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#13221D]"
          >
            <ArrowLeft className="h-4 w-4" />
            Groups Dashboard
          </Link>
        </div>
      </motion.div>

      {/* KPI Strip */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Users",
            value: overview.stats.totalUsers,
            sub: `${overview.stats.recentLogins24h} signed in last 24h`,
            topBar: "border-t-[#0B1411]",
            accent: "text-[#0B1411]",
          },
          {
            label: "OTP Verified",
            value: overview.stats.verifiedUsers,
            sub: "Verified via Gmail or SMS OTP",
            topBar: "border-t-emerald-700",
            accent: "text-emerald-800",
          },
          {
            label: "Total Groups",
            value: overview.stats.totalGroups,
            sub: "Shared ledgers across platform",
            topBar: "border-t-slate-400",
            accent: "text-[#0B1411]",
          },
          {
            label: "Total Expenses",
            value: overview.stats.totalExpenses,
            sub: "Recorded split transactions",
            topBar: "border-t-slate-300",
            accent: "text-[#0B1411]",
          },
        ].map((card, idx) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: idx * 0.05 }}
            className={`rounded-2xl border border-slate-900/10 border-t-2 ${card.topBar} bg-white p-5 shadow-2xs`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
              {card.label}
            </p>
            <p className={`mt-2 text-2xl font-bold tabular-nums ${card.accent}`}>
              {card.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
          </motion.div>
        ))}
      </div>

      {/* Gmail OTP Gateway Card */}
      <div className="mt-6 rounded-2xl border border-slate-900/10 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-[#0B1411]">
                Gmail &amp; Email OTP Gateway
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                  gateway.emailConfigured
                    ? "border-emerald-200 bg-emerald-50/80 text-emerald-800"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    gateway.emailConfigured ? "bg-emerald-600" : "bg-amber-600"
                  }`}
                />
                {gateway.activeEmailProvider === "GMAIL_SMTP"
                  ? "Primary: Gmail SMTP"
                  : gateway.activeEmailProvider === "RESEND"
                    ? "Active: Resend API"
                    : "Not Configured"}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Host: <span className="font-mono">{gateway.smtpHost}:{gateway.smtpPort}</span>{" "}
              ({gateway.smtpSecure ? "TLS" : "STARTTLS"}) · Sender:{" "}
              <span className="font-semibold">
                {gateway.maskedSenderEmail ?? "Not set (SMTP_USER missing)"}
              </span>{" "}
              · Backup Resend:{" "}
              <span className="font-semibold">
                {gateway.resendConfigured ? "Ready" : "Off"}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder={`Test recipient (${currentAdminEmail})`}
              aria-label="Test OTP recipient email"
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white sm:w-56"
            />
            <button
              type="button"
              disabled={gatewayBusy !== null}
              onClick={() => handleGatewayAction("verify")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
            >
              {gatewayBusy === "verify" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              )}
              Test Gmail Connection
            </button>
            <button
              type="button"
              disabled={gatewayBusy !== null || !gateway.emailConfigured}
              onClick={() => handleGatewayAction("send_test")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1411] px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#13221D] disabled:opacity-50"
            >
              {gatewayBusy === "send_test" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Send Test OTP
            </button>
          </div>
        </div>

        {gatewayNotice && (
          <div
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              gatewayNotice.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {gatewayNotice.message}
          </div>
        )}
      </div>

      {/* User Notification Dispatcher */}
      <div
        ref={dispatcherRef}
        className="mt-6 rounded-2xl border border-slate-900/10 bg-white p-5 shadow-2xs"
      >
        <div className="flex flex-col gap-1 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-emerald-700" />
              <h2 className="text-sm font-bold text-[#0B1411]">
                User Notification Dispatcher
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Send targeted announcements, settlement reminders, or security notices to users&apos; in-app inbox and Gmail.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 tabular-nums">
            <Bell className="h-3 w-3 text-emerald-700" />
            {dispatches.length} recent dispatch{dispatches.length === 1 ? "" : "es"}
          </span>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleDispatchNotification}
            className="space-y-4 lg:col-span-7"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Audience
                </label>
                <select
                  value={audience}
                  onChange={(e) =>
                    setAudience(e.target.value as NotificationAudience)
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-600"
                >
                  <option value="ALL">All Active Users ({overview.stats.totalUsers})</option>
                  <option value="VERIFIED">OTP Verified ({overview.stats.verifiedUsers})</option>
                  <option value="SELECTED">Specific Users ({selectedUserIds.length})</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Category
                </label>
                <select
                  value={notifyCategory}
                  onChange={(e) =>
                    setNotifyCategory(e.target.value as NotificationCategory)
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-600"
                >
                  <option value="ANNOUNCEMENT">Announcement</option>
                  <option value="REMINDER">Payment Reminder</option>
                  <option value="SECURITY">Security Alert</option>
                  <option value="SYSTEM">System Notice</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Delivery Channel
                </label>
                <select
                  value={notifyChannel}
                  onChange={(e) =>
                    setNotifyChannel(e.target.value as NotificationDeliveryChannel)
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-600"
                >
                  <option value="BOTH">In-App + Gmail Email</option>
                  <option value="IN_APP">In-App Bell Only</option>
                  <option value="EMAIL">Gmail Email Only</option>
                </select>
              </div>
            </div>

            {audience === "SELECTED" && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[11px] font-semibold text-slate-700">
                  Select Recipients ({selectedUserIds.length} selected)
                </p>
                <div className="mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                  {overview.users.map((u) => {
                    const active = selectedUserIds.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => toggleSelectedUser(u.id)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                          active
                            ? "border-[#0B1411] bg-[#0B1411] text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {u.name} ({u.email})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-dispatch-title"
                className="block text-xs font-semibold text-slate-700"
              >
                Notification Title
              </label>
              <input
                id="admin-dispatch-title"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={notifyTitle}
                onChange={(e) => setNotifyTitle(e.target.value)}
                placeholder="e.g., Monthly Settlement Reminder"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="admin-dispatch-message"
                className="block text-xs font-semibold text-slate-700"
              >
                Message
              </label>
              <textarea
                id="admin-dispatch-message"
                rows={3}
                required
                minLength={4}
                maxLength={2000}
                value={notifyMessage}
                onChange={(e) => setNotifyMessage(e.target.value)}
                placeholder="Write a concise update or payment reminder for users..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            {dispatchFeedback && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  dispatchFeedback.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {dispatchFeedback.message}
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] text-slate-500">
                Dispatched via {notifyChannel === "IN_APP" ? "In-App Bell" : gateway.activeEmailProvider === "GMAIL_SMTP" ? "In-App & Gmail SMTP" : "In-App & Email Gateway"}
              </p>
              <button
                type="submit"
                disabled={dispatchingNotice}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B1411] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#13221D] disabled:opacity-60"
              >
                {dispatchingNotice ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Dispatching...
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    Dispatch Notification
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Recent Dispatches Feed */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 lg:col-span-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Recent Dispatches
            </h3>
            {dispatches.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No notifications dispatched yet. Use the composer to notify users.
              </div>
            ) : (
              <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {dispatches.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0B1411] truncate">
                        {item.title}
                      </span>
                      <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                        {formatLoginTimestamp(item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 line-clamp-2">
                      {item.message}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                        To: {item.recipientEmail}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium">
                        {item.category}
                      </span>
                      {item.emailDelivered && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
                          Email Sent
                        </span>
                      )}
                      {item.readAt && (
                        <span className="rounded bg-teal-50 px-1.5 py-0.5 font-semibold text-teal-700">
                          Read
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      <AnimatePresence mode="wait">
        {feedback && (
          <motion.div
            key={feedback.message}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className={`mt-6 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-current/70 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 7-Day Activity Analytics Chart */}
      {initialTrend.length > 0 && (
        <div className="mt-6 rounded-2xl border border-slate-900/10 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-emerald-700" />
              <h2 className="text-sm font-bold text-[#0B1411]">
                7-Day Platform Activity Trend
              </h2>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0B1411]" />
                Sign-Ins
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
                New Signups
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-2 items-end h-28 pt-2">
            {(() => {
              const peak = Math.max(
                1,
                ...initialTrend.map((d) => Math.max(d.logins, d.signups)),
              );
              return initialTrend.map((d) => (
                <div
                  key={d.dateKey}
                  className="flex flex-col items-center gap-1.5 h-full justify-end"
                >
                  <div className="flex items-end gap-1 h-16 w-full justify-center">
                    <div
                      title={`${d.label}: ${d.logins} logins`}
                      style={{
                        height: `${Math.max(8, Math.round((d.logins / peak) * 100))}%`,
                      }}
                      className="w-2.5 rounded-t bg-[#0B1411] transition-all"
                    />
                    <div
                      title={`${d.label}: ${d.signups} signups`}
                      style={{
                        height: `${Math.max(8, Math.round((d.signups / peak) * 100))}%`,
                      }}
                      className="w-2.5 rounded-t bg-emerald-600 transition-all"
                    />
                  </div>
                  <span className="text-[10px] font-medium text-slate-500">
                    {d.label}
                  </span>
                </div>
              ));
            })()}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-900/10 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users by name, email, or mobile..."
            aria-label="Search registered users"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: "ALL", label: "All" },
              { key: "VERIFIED", label: "Verified" },
              { key: "UNVERIFIED", label: "Standard" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilterMode(item.key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                filterMode === item.key
                  ? "bg-[#0B1411] text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </button>
          ))}
          <span className="ml-1 inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 tabular-nums">
            <Users className="h-3.5 w-3.5" />
            {visibleUsers.length}
          </span>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {bulkSelectedIds.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0B1411]/15 bg-[#0B1411] px-4 py-3 text-xs text-white shadow-sm">
          <span className="font-semibold">
            {bulkSelectedIds.length} user{bulkSelectedIds.length === 1 ? "" : "s"} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkAction("SUSPEND")}
              className="rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              Suspend Selected
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkAction("REACTIVATE")}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              Reactivate Selected
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkAction("DELETE")}
              className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
            >
              Remove Selected
            </button>
            <button
              type="button"
              onClick={() => setBulkSelectedIds([])}
              className="rounded-lg border border-white/20 px-2.5 py-1.5 font-medium text-white/80 hover:bg-white/10"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Directory */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-900/10 bg-white shadow-2xs">
        {visibleUsers.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Users className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-800">
              No matching users found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing the search query or switching filter tabs.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="w-10 px-4 py-3.5" aria-label="Select" />
                    <th className="px-5 py-3.5">User</th>
                    <th className="px-5 py-3.5">Contact</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Activity</th>
                    <th className="px-5 py-3.5">Last Login &amp; Joined</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleUsers.map((user) => {
                    const isProtected =
                      user.id === currentAdminId || user.isAdmin;
                    return (
                      <tr
                        key={user.id}
                        className="transition hover:bg-slate-50/80"
                      >
                        <td className="px-4 py-4">
                          {!isProtected && (
                            <input
                              type="checkbox"
                              checked={bulkSelectedIds.includes(user.id)}
                              onChange={() => toggleBulkUser(user.id)}
                              aria-label={`Select ${user.email}`}
                              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                            />
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B1411] text-xs font-bold text-emerald-400">
                              {getInitials(user.name)}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900">
                                {user.name}
                              </p>
                              <p className="text-xs text-slate-400">
                                ID: {user.id.slice(0, 10)}…
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="space-y-0.5 text-xs">
                            <p className="flex items-center gap-1.5 font-medium text-slate-700">
                              <Mail className="h-3.5 w-3.5 text-slate-400" />
                              {user.email}
                            </p>
                            {user.mobileNumber && (
                              <p className="flex items-center gap-1.5 text-slate-500">
                                <Phone className="h-3.5 w-3.5 text-slate-400" />
                                {user.mobileNumber}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <UserBadges user={user} />
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-600 tabular-nums">
                          {user.counts.memberships} groups ·{" "}
                          {user.counts.createdExpenses} expenses
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-500 tabular-nums">
                          <div className="flex items-center gap-1.5 font-semibold text-[#0B1411]">
                            <Clock className="h-3.5 w-3.5 text-emerald-700" />
                            {formatLoginTimestamp(user.lastLoginAt)}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            Joined {formatShortDate(user.createdAt)}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleTargetUserForNotify(user)}
                              aria-label={`Notify ${user.email}`}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                              <Bell className="h-3.5 w-3.5 text-emerald-700" />
                              Notify
                            </button>
                            {isProtected ? (
                              <span
                                title="Administrator account is protected"
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-400"
                              >
                                <Lock className="h-3.5 w-3.5" />
                                Protected
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={togglingUserId === user.id}
                                  onClick={() => handleToggleUserStatus(user)}
                                  aria-label={
                                    user.isActive
                                      ? `Suspend ${user.email}`
                                      : `Reactivate ${user.email}`
                                  }
                                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                                    user.isActive
                                      ? "border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100"
                                      : "border-emerald-200 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100"
                                  }`}
                                >
                                  {user.isActive ? (
                                    <>
                                      <PauseCircle className="h-3.5 w-3.5" />
                                      Suspend
                                    </>
                                  ) : (
                                    <>
                                      <PlayCircle className="h-3.5 w-3.5" />
                                      Reactivate
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(user)}
                                  aria-label={`Remove ${user.email}`}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Remove
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Stack */}
            <div className="divide-y divide-slate-100 md:hidden">
              {visibleUsers.map((user) => {
                const isProtected = user.id === currentAdminId || user.isAdmin;
                return (
                  <div key={user.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                          {getInitials(user.name)}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">
                            {user.name}
                          </p>
                          <p className="text-xs text-slate-600">{user.email}</p>
                          {user.mobileNumber && (
                            <p className="text-xs text-slate-500">
                              {user.mobileNumber}
                            </p>
                          )}
                        </div>
                      </div>
                      <UserBadges user={user} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="space-y-0.5">
                        <div>
                          {user.counts.memberships} groups ·{" "}
                          {user.counts.createdExpenses} expenses · Joined{" "}
                          {formatShortDate(user.createdAt)}
                        </div>
                        <div className="flex items-center gap-1 font-medium text-[#0B1411]">
                          <Clock className="h-3 w-3 text-emerald-700" />
                          Last login: {formatLoginTimestamp(user.lastLoginAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleTargetUserForNotify(user)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                        >
                          <Bell className="h-3 w-3 text-emerald-700" />
                          Notify
                        </button>
                        {isProtected ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-400">
                            <Lock className="h-3 w-3" />
                            Protected
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(user)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Login Audit Log */}
      <div className="mt-6 rounded-2xl border border-slate-900/10 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-1 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-emerald-700" />
            <h2 className="text-sm font-bold text-[#0B1411]">
              Sign-In Audit Log
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 tabular-nums">
              Latest {audits.length} authentication event{audits.length === 1 ? "" : "s"}
            </span>
            <a
              href="/api/admin/export?format=audits"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3 w-3" />
              Export Audit CSV
            </a>
          </div>
        </div>

        {audits.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            Sign-in audit events will appear here after users log in.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Account</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">IP Address</th>
                  <th className="py-2.5 px-3">Client</th>
                  <th className="py-2.5 pl-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {audits.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4">
                      <span className="font-semibold text-[#0B1411]">
                        {ev.userName}
                      </span>{" "}
                      <span className="text-slate-500">({ev.userEmail})</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                        {ev.method}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                      {ev.ipAddress ?? "—"}
                    </td>
                    <td className="py-2.5 px-3 max-w-xs truncate text-slate-500">
                      {ev.userAgent ?? "Browser / API"}
                    </td>
                    <td className="py-2.5 pl-3 text-right text-slate-600 tabular-nums">
                      {formatLoginTimestamp(ev.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!deleting) setDeleteTarget(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-remove-user-title"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  aria-label="Close confirmation modal"
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <h2
                id="confirm-remove-user-title"
                className="mt-4 text-lg font-bold text-slate-900"
              >
                Remove user account?
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                You are about to permanently remove{" "}
                <strong className="text-slate-900">{deleteTarget.name}</strong>{" "}
                (<span className="font-medium">{deleteTarget.email}</span>).
              </p>

              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600 space-y-1">
                <p>
                  • Signs out all active sessions and deletes login credentials.
                </p>
                <p>
                  • Deletes{" "}
                  <strong>{deleteTarget.counts.createdGroups}</strong> group
                  {deleteTarget.counts.createdGroups === 1 ? "" : "s"} created
                  by this user.
                </p>
                <p>
                  • Safely unlinks this user from other members&apos; shared
                  groups without corrupting balances.
                </p>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-60"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Removing...
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-4 w-4" />
                      Remove User
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
