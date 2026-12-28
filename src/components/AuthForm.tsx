"use client";

import Link from "next/link";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { computePasswordStrength, detectEmailTypo } from "@/lib/auth-helpers";
import { OtpVerificationStep } from "./OtpVerificationStep";

const emptySubscribe = () => () => {};

function getSafeNextPath(): string {
  if (typeof window === "undefined") return "/dashboard";
  const nextPath = new URLSearchParams(window.location.search).get("next");
  return nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
    ? nextPath
    : "/dashboard";
}

interface PendingOtpChallenge {
  challengeId: string;
  channel: "EMAIL" | "SMS";
  maskedTarget: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const uid = useId();
  const nameInputId = `${uid}-name`;
  const emailInputId = `${uid}-email`;
  const mobileInputId = `${uid}-mobile`;
  const identifierInputId = `${uid}-identifier`;
  const passwordInputId = `${uid}-password`;
  const confirmPasswordInputId = `${uid}-confirm-password`;

  const submitLockRef = useRef(false);
  const navTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const searchStr = useSyncExternalStore(
    emptySubscribe,
    () => window.location.search,
    () => "",
  );
  const passwordWasReset = useMemo(
    () => new URLSearchParams(searchStr).get("reset") === "1",
    [searchStr],
  );
  const nextParam = useMemo(() => {
    const raw = new URLSearchParams(searchStr).get("next");
    return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : null;
  }, [searchStr]);
  const nextSuffix = nextParam ? `?next=${encodeURIComponent(nextParam)}` : "";

  // Shared & Login states
  const [loginMethod, setLoginMethod] = useState<"PASSWORD" | "OTP">("PASSWORD");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Registration states
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [otpChannel, setOtpChannel] = useState<"EMAIL" | "SMS">("EMAIL");

  // Server OTP availability & challenge step
  const [pendingOtp, setPendingOtp] = useState<PendingOtpChallenge | null>(null);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [emailOtpActive, setEmailOtpActive] = useState(false);
  const [activeEmailProvider, setActiveEmailProvider] = useState<
    "GMAIL_SMTP" | "RESEND" | null
  >(null);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [navigating, setNavigating] = useState(false);

  const isBusy = submitting || demoLoading || navigating;

