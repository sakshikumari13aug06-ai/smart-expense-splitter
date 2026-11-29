"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import {
  computeEqualShares,
  computeExactShares,
  computePercentShares,
  EXPENSE_CATEGORIES,
  formatCents,
  formatCentsPlain,
  parseCurrencyToCents,
  parsePositiveCurrencyToCents,
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
  type SplitType,
} from "@/lib/accounting";
import type { GroupWorkspaceData } from "@/lib/groups";

interface ExpenseModalProps {
  groupId: string;
  currency: string;
  members: GroupWorkspaceData["members"];
  defaultPayerId: string;
  editingExpense: GroupWorkspaceData["expenses"][number] | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ExpenseModal({
  groupId,
  currency,
  members,
  defaultPayerId,
  editingExpense,
  onClose,
  onSaved,
}: ExpenseModalProps) {
  const [description, setDescription] = useState(
    editingExpense?.description ?? "",
  );
  const [amount, setAmount] = useState(
    editingExpense ? formatCentsPlain(editingExpense.amountCents) : "",
  );
  const [category, setCategory] = useState(
    editingExpense?.category ?? "FOOD",
  );
  const [paidByMemberId, setPaidByMemberId] = useState(
    editingExpense?.paidByMemberId ?? defaultPayerId,
  );
  const [incurredAt, setIncurredAt] = useState(
    editingExpense
      ? editingExpense.incurredAt.slice(0, 10)
      : new Date().toISOString().slice(0, 10),
  );
  const [splitType, setSplitType] = useState<SplitType>(
    (editingExpense?.splitType as SplitType) ?? "EQUAL",
  );

  const [participantIds, setParticipantIds] = useState<string[]>(() => {
    if (editingExpense && editingExpense.shares.length > 0) {
      return editingExpense.shares.map((s) => s.memberId);
    }
    return members.map((m) => m.id);
  });

  const [exactValues, setExactValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const m of members) {
      const share = editingExpense?.shares.find((s) => s.memberId === m.id);
      initial[m.id] = share ? formatCentsPlain(share.owedCents) : "0.00";
    }
    return initial;
  });

  const [percentValues, setPercentValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    const even = members.length > 0 ? (100 / members.length).toFixed(2) : "0";
    for (const m of members) {
      const share = editingExpense?.shares.find((s) => s.memberId === m.id);
      if (share && share.basisPoints !== null) {
        initial[m.id] = (share.basisPoints / 100).toFixed(2);
      } else if (share && editingExpense && editingExpense.amountCents > 0) {
        initial[m.id] = (
          (share.owedCents / editingExpense.amountCents) *
          100
        ).toFixed(2);
      } else if (editingExpense) {
        initial[m.id] = "0";
      } else {
        initial[m.id] = even;
      }
    }
    return initial;
  });

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const previewResult = useMemo(() => {
    let parsedAmountCents = 0;
    try {
      parsedAmountCents = parsePositiveCurrencyToCents(amount);
    } catch {
      return { valid: false, message: "Enter a valid positive total.", map: {} as Record<string, number> };
    }

    try {
      if (splitType === "EQUAL") {
        const shares = computeEqualShares(parsedAmountCents, participantIds);
        const map: Record<string, number> = {};
        for (const s of shares) map[s.memberId] = s.owedCents;
        return { valid: true, message: "Penny-exact equal split ready.", map };
      }

      if (splitType === "EXACT") {
        const entries = members.map((m) => ({
          memberId: m.id,
          owedCents: parseCurrencyToCents(exactValues[m.id] || "0"),
        }));
        const shares = computeExactShares(parsedAmountCents, entries);
        const map: Record<string, number> = {};
        for (const s of shares) map[s.memberId] = s.owedCents;
        return { valid: true, message: "Exact amounts balance to 0.00 difference.", map };
      }

      // PERCENT
      const entries = members.map((m) => ({
        memberId: m.id,
        basisPoints: Math.round((Number.parseFloat(percentValues[m.id] || "0") || 0) * 100),
      }));
      const shares = computePercentShares(parsedAmountCents, entries);
      const map: Record<string, number> = {};
      for (const s of shares) map[s.memberId] = s.owedCents;
      return { valid: true, message: "Percentages sum to 100.00%.", map };
    } catch (err) {
      return {
        valid: false,
        message: (err as Error).message,
        map: {} as Record<string, number>,
      };
    }
  }, [amount, splitType, participantIds, exactValues, percentValues, members]);

  function toggleParticipant(memberId: string) {
    setParticipantIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId],
    );
  }

  function applyEvenPercents() {
    if (members.length === 0) return;
    const baseBps = Math.floor(10000 / members.length);
    const rem = 10000 % members.length;
    const next: Record<string, string> = {};
    members.forEach((m, idx) => {
      const bps = baseBps + (idx < rem ? 1 : 0);
      next[m.id] = (bps / 100).toFixed(2);
    });
    setPercentValues(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!previewResult.valid) {
      setError(previewResult.message);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        description,
        category,
        amount,
        paidByMemberId,
        splitType,
        incurredAt: new Date(`${incurredAt}T12:00:00Z`).toISOString(),
        participantIds: splitType === "EQUAL" ? participantIds : undefined,
        exactShares:
          splitType === "EXACT"
            ? members.map((m) => ({
                memberId: m.id,
                amount: exactValues[m.id] || "0",
              }))
            : undefined,
        percentShares:
          splitType === "PERCENT"
            ? members.map((m) => ({
                memberId: m.id,
                percent: Number.parseFloat(percentValues[m.id] || "0") || 0,
              }))
            : undefined,
      };

      const url = editingExpense
        ? `/api/groups/${groupId}/expenses/${editingExpense.id}`
        : `/api/groups/${groupId}/expenses`;

      const res = await fetch(url, {
        method: editingExpense ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to save expense.");
        return;
      }

      onSaved();
    } catch {
      setError("Network error saving expense.");
    } finally {
      setSaving(false);
    }
  }

  const currencySymbol =
    currency in SUPPORTED_CURRENCIES
      ? SUPPORTED_CURRENCIES[currency as CurrencyCode].symbol
      : currency;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-900">
            {editingExpense ? "Edit Expense" : "Log New Expense"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Description
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Cabin groceries, Dinner at Osteria"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Total ({currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold tabular-nums outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Paid by
              </label>
              <select
                value={paidByMemberId}
                onChange={(e) => setPaidByMemberId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Date
              </label>
              <input
                type="date"
                required
                value={incurredAt}
                onChange={(e) => setIncurredAt(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Category
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {Object.values(EXPENSE_CATEGORIES).map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategory(cat.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                    category === cat.key
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Split Strategy */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900">
                Split Strategy
              </span>
              <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5">
                {(["EQUAL", "EXACT", "PERCENT"] as SplitType[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSplitType(mode)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                      splitType === mode
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {mode === "EQUAL"
                      ? "Equal"
                      : mode === "EXACT"
                        ? `Exact (${currencySymbol})`
                        : "Percent (%)"}
                  </button>
                ))}
              </div>
            </div>

            {splitType === "PERCENT" && (
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={applyEvenPercents}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Distribute evenly (100%)
                </button>
              </div>
            )}

            <div className="mt-3 space-y-2">
              {members.map((m) => {
                const computedCents = previewResult.map[m.id] ?? 0;
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 border border-slate-200/70"
                  >
                    {splitType === "EQUAL" ? (
                      <label className="flex flex-1 cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
                        <input
                          type="checkbox"
                          checked={participantIds.includes(m.id)}
                          onChange={() => toggleParticipant(m.id)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        {m.displayName}
                      </label>
                    ) : (
                      <span className="flex-1 text-sm font-medium text-slate-800">
                        {m.displayName}
                      </span>
                    )}

                    {splitType === "EXACT" && (
                      <input
                        type="text"
                        inputMode="decimal"
                        value={exactValues[m.id] ?? "0"}
                        onChange={(e) =>
                          setExactValues((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                        className="w-28 rounded-lg border border-slate-300 px-2.5 py-1 text-right text-sm tabular-nums outline-none focus:border-emerald-500"
                      />
                    )}

                    {splitType === "PERCENT" && (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="100"
                          value={percentValues[m.id] ?? "0"}
                          onChange={(e) =>
                            setPercentValues((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          className="w-24 rounded-lg border border-slate-300 px-2.5 py-1 text-right text-sm tabular-nums outline-none focus:border-emerald-500"
                        />
                        <span className="text-xs text-slate-500">%</span>
                      </div>
                    )}

                    <span className="w-24 text-right text-xs font-semibold text-slate-700 tabular-nums">
                      {previewResult.valid
                        ? formatCents(computedCents, currency)
                        : "—"}
                    </span>
                  </div>
                );
              })}
            </div>

            <p
              className={`mt-3 text-xs font-medium ${
                previewResult.valid ? "text-emerald-700" : "text-amber-700"
              }`}
            >
              {previewResult.message}
            </p>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingExpense ? "Save Changes" : "Add Expense"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
