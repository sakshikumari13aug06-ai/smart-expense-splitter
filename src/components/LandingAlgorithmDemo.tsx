"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Plus,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  analyzeGroupLedger,
  computeEqualShares,
  formatCents,
  type LedgerExpenseInput,
  type LedgerMemberInput,
} from "@/lib/accounting";

type ScenarioKey = "goa" | "flatmates" | "circular";

interface DemoExpenseItem extends LedgerExpenseInput {
  label: string;
}

const PRESET_SCENARIOS: Record<
  ScenarioKey,
  {
    label: string;
    members: LedgerMemberInput[];
    expenses: DemoExpenseItem[];
  }
> = {
  goa: {
    label: "Goa Villa Trip",
    members: [
      { id: "m1", displayName: "Aarav" },
      { id: "m2", displayName: "Priya" },
      { id: "m3", displayName: "Rohan" },
      { id: "m4", displayName: "Ananya" },
    ],
    expenses: [
      {
        id: "e1",
        paidByMemberId: "m1",
        label: "Candolim Villa Stay",
        amountCents: 1600000, // ₹16,000.00
        category: "LODGING",
        incurredAt: "2026-11-20",
        shares: computeEqualShares(1600000, ["m1", "m2", "m3", "m4"]),
      },
      {
        id: "e2",
        paidByMemberId: "m2",
        label: "Groceries & Breakfast",
        amountCents: 460000, // ₹4,600.00
        category: "GROCERIES",
        incurredAt: "2026-11-21",
        shares: computeEqualShares(460000, ["m1", "m2", "m3", "m4"]),
      },
      {
        id: "e3",
        paidByMemberId: "m3",
        label: "Self-Drive SUV & Petrol",
        amountCents: 540000, // ₹5,400.00
        category: "TRANSPORT",
        incurredAt: "2026-11-21",
        shares: computeEqualShares(540000, ["m1", "m2", "m3", "m4"]),
      },
    ],
  },
  flatmates: {
    label: "Flatmates (INR)",
    members: [
      { id: "m1", displayName: "Aarav" },
      { id: "m2", displayName: "Priya" },
      { id: "m3", displayName: "Rohan" },
      { id: "m4", displayName: "Ananya" },
    ],
    expenses: [
      {
        id: "f1",
        paidByMemberId: "m1",
        label: "Monthly Flat Rent",
        amountCents: 2400000, // ₹24,000.00
        category: "LODGING",
        incurredAt: "2026-11-01",
        shares: computeEqualShares(2400000, ["m1", "m2", "m3", "m4"]),
      },
      {
        id: "f2",
        paidByMemberId: "m2",
        label: "ACT Fibernet Wi-Fi",
        amountCents: 149900, // ₹1,499.00
        category: "UTILITIES",
        incurredAt: "2026-11-05",
        shares: computeEqualShares(149900, ["m1", "m2", "m3", "m4"]),
      },
      {
        id: "f3",
        paidByMemberId: "m3",
        label: "BESCOM Electricity Bill",
        amountCents: 342000, // ₹3,420.00
        category: "UTILITIES",
        incurredAt: "2026-11-12",
        shares: computeEqualShares(342000, ["m1", "m2", "m3", "m4"]),
      },
      {
        id: "f4",
        paidByMemberId: "m4",
        label: "Cook & Monthly Ration",
        amountCents: 420000, // ₹4,200.00
        category: "GROCERIES",
        incurredAt: "2026-11-16",
        shares: computeEqualShares(420000, ["m1", "m2", "m3", "m4"]),
      },
    ],
  },
  circular: {
    label: "Circular Debt Cycle",
    members: [
      { id: "m1", displayName: "Aarav" },
      { id: "m2", displayName: "Priya" },
      { id: "m3", displayName: "Rohan" },
      { id: "m4", displayName: "Ananya" },
    ],
    expenses: [
      {
        id: "c1",
        paidByMemberId: "m1",
        label: "Aarav paid Priya's train ticket",
        amountCents: 125000, // ₹1,250.00
        category: "TRANSPORT",
        incurredAt: "2026-11-20",
        shares: [{ memberId: "m2", owedCents: 125000 }],
      },
      {
        id: "c2",
        paidByMemberId: "m2",
        label: "Priya covered Rohan's dinner",
        amountCents: 125000,
        category: "FOOD",
        incurredAt: "2026-11-21",
        shares: [{ memberId: "m3", owedCents: 125000 }],
      },
      {
        id: "c3",
        paidByMemberId: "m3",
        label: "Rohan paid Ananya's concert pass",
        amountCents: 125000,
        category: "ENTERTAINMENT",
        incurredAt: "2026-11-21",
        shares: [{ memberId: "m4", owedCents: 125000 }],
      },
      {
        id: "c4",
        paidByMemberId: "m4",
        label: "Ananya covered Aarav's cafe tab",
        amountCents: 125000,
        category: "FOOD",
        incurredAt: "2026-11-22",
        shares: [{ memberId: "m1", owedCents: 125000 }],
      },
    ],
  },
};

