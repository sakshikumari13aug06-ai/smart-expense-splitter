"use client";

import { motion } from "framer-motion";

export function FeaturedHeroCopy({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-xl"
    >
      <div className="border-l-2 border-emerald-700 pl-3 text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-800">
        SettleFlow · INR Ledger &amp; Settlement Engine
      </div>

      <h1 className="mt-5 text-4xl font-bold tracking-[-0.035em] text-[#0B1411] sm:text-5xl lg:text-[54px] lg:leading-[1.06]">
        Split bills cleanly,{" "}
        <span className="text-emerald-700">settle in minimum transfers</span>.
      </h1>

      <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-[17px]">
        Share household and trip expenses in ₹ with equal or custom per-member
        splits, integrated group calculator, and clean CSV/PDF exports.
      </p>

      {children}

      <div className="mt-9 grid max-w-md grid-cols-3 gap-4 border-t border-slate-900/10 pt-5">
        <div>
          <p className="text-sm font-bold tracking-tight text-[#0B1411] tabular-nums">
            &le; N&minus;1
          </p>
          <p className="text-[11px] text-slate-500">Min transfers</p>
        </div>
        <div>
          <p className="text-sm font-bold tracking-tight text-[#0B1411] tabular-nums">
            1 Paise
          </p>
          <p className="text-[11px] text-slate-500">Exact accounting</p>
        </div>
        <div>
          <p className="text-sm font-bold tracking-tight text-[#0B1411]">
            CSV &amp; PDF
          </p>
          <p className="text-[11px] text-slate-500">Formula-safe audit</p>
        </div>
      </div>
    </motion.div>
  );
}
