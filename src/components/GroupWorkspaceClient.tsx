"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  EXPENSE_CATEGORIES,
  formatCents,
  SUPPORTED_CURRENCIES,
  type ExpenseCategory,
  type SplitType,
} from "@/lib/accounting";
import { copyTextCrossPlatform } from "@/lib/clipboard";
import type { GroupWorkspaceData } from "@/lib/groups";
import { ExpenseModal } from "./ExpenseModal";
import { GroupAnalyticsCharts } from "./GroupAnalyticsCharts";
import { GroupCalculatorModal } from "./GroupCalculatorModal";
import { QrCanvas } from "./QrCanvas";
import { SettlementModal } from "./SettlementModal";

type ActiveTab = "expenses" | "balances" | "settlements" | "settings";

export function GroupWorkspaceClient({
  workspace,
}: {
  workspace: GroupWorkspaceData;
}) {
  const router = useRouter();
  const { group, currentMember, members, expenses, settlements, analysis } =
    workspace;

  const [activeTab, setActiveTab] = useState<ActiveTab>("expenses");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  // Modals & action states
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<
    GroupWorkspaceData["expenses"][number] | null
  >(null);
  const [showCalculatorModal, setShowCalculatorModal] = useState(false);
  const [calculatorPrefillAmount, setCalculatorPrefillAmount] = useState<
    string | null
  >(null);
  const [selectedDistributionMode, setSelectedDistributionMode] =
    useState<SplitType>("EQUAL");
  const [showSettlementModal, setShowSettlementModal] = useState(false);
  const [settlementPrefill, setSettlementPrefill] = useState<{
    fromMemberId: string;
    toMemberId: string;
    amountCents: number;
  } | null>(null);

  const [copiedInvite, setCopiedInvite] = useState(false);
  const [showQrInvite, setShowQrInvite] = useState(false);
  const [inviteShareUrl, setInviteShareUrl] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add Member form
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [addingMember, setAddingMember] = useState(false);

  // Settings form
  const [settingsName, setSettingsName] = useState(group.name);
  const [settingsDesc, setSettingsDesc] = useState(group.description ?? "");
  const [settingsCurrency, setSettingsCurrency] = useState(group.currency);
  const [savingSettings, setSavingSettings] = useState(false);

  const myBalance = useMemo(
    () =>
      analysis.memberBalances.find((b) => b.memberId === currentMember.id)
        ?.netCents ?? 0,
    [analysis.memberBalances, currentMember.id],
  );

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (categoryFilter !== "ALL" && exp.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        exp.description.toLowerCase().includes(q) ||
        exp.paidByName.toLowerCase().includes(q)
      );
    });
  }, [expenses, searchQuery, categoryFilter]);

  function refreshWorkspace() {
    router.refresh();
  }

  async function resolveShareableInviteUrl(): Promise<string> {
    const origin = window.location.origin;
    if (origin.includes("localhost") || origin.includes("127.0.0.1")) {
      try {
        const res = await fetch("/api/network-url");
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.urls) && json.urls[0]) {
            return `${json.urls[0]}/join/${group.inviteToken}`;
          }
        }
      } catch {
        // Fallback to browser origin
      }
    }
    return `${origin}/join/${group.inviteToken}`;
  }

  async function handleCopyInvite() {
    const url = await resolveShareableInviteUrl();
    const ok = await copyTextCrossPlatform(url);
    if (ok) {
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } else {
      setInviteShareUrl(url);
      setShowQrInvite(true);
    }
  }

  async function handleOpenQrInvite() {
    const url = await resolveShareableInviteUrl();
    setInviteShareUrl(url);
    setShowQrInvite(true);
  }

  async function handleNativeShareInvite() {
    const url = await resolveShareableInviteUrl();
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Join "${group.name}" on SettleFlow`,
          text: `Split expenses in ${group.currency} with our group:`,
          url,
        });
        return;
      } catch {
        // User canceled or share unsupported -> open QR fallback
      }
    }
    setInviteShareUrl(url);
    setShowQrInvite(true);
  }

  async function handleDeleteExpense(expenseId: string) {
    if (!window.confirm("Delete this expense and recalculate all group balances?")) {
      return;
    }
    setActionError(null);
    setBusyId(expenseId);
    try {
      const res = await fetch(
        `/api/groups/${group.id}/expenses/${expenseId}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error ?? "Failed to delete expense.");
        return;
      }
      refreshWorkspace();
    } catch {
      setActionError("Network error deleting expense.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteSettlement(settlementId: string) {
    if (!window.confirm("Remove this recorded settlement?")) {
      return;
    }
    setActionError(null);
    setBusyId(settlementId);
    try {
      const res = await fetch(
        `/api/groups/${group.id}/settlements/${settlementId}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error ?? "Failed to remove settlement.");
        return;
      }
      refreshWorkspace();
    } catch {
      setActionError("Network error removing settlement.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setAddingMember(true);
    try {
      const res = await fetch(`/api/groups/${group.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: newMemberName,
          email: newMemberEmail,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error ?? "Failed to add member.");
        return;
      }
      setNewMemberName("");
      setNewMemberEmail("");
      refreshWorkspace();
    } catch {
      setActionError("Network error adding member.");
    } finally {
      setAddingMember(false);
    }
  }

  async function handleRemoveMember(memberId: string, name: string) {
    if (!window.confirm(`Remove ${name} from this group?`)) return;
    setActionError(null);
    setBusyId(memberId);
    try {
      const res = await fetch(
        `/api/groups/${group.id}/members/${memberId}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error ?? "Failed to remove member.");
        return;
      }
      refreshWorkspace();
    } catch {
      setActionError("Network error removing member.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveSettings(
    e: React.FormEvent,
    regenerateInvite = false,
  ) {
    e.preventDefault();
    setActionError(null);
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/groups/${group.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: settingsName,
          description: settingsDesc.trim() || null,
          currency: settingsCurrency,
          regenerateInvite,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error ?? "Failed to update settings.");
        return;
      }
      refreshWorkspace();
    } catch {
      setActionError("Network error updating settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleDeleteGroup() {
    if (
      !window.confirm(
        `Permanently delete "${group.name}" and all expenses/settlements? This cannot be undone.`,
      )
    ) {
      return;
    }
    setActionError(null);
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/groups/${group.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json();
        setActionError(json.error ?? "Failed to delete group.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setActionError("Network error deleting group.");
    } finally {
      setSavingSettings(false);
    }
  }

  const savingsPct =
    analysis.naiveTransactionCount > 0
      ? Math.round(
          (analysis.transactionsSaved / analysis.naiveTransactionCount) * 100,
        )
      : 0;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Groups
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {group.name}
            </h1>
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-bold text-slate-700">
              {group.currency}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              <Users className="h-3.5 w-3.5" />
              {members.length} members
            </span>
          </div>

          {group.description && (
            <p className="mt-1 text-sm text-slate-600">{group.description}</p>
          )}
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            {copiedInvite ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                Invite Link Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-slate-500" />
                Copy Invite
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenQrInvite}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <QrCode className="h-4 w-4 text-emerald-600" />
            QR Invite
          </button>

          <button
            type="button"
            onClick={handleNativeShareInvite}
            className="inline-flex sm:hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <Share2 className="h-4 w-4 text-indigo-600" />
            Share
          </button>

          <a
            href={`/api/groups/${group.id}/export?format=csv`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Export CSV
          </a>

          <a
            href={`/api/groups/${group.id}/export?format=pdf`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-indigo-600" />
            Export PDF
          </a>

          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setCalculatorPrefillAmount(null);
              setShowExpenseModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Add Expense
          </button>

          <button
            type="button"
            onClick={() => setShowCalculatorModal(true)}
            aria-label="Open Calculator"
            title="Open built-in bill calculator"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-2xs transition hover:bg-emerald-100"
          >
            <Calculator className="h-4 w-4 text-emerald-700" />
            Calculator
          </button>
        </div>
      </div>

      {/* Quick Expense Distribution Selector & Dashboard Shortcut */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Distribution Mode
          </span>
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSelectedDistributionMode("EQUAL")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                selectedDistributionMode === "EQUAL"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Equal Distribution
            </button>
            <button
              type="button"
              onClick={() => setSelectedDistributionMode("EXACT")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                selectedDistributionMode === "EXACT"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Manual Distribution
            </button>
          </div>
          <span className="hidden text-xs text-slate-500 md:inline">
            {selectedDistributionMode === "EQUAL"
              ? "Divides bills evenly across members with fair paise rounding."
              : "Specify custom per-member amounts matching the bill total."}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingExpense(null);
            setCalculatorPrefillAmount(null);
            setShowExpenseModal(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
        >
          <Plus className="h-3.5 w-3.5" />
          New{" "}
          {selectedDistributionMode === "EQUAL"
            ? "Equal Split"
            : "Manual Split"}
        </button>
      </div>

      {actionError && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {actionError}
        </div>
      )}

      {/* KPI Strip */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Group Spend
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatCents(analysis.totalExpenseCents, group.currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {expenses.length} logged bills
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Your Net Position
          </p>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              myBalance > 0
                ? "text-emerald-700"
                : myBalance < 0
                  ? "text-rose-600"
                  : "text-slate-900"
            }`}
          >
            {myBalance > 0
              ? `+${formatCents(myBalance, group.currency)}`
              : myBalance < 0
                ? `-${formatCents(-myBalance, group.currency)}`
                : formatCents(0, group.currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {myBalance > 0
              ? "Owed to you by the group"
              : myBalance < 0
                ? "You owe toward settlement"
                : "Your balance is settled"}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
              Transactions Minimized
            </p>
            {savingsPct > 0 && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                -{savingsPct}%
              </span>
            )}
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-900 tabular-nums">
            {analysis.naiveTransactionCount} → {analysis.simplifiedTransactionCount}
          </p>
          <p className="mt-1 text-xs text-emerald-800/80">
            Greedy net-balance matching (≤ N-1 cap)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Remaining to Settle
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatCents(analysis.totalOutstandingCents, group.currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {formatCents(analysis.totalSettlementCents, group.currency)} paid so far
          </p>
        </div>
      </div>

      {/* Member Contributions & Balances Overview */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Member Contributions &amp; Balances
              </h2>
              <p className="text-xs text-slate-500">
                Individual contributions, fair expense share, and who owes or receives money
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("balances")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <UserPlus className="h-3.5 w-3.5 text-emerald-600" />
            Manage Members ({members.length})
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((m) => {
            const bal = analysis.memberBalances.find(
              (b) => b.memberId === m.id,
            );
            const paidCents = bal?.paidCents ?? 0;
            const owedCents = bal?.owedCents ?? 0;
            const netCents = bal?.netCents ?? 0;
            return (
              <div
                key={m.id}
                className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 transition hover:bg-white hover:shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-slate-900">
                        {m.displayName}
                      </span>
                      {m.id === currentMember.id && (
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                          You
                        </span>
                      )}
                      {m.role === "OWNER" && (
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          Owner
                        </span>
                      )}
                    </div>
                    {m.email ? (
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {m.email}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-slate-400">
                        {m.isLinkedUser ? "Active member" : "Invite pending"}
                      </p>
                    )}
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                      netCents > 0
                        ? "bg-emerald-100 text-emerald-800"
                        : netCents < 0
                          ? "bg-rose-100 text-rose-700"
                          : "bg-slate-200/80 text-slate-700"
                    }`}
                  >
                    {netCents > 0
                      ? `Receives ${formatCents(netCents, group.currency)}`
                      : netCents < 0
                        ? `Owes ${formatCents(-netCents, group.currency)}`
                        : "Settled"}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200/70 pt-2.5 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-500">Contributed</div>
                    <div className="font-semibold text-slate-900 tabular-nums">
                      {formatCents(paidCents, group.currency)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Total Share</div>
                    <div className="font-semibold text-slate-900 tabular-nums">
                      {formatCents(owedCents, group.currency)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Optimal Settlement Plan */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Optimal Settlement Plan
              </h2>
              <p className="text-xs text-slate-500">
                Minimum transfers required to bring every member to zero balance
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={members.length < 2}
            onClick={() => {
              setSettlementPrefill(null);
              setShowSettlementModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <HandCoins className="h-4 w-4 text-emerald-600" />
            Record Custom Payment
          </button>
        </div>

        {analysis.simplifiedTransfers.length === 0 ? (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-4 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            Everyone in {group.name} is completely settled up. Zero transfers needed!
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {analysis.simplifiedTransfers.map((t, idx) => (
              <motion.div
                key={`${t.fromMemberId}-${t.toMemberId}-${idx}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.05 }}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-emerald-300 hover:bg-white hover:shadow-sm"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <span className="truncate">{t.fromName}</span>
                    <ArrowRight className="animate-flow-arrow h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span className="truncate">{t.toName}</span>
                  </div>
                  <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                    {formatCents(t.amountCents, group.currency)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSettlementPrefill({
                      fromMemberId: t.fromMemberId,
                      toMemberId: t.toMemberId,
                      amountCents: t.amountCents,
                    });
                    setShowSettlementModal(true);
                  }}
                  className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 active:scale-95"
                >
                  Settle Up
                </button>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* Analytics Charts */}
      <section className="mt-6">
        <GroupAnalyticsCharts
          currency={group.currency}
          totalExpenseCents={analysis.totalExpenseCents}
          categoryBreakdown={analysis.categoryBreakdown}
          memberBalances={analysis.memberBalances}
          timeline={analysis.timeline}
        />
      </section>

      {/* Workspace Tabs */}
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 pt-3 sm:px-6">
          <div className="flex gap-1 overflow-x-auto">
            {(
              [
                { id: "expenses", label: `Expenses (${expenses.length})` },
                { id: "balances", label: `Members & Balances (${members.length})` },
                { id: "settlements", label: `Settlements (${settlements.length})` },
                ...(currentMember.role === "OWNER"
                  ? [{ id: "settings" as const, label: "Settings" }]
                  : []),
              ] as { id: ActiveTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative whitespace-nowrap px-4 py-3 text-sm font-semibold transition ${
                  activeTab === tab.id
                    ? "text-slate-900"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {tab.label}
                {activeTab === tab.id && (
                  <motion.span
                    layoutId="groupWorkspaceTabUnderline"
                    transition={{ type: "spring", stiffness: 450, damping: 32 }}
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900"
                  />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: EXPENSES */}
        {activeTab === "expenses" && (
          <div className="p-4 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search description or payer..."
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategoryFilter("ALL")}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    categoryFilter === "ALL"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  All
                </button>
                {Object.values(EXPENSE_CATEGORIES).map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setCategoryFilter(cat.key)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      categoryFilter === cat.key
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredExpenses.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                {expenses.length === 0
                  ? "No expenses logged yet. Click 'Add Expense' to split your first bill."
                  : "No expenses match your search filter."}
              </div>
            ) : (
              <div className="mt-5 divide-y divide-slate-100">
                {filteredExpenses.map((exp) => {
                  const cat =
                    exp.category in EXPENSE_CATEGORIES
                      ? EXPENSE_CATEGORIES[exp.category as ExpenseCategory]
                      : EXPENSE_CATEGORIES.OTHER;
                  return (
                    <div
                      key={exp.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                            style={{ backgroundColor: cat.color }}
                          >
                            {cat.label}
                          </span>
                          <span className="text-xs font-medium text-slate-500">
                            {exp.incurredAt.slice(0, 10)}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                            {exp.splitType === "EQUAL"
                              ? "Equal Distribution"
                              : exp.splitType === "EXACT"
                                ? "Manual Distribution"
                                : "Percent Split"}
                          </span>
                        </div>

                        <p className="mt-1.5 text-sm font-bold text-slate-900">
                          {exp.description}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Paid by <span className="font-semibold text-slate-900">{exp.paidByName}</span>
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {exp.shares.map((s) => (
                            <span
                              key={s.memberId}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 tabular-nums"
                            >
                              <span>{s.memberName.split(" ")[0]}:</span>
                              <span className="font-semibold text-slate-900">
                                {formatCents(s.owedCents, group.currency)}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <span className="text-base font-bold text-slate-900 tabular-nums">
                          {formatCents(exp.amountCents, group.currency)}
                        </span>

                        {exp.canEdit && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="Edit expense"
                              onClick={() => {
                                setCalculatorPrefillAmount(null);
                                setEditingExpense(exp);
                                setShowExpenseModal(true);
                              }}
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Delete expense"
                              disabled={busyId === exp.id}
                              onClick={() => handleDeleteExpense(exp.id)}
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: BALANCES & MEMBERS */}
        {activeTab === "balances" && (
          <div className="p-4 sm:p-6">
            {/* Mobile Card List (Android & iOS) */}
            <div className="space-y-3 sm:hidden">
              {members.map((m) => {
                const bal = analysis.memberBalances.find(
                  (b) => b.memberId === m.id,
                );
                const net = bal?.netCents ?? 0;
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900">
                            {m.displayName}
                          </span>
                          {m.role === "OWNER" && (
                            <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              OWNER
                            </span>
                          )}
                          {m.isLinkedUser ? (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Joined
                            </span>
                          ) : (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                              Invite pending
                            </span>
                          )}
                        </div>
                        {m.email && (
                          <p className="mt-0.5 text-xs text-slate-500">{m.email}</p>
                        )}
                      </div>
                      <span
                        className={`tabular-nums text-sm font-bold ${
                          net > 0
                            ? "text-emerald-700"
                            : net < 0
                              ? "text-rose-600"
                              : "text-slate-500"
                        }`}
                      >
                        {net > 0
                          ? `+${formatCents(net, group.currency)}`
                          : net < 0
                            ? `-${formatCents(-net, group.currency)}`
                            : "Settled"}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/70 pt-2 text-xs text-slate-600 tabular-nums">
                      <span>
                        Paid {formatCents(bal?.paidCents ?? 0, group.currency)}
                      </span>
                      <span>
                        Share {formatCents(bal?.owedCents ?? 0, group.currency)}
                      </span>
                      {currentMember.role === "OWNER" &&
                        m.id !== currentMember.id && (
                          <button
                            type="button"
                            disabled={busyId === m.id}
                            onClick={() => handleRemoveMember(m.id, m.displayName)}
                            className="font-semibold text-rose-600 disabled:opacity-50"
                          >
                            Remove
                          </button>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="pb-3 pr-4">Member</th>
                    <th className="pb-3 px-3 text-right">Paid</th>
                    <th className="pb-3 px-3 text-right">Fair Share</th>
                    <th className="pb-3 px-3 text-right">Settled</th>
                    <th className="pb-3 px-3 text-right">Net Balance</th>
                    <th className="pb-3 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((m) => {
                    const bal = analysis.memberBalances.find(
                      (b) => b.memberId === m.id,
                    );
                    const net = bal?.netCents ?? 0;
                    const settledDelta =
                      (bal?.settlementsSentCents ?? 0) -
                      (bal?.settlementsReceivedCents ?? 0);

                    return (
                      <tr key={m.id}>
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">
                              {m.displayName}
                            </span>
                            {m.role === "OWNER" && (
                              <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                OWNER
                              </span>
                            )}
                            {m.isLinkedUser ? (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Joined
                              </span>
                            ) : (
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                                Invite pending
                              </span>
                            )}
                          </div>
                          {m.email && (
                            <p className="text-xs text-slate-500">{m.email}</p>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right tabular-nums text-slate-700">
                          {formatCents(bal?.paidCents ?? 0, group.currency)}
                        </td>
                        <td className="px-3 py-3.5 text-right tabular-nums text-slate-700">
                          {formatCents(bal?.owedCents ?? 0, group.currency)}
                        </td>
                        <td className="px-3 py-3.5 text-right tabular-nums text-slate-500">
                          {settledDelta === 0
                            ? "—"
                            : settledDelta > 0
                              ? `+${formatCents(settledDelta, group.currency)}`
                              : `-${formatCents(-settledDelta, group.currency)}`}
                        </td>
                        <td
                          className={`px-3 py-3.5 text-right font-bold tabular-nums ${
                            net > 0
                              ? "text-emerald-700"
                              : net < 0
                                ? "text-rose-600"
                                : "text-slate-500"
                          }`}
                        >
                          {net > 0
                            ? `+${formatCents(net, group.currency)}`
                            : net < 0
                              ? `-${formatCents(-net, group.currency)}`
                              : "Settled"}
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          {currentMember.role === "OWNER" &&
                            m.id !== currentMember.id && (
                              <button
                                type="button"
                                disabled={busyId === m.id}
                                onClick={() =>
                                  handleRemoveMember(m.id, m.displayName)
                                }
                                className="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                              >
                                Remove
                              </button>
                            )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Add Member Inline Form */}
            <form
              onSubmit={handleAddMember}
              className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <UserPlus className="h-4 w-4 text-emerald-600" />
                Add Roommate or Trip Member
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Add someone now to split bills right away; they can claim their
                slot later via your invite link.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  required
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="Display name (e.g. Jordan Lee)"
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
                <input
                  type="email"
                  value={newMemberEmail}
                  onChange={(e) => setNewMemberEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={addingMember}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {addingMember && <Loader2 className="h-4 w-4 animate-spin" />}
                  Add Member
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: SETTLEMENTS */}
        {activeTab === "settlements" && (
          <div className="p-4 sm:p-6">
            {settlements.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No settlements recorded yet. Use &ldquo;Settle Up&rdquo; on any
                suggested transfer above to record a payment.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {settlements.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-4 py-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <span>{s.fromName}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{s.toName}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {s.settledAt.slice(0, 10)}
                        {s.note ? ` · ${s.note}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-emerald-700 tabular-nums">
                        {formatCents(s.amountCents, group.currency)}
                      </span>
                      {s.canDelete && (
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => handleDeleteSettlement(s.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: OWNER SETTINGS */}
        {activeTab === "settings" && currentMember.role === "OWNER" && (
          <div className="p-4 sm:p-6">
            <form
              onSubmit={(e) => handleSaveSettings(e, false)}
              className="max-w-xl space-y-4"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Settings className="h-4 w-4" />
                Group Configuration
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Group Name
                </label>
                <input
                  type="text"
                  required
                  value={settingsName}
                  onChange={(e) => setSettingsName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Description
                </label>
                <input
                  type="text"
                  value={settingsDesc}
                  onChange={(e) => setSettingsDesc(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Display Currency
                </label>
                <select
                  value={settingsCurrency}
                  onChange={(e) => setSettingsCurrency(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
                >
                  {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Invite Code
                </p>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <code className="rounded bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-800 border border-slate-200">
                    {group.inviteToken}
                  </code>
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={(e) => handleSaveSettings(e, true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Rotate Invite Code
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Settings
                </button>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={handleDeleteGroup}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <FileText className="hidden" />
                  <Trash2 className="h-4 w-4" />
                  Delete Group
                </button>
              </div>
            </form>
          </div>
        )}
      </section>

      {showExpenseModal && (
        <ExpenseModal
          key={`${editingExpense?.id ?? "new"}-${calculatorPrefillAmount ?? "blank"}-${selectedDistributionMode}`}
          groupId={group.id}
          currency={group.currency}
          members={members}
          defaultPayerId={currentMember.id}
          editingExpense={editingExpense}
          initialAmount={calculatorPrefillAmount ?? undefined}
          initialSplitType={editingExpense ? undefined : selectedDistributionMode}
          onClose={() => {
            setShowExpenseModal(false);
            setEditingExpense(null);
            setCalculatorPrefillAmount(null);
          }}
          onSaved={() => {
            setShowExpenseModal(false);
            setEditingExpense(null);
            setCalculatorPrefillAmount(null);
            refreshWorkspace();
          }}
        />
      )}

      {showCalculatorModal && (
        <GroupCalculatorModal
          currency={group.currency}
          onClose={() => setShowCalculatorModal(false)}
          onUseAmount={(amountStr) => {
            setEditingExpense(null);
            setCalculatorPrefillAmount(amountStr);
            setShowCalculatorModal(false);
            setShowExpenseModal(true);
          }}
        />
      )}

      {showSettlementModal && (
        <SettlementModal
          groupId={group.id}
          currency={group.currency}
          members={members}
          prefill={settlementPrefill}
          onClose={() => {
            setShowSettlementModal(false);
            setSettlementPrefill(null);
          }}
          onSaved={() => {
            setShowSettlementModal(false);
            setSettlementPrefill(null);
            refreshWorkspace();
          }}
        />
      )}

      <AnimatePresence>
        {showQrInvite && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2 }}
              className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  Scan to Join &ldquo;{group.name}&rdquo;
                </h2>
                <button
                  type="button"
                  onClick={() => setShowQrInvite(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5">
                <QrCanvas value={inviteShareUrl} size={200} />
                <p className="mt-3 text-xs text-slate-600">
                  Point an Android or iPhone camera here to open the invite link
                  and claim a member slot.
                </p>
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <code className="flex-1 truncate text-left font-mono text-xs text-slate-700">
                    {inviteShareUrl}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {copiedInvite ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
