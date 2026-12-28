"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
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
import { OtpVerificationStep } from "./OtpVerificationStep";

const emptySubscribe = () => () => {};

interface PendingResetChallenge {
  challengeId: string;
  channel: "EMAIL" | "SMS";
  maskedTarget: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

export function ForgotPasswordForm() {
  const router = useRouter();
  const uid = useId();
  const identifierId = `${uid}-identifier`;
  const passId = `${uid}-new-password`;
  const confirmId = `${uid}-confirm-password`;

  const searchStr = useSyncExternalStore(
    emptySubscribe,
    () => window.location.search,
    () => "",
  );
  const initialParams = useMemo(() => new URLSearchParams(searchStr), [searchStr]);

  const [identifierInput, setIdentifierInput] = useState<string | null>(null);
  const [channel, setChannel] = useState<"EMAIL" | "SMS">("EMAIL");
  const [pendingOtp, setPendingOtp] = useState<PendingResetChallenge | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const submitLockRef = useRef(false);

  const identifier =
    identifierInput ??
    initialParams.get("identifier") ??
    initialParams.get("email") ??
    "";

  const step: 1 | 2 | 3 | 4 = done
    ? 4
    : resetToken
      ? 3
      : pendingOtp
        ? 2
        : 1;

  const emailSuggestion = useMemo(
    () => (identifier.includes("@") ? detectEmailTypo(identifier) : null),
    [identifier],
  );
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
    mode?: string;
    notice?: string;
    challengeId?: string;
    channel?: "EMAIL" | "SMS";
    maskedTarget?: string;
    expiresInSeconds?: number;
    cooldownSeconds?: number;
    resetToken?: string;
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

  async function postJsonWithTimeout(url: string, payload: unknown) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const json = await readJsonSafe(res);
      return { res, json };
    } finally {
      window.clearTimeout(timer);
    }
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const normalizedIdentifier = identifier.includes("@")
        ? identifier.trim().toLowerCase()
        : identifier.trim();
      const effectiveChannel = normalizedIdentifier.includes("@") ? channel : "SMS";
      const { res, json } = await postJsonWithTimeout(
        "/api/auth/forgot-password",
        {
          identifier: normalizedIdentifier,
          channel: effectiveChannel,
        },
      );
      if (!res.ok) {
        setError(json.error ?? "Unable to send OTP verification code.");
        return;
      }

      if (!json.challengeId) {
        setError(
          json.error ??
            "OTP verification session could not be created. Please check server email configuration.",
        );
        return;
      }

      setPendingOtp({
        challengeId: json.challengeId,
        channel: json.channel ?? effectiveChannel,
        maskedTarget: json.maskedTarget ?? identifier,
        expiresInSeconds: json.expiresInSeconds ?? 300,
        cooldownSeconds: json.cooldownSeconds ?? 60,
      });
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        setError("Request timed out while sending OTP. Please try again.");
      } else {
        setError("Network error. Please try again.");
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(challengeId: string, otp: string) {
    let res: Response;
    let json: Awaited<ReturnType<typeof readJsonSafe>>;
    try {
      ({ res, json } = await postJsonWithTimeout(
        "/api/auth/forgot-password/verify",
        { challengeId, otp },
      ));
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        throw new Error("Verification request timed out. Please try again.");
      }
      throw new Error("Network error verifying OTP. Please try again.");
    }
    if (!res.ok || !json.resetToken) {
      throw new Error(json.error ?? "OTP verification failed.");
    }
    setNotice("OTP verified. Set your new password below.");
    setResetToken(json.resetToken);
    setPendingOtp(null);
    setError(null);
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (submitLockRef.current) return;
    setError(null);
    if (!resetToken) {
      setError("Complete OTP verification before changing your password.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const { res, json } = await postJsonWithTimeout(
        "/api/auth/reset-password",
        {
          token: resetToken,
          password,
          confirmPassword,
        },
      );
      if (!res.ok) {
        setError(json.error ?? "Could not reset password.");
        return;
      }

      setResetToken(null);
      setPassword("");
      setConfirmPassword("");
      setDone(true);
      router.push("/login?reset=1");
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        setError("Password reset request timed out. Please try again.");
      } else {
        setError("Network error. Please try again.");
      }
    } finally {
      submitLockRef.current = false;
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
              ? "Verify your OTP code"
              : step === 3
                ? "Create a new password"
                : "Password updated"}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {step === 1
            ? "Enter your registered email or mobile number to verify and reset your password."
            : step === 2
              ? "Enter the verification code we sent to confirm your identity."
              : step === 3
                ? "Choose a strong new password for your SettleFlow account."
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
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label
                htmlFor={identifierId}
                className="block text-sm font-medium text-slate-700"
              >
                Registered email or mobile number
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  id={identifierId}
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifierInput(e.target.value)}
                  placeholder="you@gmail.com or +919876543210"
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
                    onClick={() => setIdentifierInput(emailSuggestion)}
                    className="font-bold text-amber-900 underline underline-offset-2 hover:text-emerald-700"
                  >
                    Fix typo
                  </button>
                </div>
              )}
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-600">
                Send reset OTP via
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(["EMAIL", "SMS"] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setChannel(ch)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      channel === ch
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {ch === "EMAIL" ? "Email OTP" : "Mobile SMS OTP"}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sending OTP...
                </>
              ) : (
                <>
                  Send OTP
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}

        {step === 2 && pendingOtp && (
          <OtpVerificationStep
            challengeId={pendingOtp.challengeId}
            channel={pendingOtp.channel}
            maskedTarget={pendingOtp.maskedTarget}
            initialExpiresInSeconds={pendingOtp.expiresInSeconds}
            initialCooldownSeconds={pendingOtp.cooldownSeconds}
            submitLabel="Verify OTP"
            onVerify={handleVerifyOtp}
            onBack={() => {
              setPendingOtp(null);
              setError(null);
            }}
          />
        )}

        {step === 3 && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>{notice ?? "Account verified. Set your new password below."}</span>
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
                  Save New Password
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}

        {step === 4 && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-700">
              Your password has been updated securely.
            </p>
            <button
              type="button"
              onClick={() => router.push("/login?reset=1")}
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