  useEffect(() => {
    let active = true;
    fetch("/api/auth/providers")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (typeof data.emailConfigured === "boolean") {
          setEmailOtpActive(data.emailConfigured);
        }
        if (
          data.activeEmailProvider === "GMAIL_SMTP" ||
          data.activeEmailProvider === "RESEND"
        ) {
          setActiveEmailProvider(data.activeEmailProvider);
        } else {
          setActiveEmailProvider(null);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const emailToCheck = mode === "register" ? email : identifier;
  const emailSuggestion = useMemo(
    () => (emailToCheck.includes("@") ? detectEmailTypo(emailToCheck) : null),
    [emailToCheck],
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
    code?: string;
    mode?: string;
    challengeId?: string;
    channel?: "EMAIL" | "SMS";
    maskedTarget?: string;
    expiresInSeconds?: number;
    cooldownSeconds?: number;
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

  async function completeAuthRedirect(): Promise<boolean> {
    try {
      const meRes = await fetch("/api/auth/me", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!meRes.ok) {
        setError(
          "Your browser did not save the session cookie. Please allow cookies for this site and try again.",
        );
        return false;
      }
    } catch {
      setError("Network error verifying your session. Please try again.");
      return false;
    }

    setNavigating(true);
    const target = getSafeNextPath();
    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
    }
    navTimerRef.current = window.setTimeout(() => {
      submitLockRef.current = false;
      setSubmitting(false);
      setDemoLoading(false);
      setNavigating(false);
      setError(
        "Workspace navigation timed out. Please try signing in again.",
      );
    }, 6000);
    window.location.assign(target);
    return true;
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    if (submitLockRef.current || navigating) return;
    submitLockRef.current = true;
    setError(null);
    setSubmitting(true);

    let succeeded = false;
    try {
      const normalizedIdentifier = identifier.includes("@")
        ? identifier.trim().toLowerCase()
        : identifier.trim();

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: normalizedIdentifier,
          password,
        }),
      });
      const json = await readJsonSafe(res);
      if (!res.ok) {
        setError(json.error ?? "Sign in failed.");
        return;
      }

      if (json.challengeId) {
        setPassword("");
        setPendingOtp({
          challengeId: json.challengeId,
          channel: json.channel ?? "EMAIL",
          maskedTarget: json.maskedTarget ?? normalizedIdentifier,
          expiresInSeconds: json.expiresInSeconds ?? 300,
          cooldownSeconds: json.cooldownSeconds ?? 60,
        });
        return;
      }

      setPassword("");
      succeeded = await completeAuthRedirect();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      if (!succeeded) {
        submitLockRef.current = false;
        setSubmitting(false);
      }
    }
  }

  async function handleRequestLoginOtp(e: React.FormEvent) {
    e.preventDefault();
    if (submitLockRef.current || navigating) return;
    submitLockRef.current = true;
    setError(null);
    setOtpNotice(null);
    setSubmitting(true);

    try {
      const trimmedId = identifier.trim();
      const inferredChannel = trimmedId.includes("@") ? "EMAIL" : "SMS";
      const res = await fetch("/api/auth/login/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: trimmedId,
          channel: trimmedId.includes("@") ? otpChannel : inferredChannel,
        }),
      });
      const json = await readJsonSafe(res);
      if (res.status === 503) {
        const msg =
          json.error ??
          "Email OTP delivery is not configured on the server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (or RESEND_API_KEY + RESEND_FROM_EMAIL).";
        setOtpNotice(msg);
        return;
      }
      if (!res.ok || !json.challengeId) {
        setError(json.error ?? "Unable to send login OTP.");
        return;
      }
      setPendingOtp({
        challengeId: json.challengeId,
        channel: json.channel ?? "EMAIL",
        maskedTarget: json.maskedTarget ?? trimmedId,
        expiresInSeconds: json.expiresInSeconds ?? 300,
        cooldownSeconds: json.cooldownSeconds ?? 60,
      });
    } catch {
      setError("Network error sending OTP.");
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleVerifyLoginOtp(challengeId: string, otp: string) {
    const res = await fetch("/api/auth/login/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId, otp }),
    });
    const json = await readJsonSafe(res);
    if (!res.ok) {
      throw new Error(json.error ?? "Invalid OTP code.");
    }
    const ok = await completeAuthRedirect();
    if (!ok) {
      throw new Error("Session could not be verified. Please allow cookies and try again.");
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitLockRef.current || navigating) return;
    submitLockRef.current = true;
    setError(null);

    if (password !== confirmPassword) {
      submitLockRef.current = false;
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    let succeeded = false;
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: normalizedEmail,
          mobileNumber: mobileNumber.trim() || undefined,
          password,
          confirmPassword,
          channel: otpChannel,
        }),
      });
      const json = await readJsonSafe(res);

      if (!res.ok) {
        setError(json.error ?? "Unable to start verification.");
        return;
      }

      if (json.challengeId) {
        setPendingOtp({
          challengeId: json.challengeId,
          channel: json.channel ?? otpChannel,
          maskedTarget: json.maskedTarget ?? normalizedEmail,
          expiresInSeconds: json.expiresInSeconds ?? 300,
          cooldownSeconds: json.cooldownSeconds ?? 60,
        });
        return;
      }

      setPassword("");
      setConfirmPassword("");
      succeeded = await completeAuthRedirect();
    } catch {
      setError("Network error while creating your account.");
    } finally {
      if (!succeeded) {
        submitLockRef.current = false;
        setSubmitting(false);
      }
    }
  }

  async function handleVerifyRegisterOtp(challengeId: string, otp: string) {
    const res = await fetch("/api/auth/register/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId, otp }),
    });
    const json = await readJsonSafe(res);
    if (!res.ok) {
      throw new Error(json.error ?? "OTP verification failed.");
    }
    setPassword("");
    setConfirmPassword("");
    const ok = await completeAuthRedirect();
    if (!ok) {
      throw new Error("Session could not be verified. Please allow cookies and try again.");
    }
  }

  async function handleDemoLogin() {
    if (submitLockRef.current || navigating) return;
    submitLockRef.current = true;
    setError(null);
    setDemoLoading(true);
    let succeeded = false;
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      const json = await readJsonSafe(res);
      if (!res.ok) {
        setError(json.error ?? "Unable to sign into demo account.");
        return;
      }
      setPassword("");
      succeeded = await completeAuthRedirect();
    } catch {
      setError("Network error while launching demo.");
    } finally {
      if (!succeeded) {
        submitLockRef.current = false;
        setDemoLoading(false);
      }
    }
  }

  const forgotHref = identifier.trim()
    ? `/forgot-password?identifier=${encodeURIComponent(identifier.trim())}`
    : "/forgot-password";

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-md"
    >
      <div className="mb-5 text-center lg:text-left">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-white/90 px-3 py-1 text-[11px] font-bold text-emerald-800 shadow-2xs backdrop-blur"
        >
          <motion.span
            animate={{ rotate: [0, 14, -10, 14, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 3 }}
            className="inline-flex"
          >
            {mode === "login" ? (
              <KeyRound className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            )}
          </motion.span>
          {mode === "login" ? "Welcome Back" : "Welcome to SettleFlow"}
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
        >
          {mode === "login" ? (
            <>
              Welcome back{" "}
              <span className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 bg-clip-text text-transparent">
                to SettleFlow
              </span>
            </>
          ) : (
            <>
              Welcome!{" "}
              <span className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 bg-clip-text text-transparent">
                Create account
              </span>
            </>
          )}
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
          className="mt-1.5 text-sm text-slate-600"
        >
          {mode === "login"
            ? "Sign in with your email address or mobile number to open your workspace."
            : "Start splitting trip, household, and group expenses in seconds."}
        </motion.p>
      </div>

      <div className="rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-xl shadow-slate-200/50 backdrop-blur sm:p-8">
        {/* Route-backed Sign In / Create Account Tabs with Spring Pill */}
        <div className="relative grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <Link
            href={`/login${nextSuffix}`}
            className={`relative z-10 rounded-lg py-2 text-center text-xs font-bold transition ${
              mode === "login"
                ? "text-slate-900"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {mode === "login" && (
              <motion.span
                layoutId="auth-mode-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 -z-10 rounded-lg bg-white shadow-xs"
              />
            )}
            Sign In
          </Link>
          <Link
            href={`/register${nextSuffix}`}
            className={`relative z-10 rounded-lg py-2 text-center text-xs font-bold transition ${
              mode === "register"
                ? "text-slate-900"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {mode === "register" && (
              <motion.span
                layoutId="auth-mode-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 -z-10 rounded-lg bg-white shadow-xs"
              />
            )}
            Create Account
          </Link>
        </div>

        {mode === "login" && passwordWasReset && !error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            Password updated! Sign in with your new password.
          </div>
        )}

        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              key={error}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        {/* STEP 2: OTP Verification View */}
        {otpNotice && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div className="space-y-1.5">
                <p>{otpNotice}</p>
                {mode === "login" && loginMethod === "OTP" && (
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod("PASSWORD");
                      setOtpNotice(null);
                    }}
                    className="font-bold text-amber-950 underline underline-offset-2 hover:text-emerald-700"
                  >
                    Switch to Password Sign In
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <AnimatePresence mode="wait">
          {pendingOtp ? (
            <motion.div
              key="otp-step"
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -14 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5"
            >
              <OtpVerificationStep
                challengeId={pendingOtp.challengeId}
                channel={pendingOtp.channel}
                maskedTarget={pendingOtp.maskedTarget}
                initialExpiresInSeconds={pendingOtp.expiresInSeconds}
                initialCooldownSeconds={pendingOtp.cooldownSeconds}
                submitLabel={
                  mode === "register"
                    ? "Verify OTP & Create Account"
                    : "Verify OTP & Sign In"
                }
                onVerify={
                  mode === "register"
                    ? handleVerifyRegisterOtp
                    : handleVerifyLoginOtp
                }
                onBack={() => {
                  setPendingOtp(null);
                  setError(null);
                }}
              />
            </motion.div>
          ) : mode === "login" ? (
            /* LOGIN VIEW */
            <motion.div
              key="login-view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5 space-y-4"
            >
            <div className="relative flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setLoginMethod("PASSWORD");
                  setError(null);
                  setOtpNotice(null);
                }}
                className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                  loginMethod === "PASSWORD"
                    ? "text-slate-900"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {loginMethod === "PASSWORD" && (
                  <motion.span
                    layoutId="login-method-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-lg bg-white shadow-2xs"
                  />
                )}
                <KeyRound className="h-3.5 w-3.5" />
                {emailOtpActive ? "Password + OTP" : "Password"}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setLoginMethod("OTP");
                  setError(null);
                  setOtpNotice(null);
                }}
                className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                  loginMethod === "OTP"
                    ? "text-slate-900"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {loginMethod === "OTP" && (
                  <motion.span
                    layoutId="login-method-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-lg bg-white shadow-2xs"
                  />
                )}
                <Smartphone className="h-3.5 w-3.5" />
                {emailOtpActive ? "OTP Only" : "OTP Login (Optional)"}
              </button>
            </div>

            <form
              onSubmit={
                loginMethod === "PASSWORD"
                  ? handlePasswordLogin
                  : handleRequestLoginOtp
              }
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor={identifierInputId}
                  className="block text-sm font-medium text-slate-700"
                >
                  Email address or mobile number
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id={identifierInputId}
                    name="identifier"
                    type="text"
                    autoComplete="username"
                    required
                    disabled={isBusy}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@gmail.com or +919876543210"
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
                      onClick={() => setIdentifier(emailSuggestion)}
                      className="font-bold text-amber-900 underline underline-offset-2 hover:text-emerald-700"
                    >
                      Fix typo
                    </button>
                  </div>
                )}
              </div>

              {loginMethod === "PASSWORD" ? (
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={passwordInputId}
                      className="block text-sm font-medium text-slate-700"
                    >
                      Password
                    </label>
                    <Link
                      href={forgotHref}
                      className="text-xs font-semibold text-emerald-700 transition hover:text-emerald-800 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative mt-1.5">
                    <input
                      id={passwordInputId}
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      disabled={isBusy}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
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
              ) : (
                <div>
                  <span className="block text-xs font-semibold text-slate-600">
                    Deliver verification code via
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {(["EMAIL", "SMS"] as const).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        disabled={isBusy}
                        onClick={() => setOtpChannel(ch)}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                          otpChannel === ch
                            ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {ch === "EMAIL" ? "Email OTP" : "Mobile SMS OTP"}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting || navigating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {navigating
                      ? "Opening Workspace..."
                      : loginMethod === "PASSWORD" && !emailOtpActive
                        ? "Signing in..."
                        : "Sending Login OTP..."}
                  </>
                ) : (
                  <>
                    {loginMethod === "PASSWORD"
                      ? emailOtpActive
                        ? "Verify & Send Login OTP"
                        : "Sign in to Workspace"
                      : "Send Login OTP"}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
            </motion.div>
          ) : (
            /* REGISTRATION VIEW */
            <motion.form
              key="register-view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              onSubmit={handleRegisterSubmit}
              className="mt-5 space-y-4"
            >
            <div>
              <label
                htmlFor={nameInputId}
                className="block text-sm font-medium text-slate-700"
              >
                Full name
              </label>
              <input
                id={nameInputId}
                name="name"
                type="text"
                autoComplete="name"
                required
                disabled={isBusy}
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor={emailInputId}
                className="block text-sm font-medium text-slate-700"
              >
                Email address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  id={emailInputId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  disabled={isBusy}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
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
              <label
                htmlFor={mobileInputId}
                className="block text-sm font-medium text-slate-700"
              >
                Mobile number{" "}
                <span className="text-xs font-normal text-slate-400">
                  (optional)
                </span>
              </label>
              <div className="relative mt-1.5">
                <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  id={mobileInputId}
                  name="mobileNumber"
                  type="tel"
                  autoComplete="tel"
                  disabled={isBusy}
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="+919876543210 or 9876543210"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={passwordInputId}
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id={passwordInputId}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  disabled={isBusy}
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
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

              {password.length > 0 && (
                <div className="mt-2">
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-1 rounded-full transition-colors ${
                          passwordStrength.score >= step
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
                  htmlFor={confirmPasswordInputId}
                  className="block text-sm font-medium text-slate-700"
                >
                  Confirm password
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
                  id={confirmPasswordInputId}
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  disabled={isBusy}
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-3.5 pr-10 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50"
                />
                <button
                  type="button"
                  aria-label={
                    showConfirmPassword ? "Hide password" : "Show password"
                  }
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute right-2.5 top-2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {emailOtpActive && (
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5">
                <p className="text-xs font-semibold text-emerald-900">
                  Server OTP verification required on every sign up
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(["EMAIL", "SMS"] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      disabled={isBusy}
                      onClick={() => setOtpChannel(ch)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        otpChannel === ch
                          ? "border-emerald-600 bg-white text-emerald-800 shadow-2xs"
                          : "border-slate-200 bg-white/70 text-slate-600 hover:bg-white"
                      }`}
                    >
                      {ch === "EMAIL" ? "Gmail / Email OTP" : "Mobile SMS OTP"}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting || navigating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {navigating
                    ? "Opening Workspace..."
                    : emailOtpActive
                      ? "Sending Verification OTP..."
                      : "Creating account..."}
                </>
              ) : (
                <>
                  {emailOtpActive ? "Send Verification OTP" : "Create Account"}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </motion.form>
          )}
        </AnimatePresence>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            or preview immediately
          </span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <button
          type="button"
          onClick={handleDemoLogin}
          disabled={isBusy}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {demoLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {demoLoading
            ? "Signing in to Demo..."
            : navigating
              ? "Opening Workspace..."
              : "Continue with Demo Account"}
        </button>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>
            {emailOtpActive
              ? activeEmailProvider === "GMAIL_SMTP"
                ? "Gmail OTP Gateway active · Encrypted database sessions"
                : "Email OTP Gateway active · Encrypted database sessions"
              : "Encrypted database sessions · Works with or without OTP"}
          </span>
        </div>
      </div>
    </motion.div>
  );
}
