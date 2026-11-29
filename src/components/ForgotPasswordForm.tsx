"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Scale,
} from "lucide-react";
import { computePasswordStrength, detectEmailTypo } from "@/lib/auth-helpers";

const emptySubscribe = () => () => {};

export function ForgotPasswordForm() {
  const router = useRouter();
  const uid = useId();
  const emailId = `${uid}-email`;
  const passId = `${uid}-new-password`;
  const confirmId = `${uid}-confirm-password`;

  const searchStr = useSyncExternalStore(
    emptySubscribe,
    () => window.location.search,
    () => "",
  );
  const initialParams = useMemo(() => new URLSearchParams(searchStr), [searchStr]);

  const [emailInput, setEmailInput] = useState<string | null>(null);
  const [tokenOverride, setTokenOverride] = useState<string | null>(null);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [expiresMinutes, setExpiresMinutes] = useState(15);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const email = emailInput ?? initialParams.get("email") ?? "";
  const activeToken = tokenOverride ?? initialParams.get("token") ?? "";
  const step: 1 | 2 | 3 = done ? 3 : activeToken ? 2 : 1;

  const emailSuggestion = useMemo(() => detectEmailTypo(email), [email]);
  const passwordStrength = useMemo(
    () => computePasswordStrength(password),
    [password],
  );
  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

  async function readJsonSafe(
    res: Response,
  ): Promise<{
    error?: string;
    resetToken?: string;
    email?: string;
    expiresInMinutes?: number;
  }> {
    const raw = await res.text();
    try {
      return JSON.parse(raw);
    } catch {
      return {
        error: `Server returned an unexpected response (HTTP ${res.status}).`,
      };
    }
  }

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = await readJsonSafe(res);
      if (!res.ok || !json.resetToken) {
        setError(json.error ?? "Unable to generate password reset link.");
        return;
      }

      setVerifiedEmail(json.email ?? email.trim().toLowerCase());
      setExpiresMinutes(json.expiresInMinutes ?? 15);
      setTokenOverride(json.resetToken);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: activeToken,
          password,
          confirmPassword,
        }),
      });
      const json = await readJsonSafe(res);
      if (!res.ok) {
        setError(json.error ?? "Could not reset password.");
        return;
      }

      setDone(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-md"
    >
      <div className="mb-7 text-center">
        <Link href="/" className="inline-flex items-center gap-2.5 group">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-md shadow-emerald-600/20 transition group-hover:scale-105">
            <Scale className="h-5 w-5" />
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-900">
            SettleFlow
          </span>
        </Link>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
          {step === 1
            ? "Reset your password"
            : step === 2
              ? "Choose a new password"
              : "Password updated"}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {step === 1
            ? "Enter the Gmail or email linked to your SettleFlow account."
            : step === 2
              ? `Create a strong new password${verifiedEmail ? ` for ${verifiedEmail}` : ""}.`
              : "You can now sign in with your new password."}
        </p>
      </div>

      <div className="rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-xl shadow-slate-200/50 backdrop-blur sm:p-8">
        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              key={error}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        {step === 1 && (
          <form onSubmit={handleRequestReset} className="space-y-4">
            <div>
              <label
                htmlFor={emailId}
                className="block text-sm font-medium text-slate-700"
              >
                Registered email address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  id={emailId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              {emailSuggestion && (
                <div className="mt-1.5 flex items-center justify-between rounded-lg border border-amber-200/80 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
                  <span>
                    Did you mean <strong>{emailSuggestion}</strong>?
                  </span>
                  <button
                    type="button"
                    onClick={() => setEmailInput(emailSuggestion)}
                    className="font-bold text-amber-900 underline underline-offset-2 hover:text-emerald-700"
                  >
                    Fix typo
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Continue to Reset Password
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                Verified reset token issued (valid for {expiresMinutes} minutes).
                Enter your new password below.
              </span>
            </div>

            <div>
              <label
                htmlFor={passId}
                className="block text-sm font-medium text-slate-700"
              >
                New password
              </label>
              <div className="relative mt-1.5">
                <input
                  id={passId}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-3.5 pr-10 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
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

              {password.length > 0 && (
                <div className="mt-2">
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((stepBar) => (
                      <div
                        key={stepBar}
                        className={`h-1 rounded-full transition-colors ${
                          passwordStrength.score >= stepBar
                            ? passwordStrength.barClass
                            : "bg-slate-200"
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-slate-500">
                    {passwordStrength.label}
                  </p>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor={confirmId}
                  className="block text-sm font-medium text-slate-700"
                >
                  Confirm new password
                </label>
                {passwordsMatch && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Matches
                  </span>
                )}
              </div>
              <div className="relative mt-1.5">
                <input
                  id={confirmId}
                  name="confirmPassword"
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-3.5 pr-10 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                  onClick={() => setShowConfirm((prev) => !prev)}
                  className="absolute right-2.5 top-2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  {showConfirm ? (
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
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Update Password
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}

        {step === 3 && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-700">
              Your password has been updated and your reset token has been
              invalidated.
            </p>
            <button
              type="button"
              onClick={() => router.replace("/login?reset=1")}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              Sign In with New Password
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="mt-5 border-t border-slate-100 pt-4 text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
        </div>
      </div>
    </motion.div>
  );
}
