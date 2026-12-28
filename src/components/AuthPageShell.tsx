"use client";

import Link from "next/link";
import { MotionConfig, motion } from "framer-motion";
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  MailCheck,
  ReceiptIndianRupee,
  Scale,
  ShieldCheck,
  Sparkles,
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
      <div className="bg-fintech-mesh relative flex min-h-dvh flex-col overflow-x-hidden">
        {/* Subtle Animated Ambient Gradient Orbs */}
        <motion.div
          aria-hidden="true"
          animate={{ x: [0, 24, 0], y: [0, -18, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-emerald-300/20 blur-3xl"
        />
        <motion.div
          aria-hidden="true"
          animate={{ x: [0, -22, 0], y: [0, 20, 0] }}
          transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-indigo-300/15 blur-3xl"
        />

        {/* Compact Top Bar */}
        <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-5 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="group inline-flex items-center gap-2.5 text-slate-900"
          >
            <motion.div
              whileHover={{ rotate: -6, scale: 1.06 }}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-sm shadow-emerald-600/20"
            >
              <Scale className="h-5 w-5" />
            </motion.div>
            <span className="text-base font-bold tracking-tight">
              SettleFlow
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/85 px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-2xs backdrop-blur transition hover:bg-white hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
        </header>

        {/* Main Responsive Split Container */}
        <main className="relative z-10 mx-auto my-auto grid w-full max-w-6xl items-center gap-10 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-10">
          {/* Desktop Animated Welcome Column */}
          <div className="hidden lg:col-span-6 lg:flex lg:flex-col">
            <motion.div
              key={`pill-${mode}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EASE }}
              className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-200/90 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-2xs backdrop-blur"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              {isLogin ? "Welcome Back · Resume Workspace" : "Welcome · Quick Setup"}
            </motion.div>

            <motion.h2
              key={`heading-${mode}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.06, ease: EASE }}
              className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 xl:text-5xl xl:leading-[1.08]"
            >
              {isLogin ? (
                <>
                  Welcome back,{" "}
                  <span className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 bg-clip-text text-transparent">
                    your ledger awaits
                  </span>
                  .
                </>
              ) : (
                <>
                  Welcome to{" "}
                  <span className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 bg-clip-text text-transparent">
                    effortless group splits
                  </span>
                  .
                </>
              )}
            </motion.h2>

            <motion.p
              key={`sub-${mode}`}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.12, ease: EASE }}
              className="mt-4 max-w-lg text-base leading-relaxed text-slate-600"
            >
              {isLogin
                ? "Pick up right where you left off—review ₹ balances, split new group receipts Equally or Manually, and export clean PDF/CSV summaries."
                : "Verify once via our Gmail OTP Gateway, invite roommates or trip friends, and calculate minimum settlement transfers automatically."}
            </motion.p>

            {/* Staggered Floating Feature Cards */}
            <div className="mt-8 space-y-3.5 max-w-lg">
              {isLogin ? (
                <>
                  <motion.div
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.45, delay: 0.18, ease: EASE }}
                    whileHover={{ y: -2 }}
                    className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 shadow-sm backdrop-blur"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                        <ReceiptIndianRupee className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          Real-Time ₹ Net Balances
                        </p>
                        <p className="text-xs text-slate-500">
                          Greedy settlement solver reduces transfers to &le; N−1
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                      Synced
                    </span>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.45, delay: 0.26, ease: EASE }}
                    whileHover={{ y: -2 }}
                    className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 shadow-sm backdrop-blur"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                        <MailCheck className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          Gmail OTP Gateway Protected
                        </p>
                        <p className="text-xs text-slate-500">
                          6-digit single-use verification &amp; encrypted sessions
                        </p>
                      </div>
                    </div>
                    <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  </motion.div>
                </>
              ) : (
                <>
                  {[
                    {
                      icon: MailCheck,
                      tone: "bg-emerald-100 text-emerald-700",
                      title: "Gmail OTP Verification Gateway",
                      desc: "Instant 6-digit code dispatched to activate your verified account.",
                      badge: "Step 1",
                    },
                    {
                      icon: Calculator,
                      tone: "bg-teal-100 text-teal-700",
                      title: "Equal & Manual Splits + Calculator",
                      desc: "Paise-accurate equal division or custom per-member ₹ amounts.",
                      badge: "Step 2",
                    },
                    {
                      icon: Sparkles,
                      tone: "bg-indigo-100 text-indigo-700",
                      title: "One-Click Settlement & Exports",
                      desc: "Invite members by link and download formula-safe CSV/PDF ledgers.",
                      badge: "Step 3",
                    },
                  ].map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <motion.div
                        key={item.title}
                        initial={{ opacity: 0, x: -16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          duration: 0.45,
                          delay: 0.16 + idx * 0.08,
                          ease: EASE,
                        }}
                        whileHover={{ y: -2 }}
                        className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 shadow-sm backdrop-blur"
                      >
                        <div className="flex items-center gap-3.5">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.tone}`}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500">{item.desc}</p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          {item.badge}
                        </span>
                      </motion.div>
                    );
                  })}
                </>
              )}
            </div>
          </div>

          {/* Auth Card Column */}
          <div className="flex justify-center lg:col-span-6 lg:justify-end">
            {children}
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
