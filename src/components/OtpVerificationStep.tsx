"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, RefreshCw, ShieldCheck } from "lucide-react";

interface OtpVerificationStepProps {
  challengeId: string;
  channel: "EMAIL" | "SMS";
  maskedTarget: string;
  initialExpiresInSeconds: number;
  initialCooldownSeconds: number;
  submitLabel: string;
  onVerify: (challengeId: string, otp: string) => Promise<void>;
  onBack: () => void;
  onChallengeUpdated?: (next: {
    challengeId: string;
    expiresInSeconds: number;
    cooldownSeconds: number;
  }) => void;
}

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function OtpVerificationStep({
  challengeId,
  channel,
  maskedTarget,
  initialExpiresInSeconds,
  initialCooldownSeconds,
  submitLabel,
  onVerify,
  onBack,
  onChallengeUpdated,
}: OtpVerificationStepProps) {
  const [activeChallengeId, setActiveChallengeId] = useState(challengeId);
  const [otp, setOtp] = useState("");
  const [expiresLeft, setExpiresLeft] = useState(initialExpiresInSeconds);
  const [cooldownLeft, setCooldownLeft] = useState(initialCooldownSeconds);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setExpiresLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setCooldownLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const cleaned = otp.replace(/\D/g, "").slice(0, 6);
    if (cleaned.length !== 6) {
      setError("Please enter the 6-digit verification code.");
      return;
    }

    setSubmitting(true);
    try {
      await onVerify(activeChallengeId, cleaned);
    } catch (err) {
      setError((err as Error).message || "Verification failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (cooldownLeft > 0 || resending) return;
    setError(null);
    setInfo(null);
    setResending(true);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch("/api/auth/otp/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: activeChallengeId }),
        signal: controller.signal,
      });
      const raw = await res.text();
      let json: {
        error?: string;
        challengeId?: string;
        expiresInSeconds?: number;
        cooldownSeconds?: number;
        retryAfterSeconds?: number;
      } = {};
      try {
        json = JSON.parse(raw);
      } catch {
        setError(`Server error resending code (HTTP ${res.status}).`);
        return;
      }

      if (!res.ok) {
        if (json.retryAfterSeconds) {
          setCooldownLeft(json.retryAfterSeconds);
        }
        setError(json.error ?? "Unable to resend verification code.");
        return;
      }

      const nextId = json.challengeId ?? activeChallengeId;
      const nextExp = json.expiresInSeconds ?? 300;
      const nextCd = json.cooldownSeconds ?? 60;
      setActiveChallengeId(nextId);
      setExpiresLeft(nextExp);
      setCooldownLeft(nextCd);
      setOtp("");
      setInfo(
        `A fresh 6-digit code was sent via ${channel === "SMS" ? "SMS" : "email"} to ${maskedTarget}.`,
      );
      onChallengeUpdated?.({
        challengeId: nextId,
        expiresInSeconds: nextExp,
        cooldownSeconds: nextCd,
      });
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        setError("Resend request timed out. Please try again.");
      } else {
        setError("Network error resending verification code.");
      }
    } finally {
      window.clearTimeout(timer);
      setResending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-3 text-xs text-emerald-950">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            OTP Verification ({channel === "SMS" ? "SMS" : "Email"})
          </span>
          <span
            className={`tabular-nums font-semibold ${
              expiresLeft <= 30 ? "text-rose-600" : "text-emerald-800"
            }`}
          >
            {expiresLeft > 0 ? `Expires ${formatCountdown(expiresLeft)}` : "Expired"}
          </span>
        </div>
        <p className="mt-1 text-emerald-900/80">
          Enter the 6-digit code sent to <strong>{maskedTarget}</strong>.
        </p>
      </div>

      {info && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          {info}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="otp-code"
            className="block text-sm font-medium text-slate-700"
          >
            6-digit verification code
          </label>
          <input
            id="otp-code"
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.45em] text-slate-900 shadow-2xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || otp.length !== 6 || expiresLeft === 0}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              {submitLabel}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="flex items-center justify-between pt-1 text-xs">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Edit details
        </button>

        <button
          type="button"
          disabled={cooldownLeft > 0 || resending}
          onClick={handleResend}
          className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:text-emerald-800 disabled:cursor-not-allowed disabled:text-slate-400"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
          {cooldownLeft > 0 ? `Resend OTP in ${cooldownLeft}s` : "Resend OTP"}
        </button>
      </div>
    </div>
  );
}
