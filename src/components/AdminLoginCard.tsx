"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Mail,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { detectEmailTypo } from "@/lib/auth-helpers";
import { OtpVerificationStep } from "./OtpVerificationStep";

interface PendingOtpChallenge {
  challengeId: string;
  channel: "EMAIL" | "SMS";
  maskedTarget: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

export function AdminLoginCard({
  signedInNonAdminEmail,
}: {
  signedInNonAdminEmail?: string;
}) {
  const router = useRouter();
  const uid = useId();
  const emailId = `${uid}-admin-email`;
  const passwordId = `${uid}-admin-password`;
  const lockRef = useRef(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pendingOtp, setPendingOtp] = useState<PendingOtpChallenge | null>(null);
  const [emailOtpActive, setEmailOtpActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/providers")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.emailConfigured === "boolean") {
          setEmailOtpActive(data.emailConfigured);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const emailSuggestion = useMemo(
    () => (email.includes("@") ? detectEmailTypo(email) : null),
    [email],
  );

  async function postJsonWithTimeout(url: string, payload: unknown) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const raw = await res.text();
      let json: {
        error?: string;
        challengeId?: string;
        channel?: "EMAIL" | "SMS";
        maskedTarget?: string;
        expiresInSeconds?: number;
        cooldownSeconds?: number;
        user?: { email?: string; isAdmin?: boolean };
      };
      try {
        json = JSON.parse(raw);
      } catch {
        json = {
          error: `Server returned an unexpected response (HTTP ${res.status}).`,
        };
      }
      return { res, json };
    } finally {
      clearTimeout(timer);
    }
  }

  async function finalizeAdminSession() {
    const meRes = await fetch("/api/auth/me", {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!meRes.ok) {
      setError(
        "Your browser did not retain the session cookie. Allow cookies and retry.",
      );
      return;
    }
    router.refresh();
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (lockRef.current) return;
    lockRef.current = true;
    setError(null);
    setSubmitting(true);

    try {
      const normalized = email.trim().toLowerCase();
      const { res, json } = await postJsonWithTimeout("/api/auth/login", {
        identifier: normalized,
        password,
      });
      if (!res.ok) {
        setError(json.error ?? "Administrator sign in failed.");
        return;
      }

      if (json.challengeId) {
        setPassword("");
        setPendingOtp({
          challengeId: json.challengeId,
          channel: json.channel ?? "EMAIL",
          maskedTarget: json.maskedTarget ?? normalized,
          expiresInSeconds: json.expiresInSeconds ?? 300,
          cooldownSeconds: json.cooldownSeconds ?? 60,
        });
        return;
      }

      setPassword("");
      await finalizeAdminSession();
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        setError("Request timed out waiting for server. Please retry.");
      } else {
        setError("Network error while signing in. Please try again.");
      }
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleVerifyLoginOtp(challengeId: string, otp: string) {
    const { res, json } = await postJsonWithTimeout("/api/auth/login/otp/verify", {
      challengeId,
      otp,
    });
    if (!res.ok) {
      throw new Error(json.error ?? "Invalid OTP code.");
    }
    await finalizeAdminSession();
  }

  async function handleSwitchAccount() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  if (signedInNonAdminEmail) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl border border-slate-900/10 bg-white p-7 shadow-[0_20px_50px_-24px_rgba(11,20,17,0.18)]"
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-center text-xl font-bold tracking-tight text-[#0B1411]">
          Administrator Access Restricted
        </h1>
        <p className="mt-2 text-center text-sm text-slate-600">
          You are currently signed in as{" "}
          <span className="font-semibold text-[#0B1411]">
            {signedInNonAdminEmail}
          </span>
          . Only the configured administrator account can view or remove users.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={signingOut}
            onClick={handleSwitchAccount}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1411] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#13221D] disabled:opacity-60"
          >
            {signingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
            Sign out &amp; switch to Admin Account
          </button>
          <Link
            href="/dashboard"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Groups Dashboard
          </Link>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-md"
    >
      <div className="mb-6 text-left">
        <div className="inline-flex items-center gap-2 border-l-2 border-emerald-700 pl-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-600">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
          SettleFlow Admin Console
        </div>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-[#0B1411] sm:text-3xl">
          Administrator Sign In
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Sign in with your authorized administrator Gmail account to inspect
          registered users, manage access, and verify OTP delivery.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-900/10 bg-white p-6 shadow-[0_20px_50px_-24px_rgba(11,20,17,0.18)] sm:p-7">
        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              key={error}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        {pendingOtp ? (
          <OtpVerificationStep
            challengeId={pendingOtp.challengeId}
            channel={pendingOtp.channel}
            maskedTarget={pendingOtp.maskedTarget}
            initialExpiresInSeconds={pendingOtp.expiresInSeconds}
            initialCooldownSeconds={pendingOtp.cooldownSeconds}
            submitLabel="Verify OTP & Open Admin Panel"
            onVerify={handleVerifyLoginOtp}
            onBack={() => {
              setPendingOtp(null);
              setError(null);
            }}
          />
        ) : (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label
                htmlFor={emailId}
                className="block text-sm font-medium text-slate-700"
              >
                Administrator Gmail
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  id={emailId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  disabled={submitting}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@gmail.com"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50"
                />
              </div>

              {emailSuggestion && (
                <div className="mt-1.5 flex items-center justify-between rounded-lg border border-amber-200/80 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
                  <span>
                    Did you mean <strong>{emailSuggestion}</strong>?
                  </span>
                  <button
                    type="button"
                    onClick={() => setEmail(emailSuggestion)}
                    className="font-bold text-amber-900 underline underline-offset-2 hover:text-emerald-700"
                  >
                    Fix typo
                  </button>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor={passwordId}
                  className="block text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-emerald-700 transition hover:text-emerald-800 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-1.5">
                <input
                  id={passwordId}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={submitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter administrator password"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-3.5 pr-10 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1411] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#13221D] active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {emailOtpActive ? "Sending Login OTP..." : "Signing in..."}
                </>
              ) : (
                <>
                  {emailOtpActive
                    ? "Verify & Send Admin OTP"
                    : "Sign in to Admin Panel"}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
          Haven&apos;t registered this administrator account yet?{" "}
          <Link
            href="/register?next=/admin"
            className="font-semibold text-emerald-700 hover:underline"
          >
            Create account first
          </Link>
        </div>
      </div>
    </motion.div>
  );
}
