"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Scale,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { computePasswordStrength, detectEmailTypo } from "@/lib/auth-helpers";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const emptySubscribe = () => () => {};

function getSafeNextPath(): string {
  if (typeof window === "undefined") return "/dashboard";
  const nextPath = new URLSearchParams(window.location.search).get("next");
  return nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
    ? nextPath
    : "/dashboard";
}

function deriveNameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  const words = local
    .replace(/[._+-]+/g, " ")
    .replace(/\d+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "SettleFlow User";
  const formatted = words
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
  return formatted.length >= 2 ? formatted : `${formatted} User`;
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const uid = useId();
  const nameInputId = `${uid}-name`;
  const emailInputId = `${uid}-email`;
  const passwordInputId = `${uid}-password`;

  const searchStr = useSyncExternalStore(
    emptySubscribe,
    () => window.location.search,
    () => "",
  );
  const passwordWasReset = useMemo(
    () => new URLSearchParams(searchStr).get("reset") === "1",
    [searchStr],
  );

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [quickName, setQuickName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const isEmailValid = useMemo(() => EMAIL_RE.test(email.trim()), [email]);
  const isGmail = useMemo(
    () => email.trim().toLowerCase().endsWith("@gmail.com"),
    [email],
  );
  const emailSuggestion = useMemo(() => detectEmailTypo(email), [email]);
  const passwordStrength = useMemo(
    () => computePasswordStrength(password),
    [password],
  );

  async function readJsonSafe(
    res: Response,
  ): Promise<{ error?: string; code?: string }> {
    const raw = await res.text();
    try {
      return JSON.parse(raw) as { error?: string; code?: string };
    } catch {
      return {
        error: `Server returned an unexpected response (HTTP ${res.status}).`,
      };
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrorCode(null);
    setSubmitting(true);

    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login" ? { email, password } : { name, email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await readJsonSafe(res);
      if (!res.ok) {
        if (mode === "login" && json.code === "USER_NOT_FOUND") {
          setQuickName(deriveNameFromEmail(email));
        }
        if (mode === "register" && res.status === 409) {
          setErrorCode("EMAIL_EXISTS");
        } else {
          setErrorCode(json.code ?? null);
        }
        setError(json.error ?? "Authentication failed.");
        return;
      }

      setPassword("");
      setError(null);
      setErrorCode(null);
      router.replace(getSafeNextPath());
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickCreateAndSignIn() {
    setError(null);
    setSubmitting(true);
    try {
      const chosenName = quickName.trim() || deriveNameFromEmail(email);
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: chosenName,
          email,
          password,
        }),
      });
      const json = await readJsonSafe(res);
      if (!res.ok) {
        setErrorCode(null);
        setError(json.error ?? "Could not create account.");
        return;
      }
      setPassword("");
      setError(null);
      setErrorCode(null);
      router.replace(getSafeNextPath());
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickSignInExisting() {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await readJsonSafe(res);
      if (!res.ok) {
        setErrorCode(json.code ?? null);
        setError(json.error ?? "Could not sign in.");
        return;
      }
      setPassword("");
      setError(null);
      setErrorCode(null);
      router.replace(getSafeNextPath());
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin() {
    setError(null);
    setErrorCode(null);
    setDemoLoading(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      const json = await readJsonSafe(res);
      if (!res.ok) {
        setError(json.error ?? "Unable to sign into demo account.");
        return;
      }
      setPassword("");
      setError(null);
      setErrorCode(null);
      router.replace(getSafeNextPath());
      router.refresh();
    } catch {
      setError("Network error while launching demo.");
    } finally {
      setDemoLoading(false);
    }
  }

  const forgotHref = email.trim()
    ? `/forgot-password?email=${encodeURIComponent(email.trim())}`
    : "/forgot-password";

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
          {mode === "login"
            ? "Sign in with your email"
            : "Create your free account"}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Use any valid Gmail or email address and password to sync groups across
          devices.
        </p>
      </div>

      <div className="rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-xl shadow-slate-200/50 backdrop-blur sm:p-8">
        {/* Route-backed Sign In / Create Account Tabs */}
        <div className="relative grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <Link
            href="/login"
            className={`relative z-10 rounded-lg py-2 text-center text-xs font-bold transition ${
              mode === "login"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className={`relative z-10 rounded-lg py-2 text-center text-xs font-bold transition ${
              mode === "register"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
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
              key={`${error}-${errorCode ?? ""}`}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className={`mt-4 rounded-xl border px-3.5 py-3 text-sm ${
                errorCode === "USER_NOT_FOUND"
                  ? "border-emerald-200 bg-emerald-50/80 text-slate-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {mode === "login" && errorCode === "USER_NOT_FOUND" && isEmailValid ? (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-emerald-900">
                    New to SettleFlow? Create an account for{" "}
                    <span className="underline">{email.trim()}</span> right now:
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={quickName}
                      onChange={(e) => setQuickName(e.target.value)}
                      placeholder="Your name"
                      className="min-w-0 flex-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleQuickCreateAndSignIn}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Create &amp; Sign In
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <p>{error}</p>
                  {mode === "register" && errorCode === "EMAIL_EXISTS" && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleQuickSignInExisting}
                      className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
                    >
                      Sign in with this email &amp; password instead →
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === "register" && (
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
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor={emailInputId}
                className="block text-sm font-medium text-slate-700"
              >
                Gmail or email address
              </label>
              {isEmailValid && !emailSuggestion && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isGmail ? "Valid Gmail" : "Valid email"}
                </span>
              )}
            </div>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                id={emailInputId}
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="yourname@gmail.com"
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            {emailSuggestion && (
              <div className="mt-1.5 flex items-center justify-between rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 border border-amber-200/80">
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
                htmlFor={passwordInputId}
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              {mode === "login" && (
                <Link
                  href={forgotHref}
                  className="text-xs font-semibold text-emerald-700 transition hover:text-emerald-800 hover:underline"
                >
                  Forgot password?
                </Link>
              )}
            </div>
            <div className="relative mt-1.5">
              <input
                id={passwordInputId}
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                required
                minLength={mode === "register" ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "register" ? "Minimum 6 characters" : "Enter your password"
                }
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

            {mode === "register" && password.length > 0 && (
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

          <button
            type="submit"
            disabled={submitting || demoLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99] disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                {mode === "login"
                  ? "Sign in to Workspace"
                  : "Create Account & Continue"}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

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
          disabled={demoLoading || submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
        >
          {demoLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {demoLoading
            ? "Signing in to Demo..."
            : "Continue with Demo Account"}
        </button>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>Encrypted private workspace</span>
        </div>
      </div>
    </motion.div>
  );
}
