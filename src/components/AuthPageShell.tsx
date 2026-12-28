"use client";

import Link from "next/link";
import { MotionConfig, motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  Lock,
  MailCheck,
  Scale,
  ShieldCheck,
} from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;

export function AuthPageShell({
  mode,
  children,
}: {
  mode: "login" | "register";
  children: React.ReactNode;
}) {
  const isLogin = mode === "login";

  return (
    <MotionConfig reducedMotion="user">
      <div className="bg-fintech-mesh relative flex min-h-dvh flex-col">
        {/* Top Bar */}
        <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-5 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="group inline-flex items-center gap-2.5 text-[#0B1411]"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1411] text-emerald-400 shadow-2xs ring-1 ring-slate-900/10 transition group-hover:scale-[1.03]">
              <Scale className="h-4.5 w-4.5" />
            </div>
            <span className="text-[15px] font-bold tracking-[-0.02em]">
              SettleFlow
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900/10 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
        </header>

        {/* Split Editorial Workspace */}
        <main className="relative z-10 mx-auto my-auto grid w-full max-w-6xl items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          {/* Left Dark Architectural Brand Panel (Desktop) */}
          <motion.section
            key={`panel-${mode}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="bg-dark-grid hidden flex-col justify-between rounded-3xl border border-slate-900 p-9 text-white shadow-2xl shadow-slate-900/15 lg:col-span-6 lg:flex xl:p-11"
          >
            <div>
              <div className="inline-flex items-center gap-2 rounded-md border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {isLogin ? "Welcome Back" : "Welcome"}
              </div>

              <motion.h2
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.06, ease: EASE }}
                className="mt-5 text-3xl font-bold tracking-[-0.03em] text-white xl:text-[40px] xl:leading-[1.1]"
              >
                {isLogin
                  ? "Welcome back to your ₹ ledger."
                  : "Welcome to clean group accounting."}
              </motion.h2>

              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.12, ease: EASE }}
                className="mt-4 max-w-md text-sm leading-relaxed text-slate-300"
              >
                {isLogin
                  ? "Sign in with your verified Gmail or mobile account to check real-time balances, split new receipts, and settle up in minimum transfers."
                  : "Verify your Gmail via our 6-digit OTP Gateway, create shared trip or household ledgers, and track every rupee to exact paise precision."}
              </motion.p>
            </div>

            {/* Clean Architectural Cards */}
            <div className="mt-10 space-y-3">
              {isLogin ? (
                <>
                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, delay: 0.18, ease: EASE }}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5"
                  >
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Active Ledger Sample
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-white">
                        Indiranagar Flat 4B · 4 members
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                      +₹3,420.00
                    </span>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, delay: 0.25, ease: EASE }}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <MailCheck className="h-4 w-4 text-emerald-400" />
                      <span className="text-xs font-medium text-slate-200">
                        Gmail OTP Gateway · Expiring 6-digit verification
                      </span>
                    </div>
                    <Lock className="h-3.5 w-3.5 text-slate-400" />
                  </motion.div>
                </>
              ) : (
                <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/[0.04]">
                  {[
                    {
                      num: "01",
                      title: "Register & Verify Gmail OTP",
                      detail: "6-digit single-use code dispatched directly via Gmail",
                    },
                    {
                      num: "02",
                      title: "Equal or Manual ₹ Splits",
                      detail: "Fair remainder rounding & built-in expense calculator",
                    },
                    {
                      num: "03",
                      title: "Minimal Settlement & Exports",
                      detail: "Greedy solver plus formula-safe CSV & PDF audit",
                    },
                  ].map((step, idx) => (
                    <motion.div
                      key={step.num}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        duration: 0.35,
                        delay: 0.16 + idx * 0.07,
                        ease: EASE,
                      }}
                      className="flex items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="flex items-center gap-3.5">
                        <span className="font-mono text-xs font-bold text-emerald-400">
                          {step.num}
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-white">
                            {step.title}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {step.detail}
                          </p>
                        </div>
                      </div>
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    </motion.div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-8 flex items-center gap-2 border-t border-white/10 pt-5 text-xs text-slate-400">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>Integer-cent accounting · Database-backed sessions</span>
            </div>
          </motion.section>

          {/* Right Form Column */}
          <div className="flex justify-center lg:col-span-6 lg:justify-end">
            {children}
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
