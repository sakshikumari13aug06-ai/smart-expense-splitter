"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Mail,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

const FEATURE_CARDS = [
  {
    icon: IndianRupee,
    accent: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
    title: "Indian Rupee (₹) & Multi-Currency Precision",
    description:
      "Every amount is parsed and stored as integer minor units (paise/cents) with Indian lakh formatting (en-IN) so odd splits never lose a single paisa.",
  },
  {
    icon: Mail,
    accent: "bg-indigo-50 text-indigo-700 border-indigo-200/70",
    title: "Open Gmail & Password Auth + Invite Claiming",
    description:
      "Anyone can register and log in with their own valid Gmail or email and password, create isolated groups, or claim placeholder roommate slots via invite links.",
  },
  {
    icon: BarChart3,
    accent: "bg-sky-50 text-sky-700 border-sky-200/70",
    title: "Category Donut & Spend vs. Fair-Share Charts",
    description:
      "Interactive Recharts visualizations surface spending across Dining, Lodging, Groceries, Transport, and Utilities alongside daily spend velocity.",
  },
  {
    icon: FileSpreadsheet,
    accent: "bg-amber-50 text-amber-700 border-amber-200/70",
    title: "Formula-Safe CSV & Multi-Page PDF Reports",
    description:
      "Export itemized group summaries as clean PDF reports or RFC-4180 CSVs protected against spreadsheet formula injection (CWE-1236).",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Sign in with Gmail & Create a Group",
    detail:
      "Register with your Gmail and password, choose ₹ INR (or USD/EUR/GBP), and add roommates or travel buddies in seconds.",
    icon: Users,
  },
  {
    step: "02",
    title: "Log Bills with Equal, Exact, or % Splits",
    detail:
      "Split rent, Goa villas, or shared groceries evenly, by exact ₹ amounts, or by percentages using Hamilton largest-remainder allocation.",
    icon: Sparkles,
  },
  {
    step: "03",
    title: "Settle in ≤ N - 1 Transfers & Export",
    detail:
      "Settle suggested transfers in one click and export crisp PDF or CSV group summaries anytime.",
    icon: FileText,
  },
];

export function FeaturedHeroCopy({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-3xl"
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/90 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-2xs backdrop-blur">
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
        INR (₹) Native · Integer-Paise Accounting · O(N log N) Matching
      </div>

      <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
        Split group trips &amp; flat bills in{" "}
        <span className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 bg-clip-text text-transparent">
          minimum transfers
        </span>
        .
      </h1>

      <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
        Built for roommates, Goa trips, and shared households. Sign in with any
        valid Gmail &amp; password, track expenses in Indian Rupees (₹), visualize
        category breakdowns, and export audit-ready PDF &amp; CSV ledgers.
      </p>

      {children}

      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Any valid Gmail &amp; password
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Zero floating-point drift
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Instant PDF &amp; CWE-1236 CSV exports
        </span>
      </div>
    </motion.div>
  );
}

export function FeaturedShowcaseSections() {
  return (
    <>
      {/* 3-Step Workflow */}
      <section className="mt-16">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              How SettleFlow Works
            </span>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              From chaotic UPI screenshots to clean zero-sum settlements
            </h2>
          </div>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Create your account with Gmail
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {WORKFLOW_STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.35, delay: idx * 0.08 }}
                className="group relative rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs transition duration-300 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-lg"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-emerald-700">
                    STEP {item.step}
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition group-hover:bg-emerald-600 group-hover:text-white">
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.detail}
                </p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Feature Bento Grid */}
      <section className="mt-16">
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
            Production Architecture
          </span>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Engineered like a real financial product
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Every calculation, permission check, and export runs through strict
            server-side invariants and Zod validation.
          </p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {FEATURE_CARDS.map((card, idx) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: idx * 0.06 }}
                className="group rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs transition duration-300 hover:-translate-y-1 hover:shadow-lg"
              >
                <div
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border ${card.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">
                  {card.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {card.description}
                </p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Classy Footer CTA */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        className="mt-16 rounded-3xl bg-slate-900 px-6 py-10 text-white shadow-xl sm:px-10 sm:py-12"
      >
        <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Ready in under 30 seconds
            </div>
            <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Start splitting your next trip or flat bill in ₹ INR
            </h2>
            <p className="mt-2 max-w-xl text-sm text-slate-300">
              Sign in with your Gmail and password to create unlimited groups, or
              explore the pre-loaded Goa Villa Trip demo workspace first.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              Sign Up with Gmail
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Sign In
            </Link>
          </div>
        </div>
      </motion.section>
    </>
  );
}
