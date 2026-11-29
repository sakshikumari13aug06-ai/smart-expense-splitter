"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  PieChart,
  Receipt,
  Sparkles,
} from "lucide-react";

const SCENES = [
  { id: "bills", label: "Split Bills" },
  { id: "settle", label: "Smart Settle" },
  { id: "insights", label: "Insights" },
] as const;

export function AppShowcaseAnimation() {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setSceneIndex((prev) => (prev + 1) % SCENES.length);
    }, 3600);
    return () => clearInterval(timer);
  }, [paused]);

  const activeScene = SCENES[sceneIndex];

  return (
    <MotionConfig reducedMotion="user">
      <div
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className="relative mx-auto w-full max-w-lg"
      >
        {/* Ambient glow */}
        <div className="pointer-events-none absolute -inset-4 rounded-[2.5rem] bg-gradient-to-tr from-emerald-400/20 via-teal-300/15 to-indigo-400/20 blur-2xl" />

        {/* Floating top-right status pill */}
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -right-2 -top-4 z-20 hidden sm:flex items-center gap-2 rounded-2xl border border-emerald-200/80 bg-white/95 px-3.5 py-2 shadow-lg shadow-emerald-900/5 backdrop-blur"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
          </span>
          <div className="leading-tight">
            <p className="text-[11px] font-bold text-slate-900">Balanced</p>
            <p className="text-[10px] font-medium text-emerald-700 tabular-nums">
              +₹5,700 owed to you
            </p>
          </div>
        </motion.div>

        {/* Main App Card */}
        <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white/95 p-5 shadow-2xl shadow-slate-300/40 backdrop-blur sm:p-6">
          {/* App Window Header */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-sm font-bold text-white shadow-sm">
                ₹
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Goa Weekend Trip
                </p>
                <p className="text-[11px] text-slate-500">5 friends · INR</p>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-full bg-slate-100 p-1">
              {SCENES.map((scene, idx) => (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => setSceneIndex(idx)}
                  className={`relative rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    sceneIndex === idx
                      ? "text-slate-900"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {sceneIndex === idx && (
                    <motion.span
                      layoutId="showcaseScenePill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-white shadow-2xs"
                    />
                  )}
                  <span className="relative z-10">{scene.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Animated Scene Stage */}
          <div className="mt-5 min-h-[252px]">
            <AnimatePresence mode="wait">
              {activeScene.id === "bills" && (
                <motion.div
                  key="bills"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-3"
                >
                  {[
                    {
                      title: "Beach Villa Stay",
                      payer: "Paid by Aarav",
                      amount: "₹28,500",
                      tag: "Lodging",
                      color: "bg-indigo-500",
                    },
                    {
                      title: "Self-Drive SUV & Fuel",
                      payer: "Paid by Rohan",
                      amount: "₹7,240",
                      tag: "Travel",
                      color: "bg-sky-500",
                    },
                    {
                      title: "Beach Shack Dinner",
                      payer: "Paid by Ananya",
                      amount: "₹5,450",
                      tag: "Dining",
                      color: "bg-emerald-500",
                    },
                  ].map((item, idx) => (
                    <motion.div
                      key={item.title}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.28, delay: idx * 0.08 }}
                      className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-9 w-9 items-center justify-center rounded-xl text-white ${item.color}`}
                        >
                          <Receipt className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {item.title}
                          </p>
                          <p className="text-xs text-slate-500">
                            {item.payer} · {item.tag}
                          </p>
                        </div>
                      </div>
                      <span className="tabular-nums text-sm font-extrabold text-slate-900">
                        {item.amount}
                      </span>
                    </motion.div>
                  ))}
                </motion.div>
              )}

              {activeScene.id === "settle" && (
                <motion.div
                  key="settle"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                      Simplified Settlement Plan
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 shadow-2xs">
                      Only 2 transfers
                    </span>
                  </div>

                  {[
                    { from: "Rohan", to: "Aarav", amount: "₹4,200" },
                    { from: "Kabir", to: "Priya", amount: "₹2,150" },
                  ].map((transfer, idx) => (
                    <motion.div
                      key={transfer.from}
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3, delay: idx * 0.1 }}
                      className="flex items-center justify-between rounded-2xl border border-emerald-200/80 bg-white px-4 py-3.5 shadow-2xs"
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                          {transfer.from}
                        </span>
                        <ArrowRight className="animate-flow-arrow h-4 w-4 text-emerald-600" />
                        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                          {transfer.to}
                        </span>
                      </div>
                      <span className="tabular-nums text-base font-extrabold text-emerald-700">
                        {transfer.amount}
                      </span>
                    </motion.div>
                  ))}

                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.3 }}
                    className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-200 bg-emerald-50/40 py-2.5 text-xs font-semibold text-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Tap Settle Up to clear balances instantly
                  </motion.div>
                </motion.div>
              )}

              {activeScene.id === "insights" && (
                <motion.div
                  key="insights"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                      <PieChart className="h-4 w-4 text-indigo-600" />
                      Category Breakdown
                    </div>
                    <span className="tabular-nums text-xs font-bold text-slate-900">
                      ₹56,655 Total
                    </span>
                  </div>

                  <div className="space-y-3">
                    {[
                      { label: "Lodging", pct: 50, amount: "₹28,500", color: "bg-indigo-500" },
                      { label: "Travel", pct: 18, amount: "₹9,840", color: "bg-sky-500" },
                      { label: "Dining & Fun", pct: 23, amount: "₹13,450", color: "bg-emerald-500" },
                      { label: "Groceries", pct: 9, amount: "₹4,865", color: "bg-amber-500" },
                    ].map((cat, idx) => (
                      <div key={cat.label}>
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-700">
                            {cat.label}
                          </span>
                          <span className="tabular-nums font-bold text-slate-900">
                            {cat.amount} ({cat.pct}%)
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${cat.pct}%` }}
                            transition={{
                              duration: 0.55,
                              delay: idx * 0.08,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            className={`h-full rounded-full ${cat.color}`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-4 w-4 text-indigo-600" />
                      PDF &amp; CSV Summary Ready
                    </span>
                    <span className="text-emerald-700">1-Click Export</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Progress Dots */}
          <div className="mt-4 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-3">
            {SCENES.map((scene, idx) => (
              <button
                key={scene.id}
                type="button"
                aria-label={`Show ${scene.label}`}
                onClick={() => setSceneIndex(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  sceneIndex === idx
                    ? "w-6 bg-emerald-600"
                    : "w-1.5 bg-slate-300 hover:bg-slate-400"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
