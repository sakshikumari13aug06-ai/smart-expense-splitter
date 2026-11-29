"use client";

import { motion } from "framer-motion";

export function FeaturedHeroCopy({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-xl"
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-2xs backdrop-blur">
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
        Smart Expense Splitting in ₹ INR
      </div>

      <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[56px] lg:leading-[1.06]">
        Split bills cleanly,{" "}
        <span className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 bg-clip-text text-transparent">
          settle effortlessly
        </span>
        .
      </h1>

      <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
        Share trip and roommate expenses in ₹, track spending by category, and
        settle up with minimum transfers.
      </p>

      {children}
    </motion.div>
  );
}
