"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  History,
  KeyRound,
  Loader2,
  Save,
  UserCheck,
  Wallet,
} from "lucide-react";

export interface ProfileSettingsView {
  id: string;
  name: string;
  email: string;
  mobileNumber: string | null;
  upiId: string | null;
  notifyOnExpense: boolean;
  notifyOnEmail: boolean;
  emailVerifiedAt: string | null;
  mobileVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface ProfileLoginEvent {
  id: string;
  method: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SettingsClient({
  initialProfile,
  recentLogins,
}: {
  initialProfile: ProfileSettingsView;
  recentLogins: ProfileLoginEvent[];
}) {
  const router = useRouter();
  const [name, setName] = useState(initialProfile.name);
  const [upiId, setUpiId] = useState(initialProfile.upiId ?? "");
  const [notifyOnExpense, setNotifyOnExpense] = useState(
    initialProfile.notifyOnExpense,
  );
  const [notifyOnEmail, setNotifyOnEmail] = useState(
    initialProfile.notifyOnEmail,
  );

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  async function handleSaveProfile(
    e?: React.FormEvent,
    overrideUpi?: string,
  ) {
    if (e) e.preventDefault();
    setSavingProfile(true);
    setFeedback(null);
    const upiToSend = overrideUpi !== undefined ? overrideUpi : upiId;
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          upiId: upiToSend.trim() || null,
          notifyOnExpense,
          notifyOnEmail,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          message: json.error ?? "Failed to update settings.",
        });
        return;
      }
      setUpiId(json.profile?.upiId ?? "");
      setFeedback({
        ok: true,
        message:
          overrideUpi === ""
            ? "Default UPI ID cleared across your profile and linked groups."
            : "Profile and notification preferences saved.",
      });
      router.refresh();
    } catch {
      setFeedback({
        ok: false,
        message: "Network error saving profile settings.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setSavingPassword(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          message: json.error ?? "Could not change password.",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setFeedback({
        ok: true,
        message: "Password updated cleanly.",
      });
    } catch {
      setFeedback({
        ok: false,
        message: "Network error updating password.",
      });
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-3 border-b border-slate-900/10 pb-5 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <div className="inline-flex items-center gap-2 border-l-2 border-emerald-700 pl-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-600">
            Account &amp; Preferences
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0B1411] sm:text-3xl">
            Profile Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your default INR UPI ID, notification preferences, password,
            and sign-in security log.
          </p>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Groups
        </Link>
      </motion.div>

      {feedback && (
        <div
          className={`mt-5 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Main Profile + Preferences Form */}
        <form
          onSubmit={(e) => handleSaveProfile(e)}
          className="space-y-5 rounded-2xl border border-slate-900/10 bg-white p-6 shadow-2xs lg:col-span-7"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B1411]">
            <UserCheck className="h-4 w-4 text-emerald-700" />
            Identity &amp; Default UPI
          </div>

          <div>
            <label
              htmlFor="profile-name"
              className="block text-xs font-semibold text-slate-700"
            >
              Display Name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={initialProfile.email}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="profile-upi"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <Wallet className="h-3.5 w-3.5 text-emerald-700" />
                Default UPI ID (synced to groups)
              </label>
              {upiId.trim() && (
                <button
                  type="button"
                  disabled={savingProfile}
                  onClick={() => handleSaveProfile(undefined, "")}
                  className="text-xs font-semibold text-rose-600 hover:underline disabled:opacity-50"
                >
                  Remove UPI
                </button>
              )}
            </div>
            <input
              id="profile-upi"
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g. yourname@okaxis"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
            />
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Bell className="h-3.5 w-3.5 text-emerald-700" />
              Notification Preferences
            </div>
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={notifyOnExpense}
                onChange={(e) => setNotifyOnExpense(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              Receive in-app expense, budget, and settlement alerts
            </label>
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={notifyOnEmail}
                onChange={(e) => setNotifyOnEmail(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              Receive email security alerts &amp; settlement reminders
            </label>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B1411] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#13221D] disabled:opacity-50"
          >
            {savingProfile ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Settings
          </button>
        </form>

        {/* Change Password */}
        <form
          onSubmit={handleChangePassword}
          className="space-y-4 rounded-2xl border border-slate-900/10 bg-white p-6 shadow-2xs lg:col-span-5"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B1411]">
            <KeyRound className="h-4 w-4 text-emerald-700" />
            Change Password
          </div>
          <div>
            <label
              htmlFor="current-password"
              className="block text-xs font-semibold text-slate-700"
            >
              Current Password
            </label>
            <input
              id="current-password"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label
              htmlFor="new-password"
              className="block text-xs font-semibold text-slate-700"
            >
              New Password (min 6 chars)
            </label>
            <input
              id="new-password"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
            />
          </div>
          <button
            type="submit"
            disabled={savingPassword}
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-[#0B1411] transition hover:bg-slate-100 disabled:opacity-50"
          >
            {savingPassword ? "Updating Password..." : "Update Password"}
          </button>

          <div className="border-t border-slate-100 pt-3 text-[11px] text-slate-500 space-y-1">
            <p>Last Sign-In: {formatDateTime(initialProfile.lastLoginAt)}</p>
            <p>Joined: {formatDateTime(initialProfile.createdAt)}</p>
          </div>
        </form>
      </div>

      {/* Recent Sign-In Security Events */}
      <div className="mt-6 rounded-2xl border border-slate-900/10 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-2 text-sm font-bold text-[#0B1411]">
          <History className="h-4 w-4 text-emerald-700" />
          My Recent Sign-In Activity
        </div>
        {recentLogins.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No recorded sign-ins yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {recentLogins.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                    {ev.method}
                  </span>
                  <span className="font-mono text-slate-600">
                    {ev.ipAddress ?? "—"}
                  </span>
                  <span className="truncate text-slate-500 max-w-sm">
                    {ev.userAgent ?? "Browser"}
                  </span>
                </div>
                <span className="text-slate-500 tabular-nums">
                  {formatDateTime(ev.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
