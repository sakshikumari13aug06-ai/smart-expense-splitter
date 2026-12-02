"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, Calculator, Check, Copy, Delete, X } from "lucide-react";
import { SUPPORTED_CURRENCIES } from "@/lib/accounting";
import {
  applyCalculatorOperator,
  clearCalculator,
  deleteCalculatorDigit,
  evaluateCalculator,
  INITIAL_CALCULATOR_STATE,
  inputCalculatorDecimal,
  inputCalculatorDigit,
  resolveCalculatorExpenseAmount,
  type CalcOperator,
  type CalculatorState,
} from "@/lib/calculator";

interface GroupCalculatorModalProps {
  currency: string;
  onClose: () => void;
  onUseAmount: (amountStr: string) => void;
}

export function GroupCalculatorModal({
  currency,
  onClose,
  onUseAmount,
}: GroupCalculatorModalProps) {
  const [calc, setCalc] = useState<CalculatorState>(INITIAL_CALCULATOR_STATE);
  const [copied, setCopied] = useState(false);

  const currencyMeta =
    SUPPORTED_CURRENCIES[currency as keyof typeof SUPPORTED_CURRENCIES] ??
    SUPPORTED_CURRENCIES.INR;

  const resolvedAmount = resolveCalculatorExpenseAmount(calc);

  function pressDigit(digit: string) {
    setCalc((prev) => inputCalculatorDigit(prev, digit));
  }

  function pressDecimal() {
    setCalc((prev) => inputCalculatorDecimal(prev));
  }

  function pressDelete() {
    setCalc((prev) => deleteCalculatorDigit(prev));
  }

  function pressClear() {
    setCalc(clearCalculator());
  }

  function pressOperator(op: CalcOperator) {
    setCalc((prev) => applyCalculatorOperator(prev, op));
  }

  function pressEqual() {
    setCalc((prev) => evaluateCalculator(prev));
  }

  function handleUseAmount() {
    const amount = resolveCalculatorExpenseAmount(calc);
    if (!amount) return;
    onUseAmount(amount);
  }

  async function handleCopy() {
    if (!resolvedAmount) return;
    try {
      await navigator.clipboard.writeText(resolvedAmount);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in non-HTTPS contexts; ignore silently.
    }
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        setCalc((prev) => inputCalculatorDigit(prev, e.key));
        return;
      }
      if (e.key === ".") {
        e.preventDefault();
        setCalc((prev) => inputCalculatorDecimal(prev));
        return;
      }
      if (e.key === "+") {
        e.preventDefault();
        setCalc((prev) => applyCalculatorOperator(prev, "+"));
        return;
      }
      if (e.key === "-") {
        e.preventDefault();
        setCalc((prev) => applyCalculatorOperator(prev, "-"));
        return;
      }
      if (e.key === "*") {
        e.preventDefault();
        setCalc((prev) => applyCalculatorOperator(prev, "×"));
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        setCalc((prev) => applyCalculatorOperator(prev, "÷"));
        return;
      }
      if (e.key === "Enter" || e.key === "=") {
        e.preventDefault();
        setCalc((prev) => evaluateCalculator(prev));
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        setCalc((prev) => deleteCalculatorDigit(prev));
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key.toLowerCase() === "c") {
        e.preventDefault();
        setCalc(clearCalculator());
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const operatorActive = (op: CalcOperator) =>
    calc.pendingOperator === op && calc.waitingForOperand && !calc.error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Expense Calculator"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.18 }}
        className="w-full max-w-xs overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:max-w-sm"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Calculator className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Bill Calculator
              </h2>
              <p className="text-[11px] text-slate-500">
                Calculate &amp; send directly to Add Expense
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calculator"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5">
          {/* Display Screen */}
          <div className="rounded-2xl bg-slate-900 px-4 py-4 text-right text-white shadow-inner">
            <div
              data-testid="calculator-expression"
              className="min-h-4 truncate text-xs font-medium text-slate-400 tabular-nums"
            >
              {calc.expression || "Enter numbers or use keyboard"}
            </div>
            <div
              data-testid="calculator-display"
              className={`mt-1 truncate font-mono text-3xl font-bold tracking-tight tabular-nums ${
                calc.error ? "text-rose-400" : "text-white"
              }`}
            >
              {calc.display}
            </div>
            {calc.error ? (
              <p className="mt-1 text-xs font-medium text-rose-300">
                {calc.error}
              </p>
            ) : (
              <p className="mt-1 text-xs font-medium text-emerald-300 tabular-nums">
                {resolvedAmount
                  ? `Ready to fill: ${currencyMeta.symbol}${resolvedAmount}`
                  : `Positive ${currencyMeta.code} result can be used as expense`}
              </p>
            )}
          </div>

          {/* Keypad */}
          <div className="mt-4 grid grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={pressClear}
              aria-label="Clear"
              className="col-span-2 flex h-12 items-center justify-center rounded-xl bg-rose-50 text-sm font-bold text-rose-700 transition hover:bg-rose-100 active:scale-95"
            >
              C
            </button>
            <button
              type="button"
              onClick={pressDelete}
              aria-label="Delete last digit"
              className="flex h-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition hover:bg-slate-200 active:scale-95"
            >
              <Delete className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => pressOperator("÷")}
              aria-label="Divide"
              className={`flex h-12 items-center justify-center rounded-xl text-lg font-bold transition active:scale-95 ${
                operatorActive("÷")
                  ? "bg-emerald-600 text-white"
                  : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              }`}
            >
              ÷
            </button>

            {["7", "8", "9"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => pressDigit(d)}
                className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-base font-semibold text-slate-900 shadow-2xs transition hover:bg-slate-50 active:scale-95"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => pressOperator("×")}
              aria-label="Multiply"
              className={`flex h-12 items-center justify-center rounded-xl text-lg font-bold transition active:scale-95 ${
                operatorActive("×")
                  ? "bg-emerald-600 text-white"
                  : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              }`}
            >
              ×
            </button>

            {["4", "5", "6"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => pressDigit(d)}
                className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-base font-semibold text-slate-900 shadow-2xs transition hover:bg-slate-50 active:scale-95"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => pressOperator("-")}
              aria-label="Subtract"
              className={`flex h-12 items-center justify-center rounded-xl text-lg font-bold transition active:scale-95 ${
                operatorActive("-")
                  ? "bg-emerald-600 text-white"
                  : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              }`}
            >
              -
            </button>

            {["1", "2", "3"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => pressDigit(d)}
                className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-base font-semibold text-slate-900 shadow-2xs transition hover:bg-slate-50 active:scale-95"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => pressOperator("+")}
              aria-label="Add"
              className={`flex h-12 items-center justify-center rounded-xl text-lg font-bold transition active:scale-95 ${
                operatorActive("+")
                  ? "bg-emerald-600 text-white"
                  : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              }`}
            >
              +
            </button>

            <button
              type="button"
              onClick={() => pressDigit("0")}
              className="col-span-2 flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-base font-semibold text-slate-900 shadow-2xs transition hover:bg-slate-50 active:scale-95"
            >
              0
            </button>
            <button
              type="button"
              onClick={pressDecimal}
              aria-label="Decimal point"
              className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-lg font-bold text-slate-900 shadow-2xs transition hover:bg-slate-50 active:scale-95"
            >
              .
            </button>
            <button
              type="button"
              onClick={pressEqual}
              aria-label="Equals"
              className="flex h-12 items-center justify-center rounded-xl bg-slate-900 text-lg font-bold text-white shadow-sm transition hover:bg-slate-800 active:scale-95"
            >
              =
            </button>
          </div>

          {/* Action Footer */}
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              disabled={!resolvedAmount}
              onClick={handleCopy}
              title="Copy calculated amount"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Copied" : "Copy"}
            </button>

            <button
              type="button"
              disabled={!resolvedAmount}
              onClick={handleUseAmount}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              Use Amount
              {resolvedAmount ? ` (${currencyMeta.symbol}${resolvedAmount})` : ""}
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