export function LandingAlgorithmDemo() {
  const [scenarioKey, setScenarioKey] = useState<ScenarioKey>("goa");
  const [extraExpenses, setExtraExpenses] = useState<DemoExpenseItem[]>([]);
  const [quickPayerId, setQuickPayerId] = useState("m4");

  const scenario = PRESET_SCENARIOS[scenarioKey];
  const combinedExpenses = useMemo(
    () => [...scenario.expenses, ...extraExpenses],
    [scenario.expenses, extraExpenses],
  );

  const analysis = useMemo(
    () => analyzeGroupLedger(scenario.members, combinedExpenses, []),
    [scenario.members, combinedExpenses],
  );

  function selectScenario(key: ScenarioKey) {
    setScenarioKey(key);
    setExtraExpenses([]);
  }

  function addQuickExpense(label: string, amountCents: number, category: string) {
    const id = `extra-${Date.now()}-${extraExpenses.length}`;
    const memberIds = scenario.members.map((m) => m.id);
    setExtraExpenses((prev) => [
      ...prev,
      {
        id,
        paidByMemberId: quickPayerId,
        label,
        amountCents,
        category,
        incurredAt: "2026-11-24",
        shares: computeEqualShares(amountCents, memberIds),
      },
    ]);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-3xl border border-slate-200/90 bg-white/95 p-5 shadow-2xl shadow-slate-200/60 backdrop-blur sm:p-7"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <span className="text-sm font-bold text-slate-900">
              Live INR Greedy Settlement Simulator
            </span>
            <p className="text-xs text-slate-500">
              Switch presets or add a ₹ bill to watch transfers re-optimize live
            </p>
          </div>
        </div>

        <div className="relative inline-flex rounded-xl bg-slate-100 p-1">
          {(Object.keys(PRESET_SCENARIOS) as ScenarioKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => selectScenario(key)}
              className={`relative z-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                scenarioKey === key
                  ? "text-slate-900"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {scenarioKey === key && (
                <motion.span
                  layoutId="landingScenarioPill"
                  transition={{ type: "spring", stiffness: 450, damping: 32 }}
                  className="absolute inset-0 -z-10 rounded-lg bg-white shadow-xs"
                />
              )}
              {PRESET_SCENARIOS[key].label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Simulator Grid */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Left: Input Group Bills */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-slate-50/80 p-4 lg:col-span-6">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Group Expenses (INR)
              </p>
              <span className="tabular-nums text-xs font-bold text-slate-800">
                Total: {formatCents(analysis.totalExpenseCents, "INR")}
              </span>
            </div>

            <ul className="mt-3 space-y-2">
              <AnimatePresence initial={false}>
                {combinedExpenses.map((exp) => {
                  const payer =
                    scenario.members.find((m) => m.id === exp.paidByMemberId)
                      ?.displayName ?? "";
                  return (
                    <motion.li
                      key={exp.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ duration: 0.22 }}
                      className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm shadow-2xs"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate font-semibold text-slate-900">
                          {exp.label}
                        </p>
                        <p className="text-xs text-slate-500">Paid by {payer}</p>
                      </div>
                      <span className="shrink-0 tabular-nums font-bold text-slate-900">
                        {formatCents(exp.amountCents, "INR")}
                      </span>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          </div>

          {/* Interactive quick-add bar */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3">
            <select
              aria-label="Select payer for quick expense"
              value={quickPayerId}
              onChange={(e) => setQuickPayerId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-500"
            >
              {scenario.members.map((m) => (
                <option key={m.id} value={m.id}>
                  Paid by {m.displayName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => addQuickExpense("Beach Dinner", 180000, "FOOD")}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              ₹1,800 Dinner
            </button>
            <button
              type="button"
              onClick={() => addQuickExpense("Airport Auto / Cab", 85000, "TRANSPORT")}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              ₹850 Cab
            </button>
            {extraExpenses.length > 0 && (
              <button
                type="button"
                onClick={() => setExtraExpenses([])}
                className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Right: Optimal Settlement Transfers + Net Position Chips */}
        <div className="flex flex-col justify-between rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/40 p-4 lg:col-span-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Minimum Transfers To Settle
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 tabular-nums">
                {analysis.naiveTransactionCount} pairwise →{" "}
                {analysis.simplifiedTransactionCount} optimal
              </span>
            </div>

            {analysis.simplifiedTransfers.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-white p-4 text-sm font-semibold text-emerald-700 shadow-2xs"
              >
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                Cycle canceled completely! ₹0.00 transfers needed.
              </motion.div>
            ) : (
              <ul className="mt-3 space-y-2.5">
                <AnimatePresence initial={false}>
                  {analysis.simplifiedTransfers.map((t) => (
                    <motion.li
                      key={`${t.fromMemberId}-${t.toMemberId}`}
                      layout
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.25 }}
                      className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-white px-4 py-3 text-sm shadow-2xs"
                    >
                      <div className="flex items-center gap-2 font-semibold text-slate-800">
                        <span className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700">
                          {t.fromName}
                        </span>
                        <ArrowRight className="animate-flow-arrow h-4 w-4 text-emerald-600" />
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                          {t.toName}
                        </span>
                      </div>
                      <span className="tabular-nums text-base font-extrabold text-emerald-700">
                        {formatCents(t.amountCents, "INR")}
                      </span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </div>

          {/* Per-Member Net Balance Chips */}
          <div className="mt-5 border-t border-emerald-200/60 pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Member Net Positions (Zero-Sum Invariant)
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {analysis.memberBalances.map((m) => (
                <div
                  key={m.memberId}
                  className="rounded-xl border border-slate-200/70 bg-white px-2.5 py-2 text-center"
                >
                  <p className="truncate text-xs font-semibold text-slate-700">
                    {m.displayName}
                  </p>
                  <p
                    className={`mt-0.5 tabular-nums text-xs font-bold ${
                      m.netCents > 0
                        ? "text-emerald-700"
                        : m.netCents < 0
                          ? "text-rose-600"
                          : "text-slate-500"
                    }`}
                  >
                    {m.netCents > 0
                      ? `+${formatCents(m.netCents, "INR")}`
                      : m.netCents < 0
                        ? `-${formatCents(-m.netCents, "INR")}`
                        : "₹0.00"}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
