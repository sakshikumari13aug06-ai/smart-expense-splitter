"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Calculator, Globe2, ImagePlus, ListPlus, Loader2, Percent, Plus, ReceiptText, Trash2, X } from "lucide-react";
import {
  computeEqualShares,
  computeExactShares,
  computeItemizedShares,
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
import { enqueueOfflineExpense } from "@/lib/offline-queue";
import { GroupCalculatorModal } from "./GroupCalculatorModal";

interface ExpenseModalProps {
  groupId: string;
  currency: string;
  members: GroupWorkspaceData["members"];
  defaultPayerId: string;
  editingExpense: GroupWorkspaceData["expenses"][number] | null;
  initialAmount?: string;
  initialSplitType?: SplitType;
  onClose: () => void;
  onSaved: () => void;
  onQueuedOffline?: () => void;
}

export function ExpenseModal({
  groupId,
  currency,
  members,
  defaultPayerId,
  editingExpense,
  initialAmount,
  initialSplitType,
  onClose,
  onSaved,
  onQueuedOffline,
}: ExpenseModalProps) {
  const [description, setDescription] = useState(
    editingExpense?.description ?? "",
  );
  const [amount, setAmount] = useState(
    editingExpense
      ? formatCentsPlain(editingExpense.amountCents)
      : (initialAmount ?? ""),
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
    (editingExpense?.splitType as SplitType) ?? initialSplitType ?? "EQUAL",
  );
  const [showCalculator, setShowCalculator] = useState(false);
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(
    editingExpense?.receiptDataUrl ?? null,
  );
  const [processingReceipt, setProcessingReceipt] = useState(false);
  const [showTaxHelper, setShowTaxHelper] = useState(false);
  const [subtotalInput, setSubtotalInput] = useState("");
  const [taxPercentInput, setTaxPercentInput] = useState("5");
  const [tipInput, setTipInput] = useState("0");

  // Multi-currency FX conversion
  const [showFxConverter, setShowFxConverter] = useState(
    Boolean(editingExpense?.originalCurrency),
  );
  const [fxCurrency, setFxCurrency] = useState<string>(
    editingExpense?.originalCurrency ?? (currency === "USD" ? "INR" : "USD"),
  );
  const [fxOriginalAmount, setFxOriginalAmount] = useState<string>(
    editingExpense?.originalAmountCents
      ? formatCentsPlain(editingExpense.originalAmountCents)
      : "",
  );
  const [fxRateInput, setFxRateInput] = useState<string>(
    editingExpense?.fxRateScale
      ? (editingExpense.fxRateScale / 10000).toString()
      : currency === "INR"
        ? "85.50"
        : "1.00",
  );

  // Itemized receipt bill splitter helper
  const [showItemizedHelper, setShowItemizedHelper] = useState(false);
  const [itemRows, setItemRows] = useState<
    { id: string; name: string; price: string; participantIds: string[] }[]
  >([
    {
      id: "item_1",
      name: "",
      price: "",
      participantIds: members.map((m) => m.id),
    },
  ]);
  const [itemTaxPct, setItemTaxPct] = useState("5");
  const [itemTip, setItemTip] = useState("0");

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
      return {
        valid: false,
        message: "Enter a valid positive total amount first.",
        map: {} as Record<string, number>,
        parsedAmountCents: 0,
        allocatedCents: 0,
        differenceCents: 0,
        equalMinCents: 0,
        equalMaxCents: 0,
        equalHasRemainder: false,
        invalidManualIds: [] as string[],
      };
    }

    if (splitType === "EQUAL") {
      try {
        const shares = computeEqualShares(parsedAmountCents, participantIds);
        const map: Record<string, number> = {};
        let minCents = Infinity;
        let maxCents = 0;
        for (const s of shares) {
          map[s.memberId] = s.owedCents;
          if (s.owedCents < minCents) minCents = s.owedCents;
          if (s.owedCents > maxCents) maxCents = s.owedCents;
        }
        const count = shares.length;
        const hasRemainder = maxCents > minCents;
        const message = hasRemainder
          ? `Divided equally across ${count} member${count === 1 ? "" : "s"} (${formatCents(minCents, currency)}–${formatCents(maxCents, currency)}, remaining paise distributed fairly so total equals ${formatCents(parsedAmountCents, currency)}).`
          : `Each member pays ${formatCents(minCents, currency)} (${count} member${count === 1 ? "" : "s"} = ${formatCents(parsedAmountCents, currency)}).`;
        return {
          valid: true,
          message,
          map,
          parsedAmountCents,
          allocatedCents: parsedAmountCents,
          differenceCents: 0,
          equalMinCents: minCents === Infinity ? 0 : minCents,
          equalMaxCents: maxCents,
          equalHasRemainder: hasRemainder,
          invalidManualIds: [] as string[],
        };
      } catch (err) {
        return {
          valid: false,
          message: (err as Error).message,
          map: {} as Record<string, number>,
          parsedAmountCents,
          allocatedCents: 0,
          differenceCents: parsedAmountCents,
          equalMinCents: 0,
          equalMaxCents: 0,
          equalHasRemainder: false,
          invalidManualIds: [] as string[],
        };
      }
    }

    if (splitType === "EXACT") {
      const invalidManualIds: string[] = [];
      const map: Record<string, number> = {};
      let allocatedCents = 0;

      for (const m of members) {
        const raw = (exactValues[m.id] ?? "").trim();
        if (raw === "") {
          map[m.id] = 0;
          continue;
        }
        try {
          const valCents = parseCurrencyToCents(raw);
          map[m.id] = valCents;
          allocatedCents += valCents;
        } catch {
          invalidManualIds.push(m.id);
          map[m.id] = 0;
        }
      }

      const differenceCents = parsedAmountCents - allocatedCents;

      if (invalidManualIds.length > 0) {
        return {
          valid: false,
          message:
            "Enter valid non-negative numbers (up to 2 decimal places) for every member.",
          map,
          parsedAmountCents,
          allocatedCents,
          differenceCents,
          equalMinCents: 0,
          equalMaxCents: 0,
          equalHasRemainder: false,
          invalidManualIds,
        };
      }

      if (allocatedCents <= 0) {
        return {
          valid: false,
          message: `Allocate ${formatCents(parsedAmountCents, currency)} across at least one member.`,
          map,
          parsedAmountCents,
          allocatedCents,
          differenceCents,
          equalMinCents: 0,
          equalMaxCents: 0,
          equalHasRemainder: false,
          invalidManualIds,
        };
      }

      if (differenceCents > 0) {
        return {
          valid: false,
          message: `Remaining ${formatCents(differenceCents, currency)} must be allocated before saving (${formatCents(allocatedCents, currency)} of ${formatCents(parsedAmountCents, currency)} assigned).`,
          map,
          parsedAmountCents,
          allocatedCents,
          differenceCents,
          equalMinCents: 0,
          equalMaxCents: 0,
          equalHasRemainder: false,
          invalidManualIds,
        };
      }

      if (differenceCents < 0) {
        return {
          valid: false,
          message: `Distributed total exceeds the expense by ${formatCents(-differenceCents, currency)} (${formatCents(allocatedCents, currency)} vs ${formatCents(parsedAmountCents, currency)}).`,
          map,
          parsedAmountCents,
          allocatedCents,
          differenceCents,
          equalMinCents: 0,
          equalMaxCents: 0,
          equalHasRemainder: false,
          invalidManualIds,
        };
      }

      try {
        const entries = members.map((m) => ({
          memberId: m.id,
          owedCents: map[m.id] ?? 0,
        }));
        const shares = computeExactShares(parsedAmountCents, entries);
        const verifiedMap: Record<string, number> = {};
        for (const s of shares) verifiedMap[s.memberId] = s.owedCents;
        return {
          valid: true,
          message: `Manual shares match the expense total (${formatCents(parsedAmountCents, currency)}).`,
          map: verifiedMap,
          parsedAmountCents,
          allocatedCents,
          differenceCents: 0,
          equalMinCents: 0,
          equalMaxCents: 0,
          equalHasRemainder: false,
          invalidManualIds,
        };
      } catch (err) {
        return {
          valid: false,
          message: (err as Error).message,
          map,
          parsedAmountCents,
          allocatedCents,
          differenceCents,
          equalMinCents: 0,
          equalMaxCents: 0,
          equalHasRemainder: false,
          invalidManualIds,
        };
      }
    }

    // PERCENT
    try {
      const entries = members.map((m) => ({
        memberId: m.id,
        basisPoints: Math.round(
          (Number.parseFloat(percentValues[m.id] || "0") || 0) * 100,
        ),
      }));
      const shares = computePercentShares(parsedAmountCents, entries);
      const map: Record<string, number> = {};
      for (const s of shares) map[s.memberId] = s.owedCents;
      return {
        valid: true,
        message: "Percentages sum to 100.00%.",
        map,
        parsedAmountCents,
        allocatedCents: parsedAmountCents,
        differenceCents: 0,
        equalMinCents: 0,
        equalMaxCents: 0,
        equalHasRemainder: false,
        invalidManualIds: [] as string[],
      };
    } catch (err) {
      return {
        valid: false,
        message: (err as Error).message,
        map: {} as Record<string, number>,
        parsedAmountCents,
        allocatedCents: 0,
        differenceCents: parsedAmountCents,
        equalMinCents: 0,
        equalMaxCents: 0,
        equalHasRemainder: false,
        invalidManualIds: [] as string[],
      };
    }
  }, [
    amount,
    currency,
    splitType,
    participantIds,
    exactValues,
    percentValues,
    members,
  ]);

  function fillEqualIntoManual() {
    let parsedCents = 0;
    try {
      parsedCents = parsePositiveCurrencyToCents(amount);
    } catch {
      return;
    }
    const targetIds =
      participantIds.length > 0 ? participantIds : members.map((m) => m.id);
    const shares = computeEqualShares(parsedCents, targetIds);
    const next: Record<string, string> = {};
    for (const m of members) {
      next[m.id] = "0.00";
    }
    for (const s of shares) {
      next[s.memberId] = formatCentsPlain(s.owedCents);
    }
    setExactValues(next);
  }

  function clearManualValues() {
    const next: Record<string, string> = {};
    for (const m of members) {
      next[m.id] = "0.00";
    }
    setExactValues(next);
  }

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

  function applyTaxAndTipTotal() {
    const base = Number.parseFloat(subtotalInput) || 0;
    const taxPct = Number.parseFloat(taxPercentInput) || 0;
    const tip = Number.parseFloat(tipInput) || 0;
    if (base <= 0) return;
    const computed = base * (1 + taxPct / 100) + tip;
    setAmount(computed.toFixed(2));
    setShowTaxHelper(false);
  }

  async function handleReceiptUpload(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setError("Please choose a PNG, JPEG, or WebP receipt image.");
      return;
    }
    setError(null);
    setProcessingReceipt(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Could not read receipt file."));
        reader.readAsDataURL(file);
      });

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Unsupported image format."));
        el.src = dataUrl;
      });

      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setReceiptDataUrl(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const compressed = canvas.toDataURL("image/jpeg", 0.72);
      if (compressed.length > 520_000) {
        setError("Receipt image is still too large after compression. Choose a smaller photo.");
        return;
      }
      setReceiptDataUrl(compressed);
    } catch (err) {
      setError((err as Error).message || "Failed to process receipt image.");
    } finally {
      setProcessingReceipt(false);
    }
  }

  function applyFxConversion() {
    const orig = Number.parseFloat(fxOriginalAmount) || 0;
    const rate = Number.parseFloat(fxRateInput) || 0;
    if (orig <= 0 || rate <= 0) {
      setError("Enter a valid foreign amount and conversion rate.");
      return;
    }
    setError(null);
    setAmount((orig * rate).toFixed(2));
  }

  function applyItemizedSplit() {
    setError(null);
    try {
      const parsedItems = itemRows.map((row) => ({
        name: row.name.trim() || "Item",
        amountCents: parsePositiveCurrencyToCents(row.price),
        participantIds: row.participantIds,
      }));
      const taxPct = Number.parseFloat(itemTaxPct) || 0;
      const tipCents = itemTip.trim() ? parseCurrencyToCents(itemTip) : 0;
      const result = computeItemizedShares({
        items: parsedItems,
        taxPercent: taxPct,
        tipCents,
        memberIds: members.map((m) => m.id),
      });

      const nextExact: Record<string, string> = {};
      for (const s of result.shares) {
        nextExact[s.memberId] = formatCentsPlain(s.owedCents);
      }
      setAmount(formatCentsPlain(result.totalCents));
      setExactValues(nextExact);
      setSplitType("EXACT");
      setShowItemizedHelper(false);
    } catch (err) {
      setError((err as Error).message || "Check itemized prices & participants.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!previewResult.valid) {
      setError(previewResult.message);
      return;
    }

    setSaving(true);
    const payload = {
      description,
      category,
      amount,
      paidByMemberId,
      splitType,
      incurredAt: new Date(`${incurredAt}T12:00:00Z`).toISOString(),
      originalCurrency:
        showFxConverter && fxCurrency !== currency && fxOriginalAmount.trim()
          ? fxCurrency
          : null,
      originalAmount:
        showFxConverter && fxCurrency !== currency && fxOriginalAmount.trim()
          ? fxOriginalAmount.trim()
          : null,
      fxRate:
        showFxConverter && fxCurrency !== currency && fxRateInput.trim()
          ? fxRateInput.trim()
          : null,
      receiptDataUrl,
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

    try {
      if (
        !editingExpense &&
        typeof navigator !== "undefined" &&
        navigator.onLine === false
      ) {
        enqueueOfflineExpense({
          groupId,
          payload,
          description: description.trim() || "Offline expense",
          amount,
        });
        onQueuedOffline?.();
        return;
      }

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
      if (!editingExpense) {
        enqueueOfflineExpense({
          groupId,
          payload,
          description: description.trim() || "Offline expense",
          amount,
        });
        onQueuedOffline?.();
        return;
      }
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
              <div className="flex items-center justify-between gap-2">
                <label className="block text-sm font-medium text-slate-700">
                  Total ({currency})
                </label>
                <button
                  type="button"
                  onClick={() => setShowCalculator(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
                  title="Open bill calculator"
                >
                  <Calculator className="h-3 w-3" />
                  Calc
                </button>
              </div>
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

          {/* Foreign Currency Conversion + Itemized Line-Item Splitter */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Globe2 className="h-3.5 w-3.5 text-emerald-700" />
                  Foreign Currency FX
                </span>
                <button
                  type="button"
                  onClick={() => setShowFxConverter((prev) => !prev)}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  {showFxConverter ? "Hide" : "Convert"}
                </button>
              </div>
              {showFxConverter && (
                <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                  <select
                    value={fxCurrency}
                    onChange={(e) => setFxCurrency(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs outline-none"
                  >
                    {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={fxOriginalAmount}
                    onChange={(e) => setFxOriginalAmount(e.target.value)}
                    placeholder="Orig amt"
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs outline-none"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={fxRateInput}
                    onChange={(e) => setFxRateInput(e.target.value)}
                    placeholder={`Rate -> ${currency}`}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={applyFxConversion}
                    className="col-span-3 rounded-lg bg-[#0B1411] py-1.5 text-[11px] font-semibold text-white hover:bg-[#13221D]"
                  >
                    Convert {fxCurrency} to {currency}
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <ListPlus className="h-3.5 w-3.5 text-emerald-700" />
                  Itemized Line-Item Split
                </span>
                <button
                  type="button"
                  onClick={() => setShowItemizedHelper((prev) => !prev)}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  {showItemizedHelper ? "Hide" : "Split by item"}
                </button>
              </div>
              {showItemizedHelper && (
                <div className="mt-2.5 space-y-2">
                  <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                    {itemRows.map((row, idx) => (
                      <div
                        key={row.id}
                        className="rounded-lg border border-slate-200 bg-white p-2 space-y-1.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) =>
                              setItemRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, name: e.target.value } : r,
                                ),
                              )
                            }
                            placeholder={`Item ${idx + 1}`}
                            className="flex-1 rounded border border-slate-200 px-2 py-1 text-xs outline-none"
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            value={row.price}
                            onChange={(e) =>
                              setItemRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, price: e.target.value } : r,
                                ),
                              )
                            }
                            placeholder="Price"
                            className="w-20 rounded border border-slate-200 px-2 py-1 text-xs text-right tabular-nums outline-none"
                          />
                          {itemRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setItemRows((prev) => prev.filter((r) => r.id !== row.id))
                              }
                              className="p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {members.map((m) => {
                            const active = row.participantIds.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() =>
                                  setItemRows((prev) =>
                                    prev.map((r) =>
                                      r.id === row.id
                                        ? {
                                            ...r,
                                            participantIds: active
                                              ? r.participantIds.filter((id) => id !== m.id)
                                              : [...r.participantIds, m.id],
                                          }
                                        : r,
                                    ),
                                  )
                                }
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  active
                                    ? "bg-[#0B1411] text-white"
                                    : "bg-slate-100 text-slate-500"
                                }`}
                              >
                                {m.displayName.split(" ")[0]}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setItemRows((prev) => [
                          ...prev,
                          {
                            id: `item_${Date.now()}`,
                            name: "",
                            price: "",
                            participantIds: members.map((m) => m.id),
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                    >
                      <Plus className="h-3 w-3" />
                      Add item
                    </button>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={itemTaxPct}
                      onChange={(e) => setItemTaxPct(e.target.value)}
                      placeholder="Tax %"
                      className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={itemTip}
                      onChange={(e) => setItemTip(e.target.value)}
                      placeholder="Tip"
                      className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={applyItemizedSplit}
                    className="w-full rounded-lg bg-emerald-600 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                  >
                    Apply Line Items to Exact Split
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Subtotal + GST/Tax Helper & Receipt Photo Attachment */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Percent className="h-3.5 w-3.5 text-emerald-700" />
                  GST / Tax &amp; Tip Helper
                </span>
                <button
                  type="button"
                  onClick={() => setShowTaxHelper((prev) => !prev)}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  {showTaxHelper ? "Hide" : "Calculate total"}
                </button>
              </div>
              {showTaxHelper && (
                <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={subtotalInput}
                    onChange={(e) => setSubtotalInput(e.target.value)}
                    placeholder="Subtotal"
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-emerald-600"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={taxPercentInput}
                    onChange={(e) => setTaxPercentInput(e.target.value)}
                    placeholder="Tax %"
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-emerald-600"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={tipInput}
                    onChange={(e) => setTipInput(e.target.value)}
                    placeholder="Tip"
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={applyTaxAndTipTotal}
                    className="col-span-3 rounded-lg bg-[#0B1411] py-1.5 text-[11px] font-semibold text-white hover:bg-[#13221D]"
                  >
                    Apply Computed Bill Total
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <ReceiptText className="h-3.5 w-3.5 text-emerald-700" />
                  Bill Receipt Photo
                </span>
                {receiptDataUrl && (
                  <button
                    type="button"
                    onClick={() => setReceiptDataUrl(null)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                )}
              </div>

              {receiptDataUrl ? (
                <div className="mt-2 flex items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={receiptDataUrl}
                    alt="Receipt preview"
                    className="h-10 w-10 rounded-lg border border-slate-200 object-cover"
                  />
                  <span className="text-[11px] font-medium text-emerald-700">
                    Receipt compressed &amp; attached
                  </span>
                </div>
              ) : (
                <label className="mt-2 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-emerald-500 hover:text-[#0B1411]">
                  {processingReceipt ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5 text-emerald-700" />
                  )}
                  <span>{processingReceipt ? "Compressing..." : "Attach Receipt Image"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleReceiptUpload(e.target.files?.[0])}
                  />
                </label>
              )}
            </div>
          </div>

          {/* Expense Distribution Strategy */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-sm font-semibold text-slate-900">
                  Expense Distribution
                </span>
                <p className="text-xs text-slate-500">
                  Switch between Equal and Manual distribution before saving
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSplitType("PERCENT")}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  splitType === "PERCENT"
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                By %
              </button>
            </div>

            {/* Option A vs Option B Cards */}
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSplitType("EQUAL")}
                className={`rounded-xl border p-3 text-left transition ${
                  splitType === "EQUAL"
                    ? "border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="text-xs font-bold text-slate-900">
                  Equal Distribution
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600">
                  Divide evenly with fair paise rounding
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSplitType("EXACT")}
                className={`rounded-xl border p-3 text-left transition ${
                  splitType === "EXACT"
                    ? "border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="text-xs font-bold text-slate-900">
                  Manual Distribution
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600">
                  Enter custom {currencySymbol} amount per member
                </div>
              </button>
            </div>

            {splitType === "EQUAL" && previewResult.valid && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-emerald-900">
                  Each Member Pays
                </span>
                <span className="text-sm font-bold text-emerald-800 tabular-nums">
                  {previewResult.equalHasRemainder
                    ? `${formatCents(previewResult.equalMinCents, currency)} – ${formatCents(previewResult.equalMaxCents, currency)}`
                    : formatCents(previewResult.equalMinCents, currency)}
                </span>
              </div>
            )}

            {splitType === "EXACT" && (
              <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Original Total
                    </div>
                    <div className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatCents(previewResult.parsedAmountCents, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Distributed Total
                    </div>
                    <div
                      data-testid="manual-distributed-total"
                      className="text-xs font-bold text-slate-900 tabular-nums"
                    >
                      {formatCents(previewResult.allocatedCents, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      {previewResult.differenceCents < 0
                        ? "Excess"
                        : previewResult.differenceCents === 0 &&
                            previewResult.parsedAmountCents > 0
                          ? "Status"
                          : "Remaining"}
                    </div>
                    <div
                      data-testid="manual-difference"
                      className={`text-xs font-bold tabular-nums ${
                        previewResult.valid
                          ? "text-emerald-700"
                          : previewResult.differenceCents < 0
                            ? "text-rose-600"
                            : "text-amber-700"
                      }`}
                    >
                      {previewResult.parsedAmountCents <= 0
                        ? "—"
                        : previewResult.differenceCents === 0 &&
                            previewResult.invalidManualIds.length === 0
                          ? "Matched ✓"
                          : formatCents(
                              Math.abs(previewResult.differenceCents),
                              currency,
                            )}
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-end gap-3 border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={fillEqualIntoManual}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Fill equal amounts
                  </button>
                  <button
                    type="button"
                    onClick={clearManualValues}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 hover:underline"
                  >
                    Clear all
                  </button>
                </div>
              </div>
            )}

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
                const hasInvalidManual =
                  splitType === "EXACT" &&
                  previewResult.invalidManualIds.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/70 bg-white px-3 py-2"
                  >
                    {splitType === "EQUAL" ? (
                      <label className="flex flex-1 cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
                        <input
                          type="checkbox"
                          checked={participantIds.includes(m.id)}
                          onChange={() => toggleParticipant(m.id)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span>{m.displayName}</span>
                      </label>
                    ) : (
                      <span className="flex-1 text-sm font-medium text-slate-800">
                        {m.displayName}
                      </span>
                    )}

                    {splitType === "EXACT" && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-400">
                          {currencySymbol}
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={`Manual share for ${m.displayName}`}
                          value={exactValues[m.id] ?? "0"}
                          onChange={(e) =>
                            setExactValues((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          className={`w-28 rounded-lg border px-2.5 py-1 text-right text-sm tabular-nums outline-none focus:border-emerald-500 ${
                            hasInvalidManual
                              ? "border-rose-400 bg-rose-50"
                              : "border-slate-300"
                          }`}
                        />
                      </div>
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
                      {splitType === "EXACT"
                        ? hasInvalidManual
                          ? "Invalid"
                          : formatCents(computedCents, currency)
                        : previewResult.valid
                          ? formatCents(computedCents, currency)
                          : "—"}
                    </span>
                  </div>
                );
              })}
            </div>

            <div
              data-testid="split-validation-message"
              className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                previewResult.valid
                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {previewResult.message}
            </div>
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
              disabled={saving || !previewResult.valid}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingExpense ? "Save Changes" : "Add Expense"}
            </button>
          </div>
        </form>
      </motion.div>

      {showCalculator && (
        <GroupCalculatorModal
          currency={currency}
          onClose={() => setShowCalculator(false)}
          onUseAmount={(val) => {
            setAmount(val);
            setShowCalculator(false);
          }}
        />
      )}
    </motion.div>
  );
}
