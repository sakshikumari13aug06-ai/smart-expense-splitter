"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BellRing,
  Calculator,
  Check,
  CheckCircle2,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Repeat,
  Search,
  Send,
  Settings,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  EXPENSE_CATEGORIES,
  formatCents,
  formatCentsPlain,
  SUPPORTED_CURRENCIES,
  type ExpenseCategory,
  type SplitType,
} from "@/lib/accounting";
import { copyTextCrossPlatform } from "@/lib/clipboard";
import type { GroupWorkspaceData } from "@/lib/groups";
import {
  getOfflineExpensesForGroup,
  removeOfflineExpense,
  type QueuedOfflineExpense,
} from "@/lib/offline-queue";
import { buildUpiPaymentUri } from "@/lib/upi";
import { ExpenseModal } from "./ExpenseModal";
import { GroupAnalyticsCharts } from "./GroupAnalyticsCharts";
import { GroupCalculatorModal } from "./GroupCalculatorModal";
import { QrCanvas } from "./QrCanvas";
import { SettlementModal } from "./SettlementModal";

type ActiveTab = "expenses" | "balances" | "settlements" | "activity" | "settings";

export function GroupWorkspaceClient({
  workspace,
}: {
  workspace: GroupWorkspaceData;
}) {
  const router = useRouter();
  const {
    group,
    currentMember,
    members,
    expenses,
    settlements,
    recurringRules,
    comments,
    analysis,
  } = workspace;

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
  const [newMemberUpi, setNewMemberUpi] = useState("");
  const [addingMember, setAddingMember] = useState(false);

  // UPI Payment, Reminders, Member UPI Edit, Receipt & Recurring states
  const [upiPayTarget, setUpiPayTarget] = useState<{
    fromMemberId: string;
    fromName: string;
    toMemberId: string;
    toName: string;
    amountCents: number;
    upiId: string | null;
  } | null>(null);
  const [quickUpiInput, setQuickUpiInput] = useState("");
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [editingModalUpi, setEditingModalUpi] = useState(false);
  const [upiModalError, setUpiModalError] = useState<string | null>(null);
  const [memberUpiOverrides, setMemberUpiOverrides] = useState<
    Record<string, string | null>
  >({});
  const [editingUpiMemberId, setEditingUpiMemberId] = useState<string | null>(null);
  const [editingUpiValue, setEditingUpiValue] = useState("");
  const [savingUpi, setSavingUpi] = useState(false);

  const [remindingDebtors, setRemindingDebtors] = useState(false);
  const [remindBanner, setRemindBanner] = useState<string | null>(null);

  const [receiptPreview, setReceiptPreview] = useState<{
    description: string;
    dataUrl: string;
  } | null>(null);

  const [showRecurringPanel, setShowRecurringPanel] = useState(false);
  const [recurringDesc, setRecurringDesc] = useState("");
  const [recurringAmount, setRecurringAmount] = useState("");
  const [recurringCategory, setRecurringCategory] = useState("UTILITIES");
  const [recurringPaidBy, setRecurringPaidBy] = useState(currentMember.id);
  const [recurringFreq, setRecurringFreq] = useState<"MONTHLY" | "WEEKLY">("MONTHLY");
  const [savingRecurring, setSavingRecurring] = useState(false);

  // Settings form
  const [settingsName, setSettingsName] = useState(group.name);
  const [settingsDesc, setSettingsDesc] = useState(group.description ?? "");
  const [settingsCurrency, setSettingsCurrency] = useState(group.currency);
  const [settingsBudget, setSettingsBudget] = useState(
    group.budgetCents != null ? formatCentsPlain(group.budgetCents) : "",
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // CSV Import modal
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvPayerId, setCsvPayerId] = useState(currentMember.id);
  const [importingCsv, setImportingCsv] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);

  // Activity comments
  const [commentBody, setCommentBody] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  // Offline PWA Queue
  const [queuedExpenses, setQueuedExpenses] = useState<QueuedOfflineExpense[]>(
    [],
  );
  const [isOnline, setIsOnline] = useState(true);
  const [syncingQueue, setSyncingQueue] = useState(false);

  const reloadOfflineQueue = useCallback(() => {
    setQueuedExpenses(getOfflineExpensesForGroup(group.id));
  }, [group.id]);

  const syncQueuedExpenses = useCallback(async () => {
    const pending = getOfflineExpensesForGroup(group.id);
    if (pending.length === 0) return;
    setSyncingQueue(true);
    let syncedAny = false;
    try {
      for (const item of pending) {
        const res = await fetch(`/api/groups/${group.id}/expenses`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item.payload),
        });
        if (res.ok) {
          removeOfflineExpense(item.localId);
          syncedAny = true;
        }
      }
      reloadOfflineQueue();
      if (syncedAny) {
        router.refresh();
      }
    } catch {
      // Remain queued until network recovers
    } finally {
      setSyncingQueue(false);
    }
  }, [group.id, reloadOfflineQueue, router]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      reloadOfflineQueue();
      setIsOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    });
    function onOnline() {
      setIsOnline(true);
      void syncQueuedExpenses();
    }
    function onOffline() {
      setIsOnline(false);
    }
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [reloadOfflineQueue, syncQueuedExpenses]);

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
          upiId: newMemberUpi,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error ?? "Failed to add member.");
        return;
      }
      setNewMemberName("");
      setNewMemberEmail("");
      setNewMemberUpi("");
      refreshWorkspace();
    } catch {
      setActionError("Network error adding member.");
    } finally {
      setAddingMember(false);
    }
  }

  function getMemberUpi(member: GroupWorkspaceData["members"][number]): string | null {
    return member.id in memberUpiOverrides
      ? memberUpiOverrides[member.id]
      : member.upiId;
  }

  async function handleSaveMemberUpi(memberId: string, upiRaw: string) {
    setActionError(null);
    setUpiModalError(null);
    setSavingUpi(true);
    const cleaned = upiRaw.trim() || null;
    try {
      const res = await fetch(`/api/groups/${group.id}/members/${memberId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upiId: cleaned }),
      });
      const json = (await res.json()) as {
        error?: string;
        member?: { upiId: string | null };
      };
      if (!res.ok) {
        const msg = json.error ?? "Failed to update UPI ID.";
        setActionError(msg);
        setUpiModalError(msg);
        return { ok: false as const, upiId: null };
      }
      const savedUpi = json.member?.upiId ?? null;
      setMemberUpiOverrides((prev) => ({ ...prev, [memberId]: savedUpi }));
      setEditingUpiMemberId(null);
      setEditingUpiValue("");
      refreshWorkspace();
      return { ok: true as const, upiId: savedUpi };
    } catch {
      const msg = "Network error updating UPI ID.";
      setActionError(msg);
      setUpiModalError(msg);
      return { ok: false as const, upiId: null };
    } finally {
      setSavingUpi(false);
    }
  }

  async function handleRemindDebtors() {
    if (remindingDebtors) return;
    setActionError(null);
    setRemindBanner(null);
    setRemindingDebtors(true);
    try {
      const res = await fetch(`/api/groups/${group.id}/remind`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error ?? "Could not send settlement reminders.");
        return;
      }
      const s = json.summary as {
        notifiedCount: number;
        unlinkedDebtorsCount: number;
        emailsSent: number;
      };
      setRemindBanner(
        `Reminded ${s.notifiedCount} member${s.notifiedCount === 1 ? "" : "s"} (${s.emailsSent} email sent)${
          s.unlinkedDebtorsCount > 0
            ? ` · ${s.unlinkedDebtorsCount} unlinked member(s) haven't joined yet.`
            : "."
        }`,
      );
    } catch {
      setActionError("Network error sending settlement reminders.");
    } finally {
      setRemindingDebtors(false);
    }
  }

  async function handleCreateRecurringRule(e: React.FormEvent) {
    e.preventDefault();
    if (savingRecurring) return;
    setActionError(null);
    setSavingRecurring(true);
    try {
      const res = await fetch(`/api/groups/${group.id}/recurring`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: recurringDesc,
          amount: recurringAmount,
          category: recurringCategory,
          paidByMemberId: recurringPaidBy,
          frequency: recurringFreq,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error ?? "Failed to create recurring bill rule.");
        return;
      }
      setRecurringDesc("");
      setRecurringAmount("");
      refreshWorkspace();
    } catch {
      setActionError("Network error saving recurring rule.");
    } finally {
      setSavingRecurring(false);
    }
  }

  async function handleTriggerRecurringRule(ruleId: string) {
    setActionError(null);
    setBusyId(ruleId);
    try {
      const res = await fetch(`/api/groups/${group.id}/recurring/${ruleId}`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error ?? "Failed to log recurring expense.");
        return;
      }
      refreshWorkspace();
    } catch {
      setActionError("Network error triggering recurring bill.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteRecurringRule(ruleId: string) {
    setActionError(null);
    setBusyId(ruleId);
    try {
      const res = await fetch(`/api/groups/${group.id}/recurring/${ruleId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error ?? "Failed to remove recurring rule.");
        return;
      }
      refreshWorkspace();
    } catch {
      setActionError("Network error deleting recurring rule.");
    } finally {
      setBusyId(null);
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

  async function handleImportCsv(e: React.FormEvent) {
    e.preventDefault();
    setCsvError(null);
    if (!csvText.trim()) {
      setCsvError("Paste CSV rows or select a .csv file first.");
      return;
    }
    setImportingCsv(true);
    try {
      const res = await fetch(`/api/groups/${group.id}/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csvText,
          defaultPaidByMemberId: csvPayerId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCsvError(json.error ?? "Failed to import CSV expenses.");
        return;
      }
      setShowCsvModal(false);
      setCsvText("");
      refreshWorkspace();
    } catch {
      setCsvError("Network error while importing CSV.");
    } finally {
      setImportingCsv(false);
    }
  }

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = commentBody.trim();
    if (!cleaned) return;
    setCommentError(null);
    setPostingComment(true);
    try {
      const res = await fetch(`/api/groups/${group.id}/activity`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: cleaned }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCommentError(json.error ?? "Failed to post comment.");
        return;
      }
      setCommentBody("");
      refreshWorkspace();
    } catch {
      setCommentError("Network error posting comment.");
    } finally {
      setPostingComment(false);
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
          budget: settingsBudget.trim() || null,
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

          <button
            type="button"
            onClick={() => {
              setCsvError(null);
              setShowCsvModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <Upload className="h-4 w-4 text-emerald-600" />
            Import CSV
          </button>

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

      {(!isOnline || queuedExpenses.length > 0) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <CloudOff className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              {!isOnline
                ? "Offline mode active — new expenses save locally and auto-sync when connection returns."
                : `${queuedExpenses.length} offline expense${queuedExpenses.length === 1 ? "" : "s"} pending server sync.`}
            </span>
          </div>
          {queuedExpenses.length > 0 && isOnline && (
            <button
              type="button"
              disabled={syncingQueue}
              onClick={syncQueuedExpenses}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1411] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {syncingQueue && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Sync Now
            </button>
          )}
        </div>
      )}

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

      {/* Spending Budget Cap Progress */}
      {group.budgetCents != null && group.budgetCents > 0 && (() => {
        const pctRaw = (analysis.totalExpenseCents / group.budgetCents) * 100;
        const pct = Math.min(100, Math.round(pctRaw));
        const exceeded = analysis.totalExpenseCents > group.budgetCents;
        const warning = !exceeded && pctRaw >= 80;
        return (
          <div
            className={`mt-4 rounded-2xl border p-4 shadow-2xs ${
              exceeded
                ? "border-rose-200 bg-rose-50/70"
                : warning
                  ? "border-amber-200 bg-amber-50/70"
                  : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                {(exceeded || warning) && (
                  <AlertTriangle
                    className={`h-4 w-4 ${exceeded ? "text-rose-600" : "text-amber-600"}`}
                  />
                )}
                <span>
                  Group Budget:{" "}
                  {formatCents(analysis.totalExpenseCents, group.currency)} /{" "}
                  {formatCents(group.budgetCents, group.currency)}
                </span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 font-bold tabular-nums ${
                  exceeded
                    ? "bg-rose-100 text-rose-800"
                    : warning
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-50 text-emerald-700"
                }`}
              >
                {exceeded
                  ? `Exceeded (${Math.round(pctRaw)}%)`
                  : `${pct}% used`}
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                className={`h-full rounded-full transition-all ${
                  exceeded
                    ? "bg-rose-500"
                    : warning
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })()}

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

          <div className="flex flex-wrap items-center gap-2">
            {analysis.simplifiedTransfers.length > 0 && (
              <button
                type="button"
                disabled={remindingDebtors}
                onClick={handleRemindDebtors}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
              >
                {remindingDebtors ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BellRing className="h-3.5 w-3.5" />
                )}
                Remind Debtors
              </button>
            )}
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
        </div>

        {remindBanner && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
            <span>{remindBanner}</span>
            <button
              type="button"
              onClick={() => setRemindBanner(null)}
              className="rounded p-0.5 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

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

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  {group.currency === "INR" && (
                    <button
                      type="button"
                      onClick={() => {
                        const recipient = members.find(
                          (m) => m.id === t.toMemberId,
                        );
                        const activeUpi = recipient ? getMemberUpi(recipient) : null;
                        setCopiedUpi(false);
                        setUpiModalError(null);
                        setEditingModalUpi(false);
                        setQuickUpiInput(activeUpi ?? "");
                        setUpiPayTarget({
                          fromMemberId: t.fromMemberId,
                          fromName: t.fromName,
                          toMemberId: t.toMemberId,
                          toName: t.toName,
                          amountCents: t.amountCents,
                          upiId: activeUpi,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1411] transition hover:bg-slate-100"
                    >
                      <Wallet className="h-3 w-3 text-emerald-700" />
                      Pay UPI
                    </button>
                  )}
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
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 active:scale-95"
                  >
                    Settle Up
                  </button>
                </div>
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
                { id: "activity", label: `Activity (${comments.length})` },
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

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowRecurringPanel((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    showRecurringPanel
                      ? "border-[#0B1411] bg-[#0B1411] text-white"
                      : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  }`}
                >
                  <Repeat className="h-3 w-3" />
                  Recurring ({recurringRules.length})
                </button>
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

            {/* Recurring Monthly/Weekly Bills Drawer */}
            {showRecurringPanel && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0B1411]">
                    <Repeat className="h-4 w-4 text-emerald-700" />
                    Recurring Monthly &amp; Weekly Bills
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Equal split across {members.length} members
                  </span>
                </div>

                {recurringRules.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {recurringRules.map((rule) => (
                      <div
                        key={rule.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-[#0B1411]">
                            {rule.description} ·{" "}
                            <span className="text-emerald-700 tabular-nums">
                              {formatCents(rule.amountCents, group.currency)}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Paid by {rule.paidByName} · {rule.frequency} · Next due{" "}
                            {rule.nextDueAt.slice(0, 10)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === rule.id}
                            onClick={() => handleTriggerRecurringRule(rule.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0B1411] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#13221D] disabled:opacity-50"
                          >
                            <Play className="h-3 w-3" />
                            Log Now
                          </button>
                          {rule.canDelete && (
                            <button
                              type="button"
                              disabled={busyId === rule.id}
                              onClick={() => handleDeleteRecurringRule(rule.id)}
                              aria-label={`Delete recurring rule ${rule.description}`}
                              className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={handleCreateRecurringRule}
                  className="mt-3 grid gap-2 sm:grid-cols-5"
                >
                  <input
                    type="text"
                    required
                    value={recurringDesc}
                    onChange={(e) => setRecurringDesc(e.target.value)}
                    placeholder="Bill (e.g. Flat Rent)"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-600"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={recurringAmount}
                    onChange={(e) => setRecurringAmount(e.target.value)}
                    placeholder={`Amount (${group.currency})`}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-600"
                  />
                  <select
                    value={recurringPaidBy}
                    onChange={(e) => setRecurringPaidBy(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        Paid by {m.displayName}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-1.5">
                    <select
                      value={recurringCategory}
                      onChange={(e) => setRecurringCategory(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none"
                    >
                      {Object.values(EXPENSE_CATEGORIES).map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={recurringFreq}
                      onChange={(e) =>
                        setRecurringFreq(e.target.value as "MONTHLY" | "WEEKLY")
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none"
                    >
                      <option value="MONTHLY">Monthly</option>
                      <option value="WEEKLY">Weekly</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={savingRecurring}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {savingRecurring ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    Save Rule
                  </button>
                </form>
              </div>
            )}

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
                          {exp.originalCurrency && exp.originalAmountCents != null && (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 tabular-nums">
                              FX: {formatCents(exp.originalAmountCents, exp.originalCurrency)}
                              {exp.fxRateScale != null
                                ? ` @ ${(exp.fxRateScale / 10000).toFixed(2)}`
                                : ""}
                            </span>
                          )}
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

                        {exp.receiptDataUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setReceiptPreview({
                                description: exp.description,
                                dataUrl: exp.receiptDataUrl as string,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <ImageIcon className="h-3.5 w-3.5 text-emerald-700" />
                            Receipt
                          </button>
                        )}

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
                        {(() => {
                          const currentUpi = getMemberUpi(m);
                          const canEditUpi =
                            currentMember.role === "OWNER" ||
                            m.id === currentMember.id;
                          return editingUpiMemberId === m.id ? (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <input
                                type="text"
                                value={editingUpiValue}
                                onChange={(e) => setEditingUpiValue(e.target.value)}
                                placeholder="name@okaxis"
                                className="w-36 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-emerald-600"
                              />
                              <button
                                type="button"
                                disabled={savingUpi}
                                onClick={() => handleSaveMemberUpi(m.id, editingUpiValue)}
                                className="rounded-lg bg-[#0B1411] px-2 py-1 text-[11px] font-semibold text-white"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingUpiMemberId(null)}
                                className="text-[11px] text-slate-500 hover:underline"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span>
                                UPI:{" "}
                                <strong className="text-slate-700">
                                  {currentUpi ?? "Not set"}
                                </strong>
                              </span>
                              {canEditUpi && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingUpiMemberId(m.id);
                                      setEditingUpiValue(currentUpi ?? "");
                                    }}
                                    className="font-semibold text-emerald-700 hover:underline"
                                  >
                                    {currentUpi ? "Edit" : "Set UPI"}
                                  </button>
                                  {currentUpi && (
                                    <button
                                      type="button"
                                      disabled={savingUpi}
                                      onClick={() => handleSaveMemberUpi(m.id, "")}
                                      aria-label={`Remove UPI for ${m.displayName}`}
                                      className="font-semibold text-rose-600 hover:underline disabled:opacity-50"
                                    >
                                      Remove UPI
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          );
                        })()}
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
                          {(() => {
                            const currentUpi = getMemberUpi(m);
                            const canEditUpi =
                              currentMember.role === "OWNER" ||
                              m.id === currentMember.id;
                            return editingUpiMemberId === m.id ? (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editingUpiValue}
                                  onChange={(e) => setEditingUpiValue(e.target.value)}
                                  placeholder="name@okaxis"
                                  className="w-40 rounded-lg border border-slate-300 px-2 py-1 text-xs outline-none focus:border-emerald-600"
                                />
                                <button
                                  type="button"
                                  disabled={savingUpi}
                                  onClick={() => handleSaveMemberUpi(m.id, editingUpiValue)}
                                  className="rounded-lg bg-[#0B1411] px-2 py-1 text-[11px] font-semibold text-white"
                                >
                                  Save
                                </button>
                                {currentUpi && (
                                  <button
                                    type="button"
                                    disabled={savingUpi}
                                    onClick={() => handleSaveMemberUpi(m.id, "")}
                                    className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                                  >
                                    Remove UPI
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEditingUpiMemberId(null)}
                                  className="text-[11px] text-slate-500 hover:underline"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                <span>
                                  UPI:{" "}
                                  <strong className="text-slate-700">
                                    {currentUpi ?? "Not set"}
                                  </strong>
                                </span>
                                {canEditUpi && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingUpiMemberId(m.id);
                                        setEditingUpiValue(currentUpi ?? "");
                                      }}
                                      className="font-semibold text-emerald-700 hover:underline"
                                    >
                                      {currentUpi ? "Edit" : "Set UPI"}
                                    </button>
                                    {currentUpi && (
                                      <button
                                        type="button"
                                        disabled={savingUpi}
                                        onClick={() => handleSaveMemberUpi(m.id, "")}
                                        aria-label={`Remove UPI for ${m.displayName}`}
                                        className="font-semibold text-rose-600 hover:underline disabled:opacity-50"
                                      >
                                        Remove UPI
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            );
                          })()}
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
                <input
                  type="text"
                  value={newMemberUpi}
                  onChange={(e) => setNewMemberUpi(e.target.value)}
                  placeholder="UPI ID (optional, e.g. name@okaxis)"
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

        {/* TAB 4: ACTIVITY & COMMENTS */}
        {activeTab === "activity" && (
          <div className="p-4 sm:p-6">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <MessageSquare className="h-4 w-4 text-emerald-700" />
              Group Activity &amp; Notes
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Automatic ledger events and member discussion threads for this group.
            </p>

            <form
              onSubmit={handlePostComment}
              className="mt-4 flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Write a note for your roommates or trip members..."
                maxLength={500}
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={postingComment || !commentBody.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                {postingComment ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Post Note
              </button>
            </form>
            {commentError && (
              <p className="mt-2 text-xs font-medium text-rose-600">{commentError}</p>
            )}

            {comments.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
                No activity logged yet. Add an expense or post a group note above.
              </div>
            ) : (
              <div className="mt-5 space-y-2.5">
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                      c.kind === "ACTIVITY"
                        ? "border-slate-200/80 bg-slate-50/70"
                        : "border-emerald-200/70 bg-emerald-50/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {c.authorName}
                        <span className="ml-1.5 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500 border border-slate-200/70">
                          {c.kind === "ACTIVITY" ? "Audit" : "Comment"}
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {c.createdAt.slice(0, 16).replace("T", " ")}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700">{c.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: OWNER SETTINGS */}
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

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Monthly / Trip Spending Budget Cap (optional, {settingsCurrency})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={settingsBudget}
                  onChange={(e) => setSettingsBudget(e.target.value)}
                  placeholder="e.g. 25000.00 (leave blank for no cap)"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Automatically sends group warnings at 80% and 100% spend.
                </p>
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
          onQueuedOffline={() => {
            setShowExpenseModal(false);
            setEditingExpense(null);
            setCalculatorPrefillAmount(null);
            reloadOfflineQueue();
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
        {upiPayTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setUpiPayTarget(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-6 text-center shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-[#0B1411]">
                  Pay {upiPayTarget.toName} via UPI
                </h2>
                <button
                  type="button"
                  onClick={() => setUpiPayTarget(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <p className="mt-3 text-2xl font-bold text-emerald-700 tabular-nums">
                {formatCents(upiPayTarget.amountCents, group.currency)}
              </p>

              {upiModalError && (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-left text-xs text-rose-700">
                  {upiModalError}
                </div>
              )}

              {upiPayTarget.upiId && !editingModalUpi ? (
                <>
                  <div className="mt-4">
                    <QrCanvas
                      value={buildUpiPaymentUri({
                        upiId: upiPayTarget.upiId,
                        payeeName: upiPayTarget.toName,
                        amountCents: upiPayTarget.amountCents,
                        note: `SettleFlow: ${group.name}`,
                      })}
                      size={196}
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                    <code className="truncate font-mono font-semibold text-slate-800">
                      {upiPayTarget.upiId}
                    </code>
                    <button
                      type="button"
                      onClick={async () => {
                        await copyTextCrossPlatform(upiPayTarget.upiId ?? "");
                        setCopiedUpi(true);
                        setTimeout(() => setCopiedUpi(false), 1800);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {copiedUpi ? "Copied" : "Copy UPI"}
                    </button>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <a
                      href={buildUpiPaymentUri({
                        upiId: upiPayTarget.upiId,
                        payeeName: upiPayTarget.toName,
                        amountCents: upiPayTarget.amountCents,
                        note: `SettleFlow: ${group.name}`,
                      })}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0B1411] hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open UPI App
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        const target = upiPayTarget;
                        setUpiPayTarget(null);
                        setSettlementPrefill({
                          fromMemberId: target.fromMemberId,
                          toMemberId: target.toMemberId,
                          amountCents: target.amountCents,
                        });
                        setShowSettlementModal(true);
                      }}
                      className="rounded-xl bg-[#0B1411] px-3 py-2 text-xs font-semibold text-white hover:bg-[#13221D]"
                    >
                      Mark Settled
                    </button>
                  </div>

                  {(currentMember.role === "OWNER" ||
                    upiPayTarget.toMemberId === currentMember.id) && (
                    <div className="mt-3 flex items-center justify-center gap-4 border-t border-slate-100 pt-3 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setQuickUpiInput(upiPayTarget.upiId ?? "");
                          setEditingModalUpi(true);
                          setUpiModalError(null);
                        }}
                        className="font-semibold text-slate-600 hover:text-[#0B1411] hover:underline"
                      >
                        Change UPI ID
                      </button>
                      <button
                        type="button"
                        disabled={savingUpi}
                        onClick={async () => {
                          const res = await handleSaveMemberUpi(
                            upiPayTarget.toMemberId,
                            "",
                          );
                          if (res.ok) {
                            setQuickUpiInput("");
                            setEditingModalUpi(false);
                            setUpiPayTarget((prev) =>
                              prev ? { ...prev, upiId: null } : null,
                            );
                          }
                        }}
                        className="font-semibold text-rose-600 hover:text-rose-700 hover:underline disabled:opacity-50"
                      >
                        {savingUpi ? "Removing..." : "Remove UPI ID"}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="mt-4 space-y-3 text-left">
                  <p className="text-xs text-slate-600">
                    {upiPayTarget.upiId
                      ? `Update or clear the UPI ID saved for ${upiPayTarget.toName}.`
                      : `${upiPayTarget.toName} has not saved a UPI ID yet. Enter it below to generate a scannable GPay / PhonePe / Paytm QR code.`}
                  </p>
                  <input
                    type="text"
                    value={quickUpiInput}
                    onChange={(e) => setQuickUpiInput(e.target.value)}
                    placeholder="e.g. rohan@okaxis"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingUpi || !quickUpiInput.trim()}
                      onClick={async () => {
                        const res = await handleSaveMemberUpi(
                          upiPayTarget.toMemberId,
                          quickUpiInput,
                        );
                        if (res.ok) {
                          setEditingModalUpi(false);
                          setUpiPayTarget((prev) =>
                            prev ? { ...prev, upiId: res.upiId } : null,
                          );
                        }
                      }}
                      className="flex-1 rounded-xl bg-[#0B1411] py-2 text-xs font-semibold text-white hover:bg-[#13221D] disabled:opacity-50"
                    >
                      {savingUpi ? "Saving UPI..." : "Save UPI ID & Show QR"}
                    </button>
                    {upiPayTarget.upiId && (
                      <>
                        <button
                          type="button"
                          disabled={savingUpi}
                          onClick={async () => {
                            const res = await handleSaveMemberUpi(
                              upiPayTarget.toMemberId,
                              "",
                            );
                            if (res.ok) {
                              setQuickUpiInput("");
                              setEditingModalUpi(false);
                              setUpiPayTarget((prev) =>
                                prev ? { ...prev, upiId: null } : null,
                              );
                            }
                          }}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingModalUpi(false)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}

        {receiptPreview && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setReceiptPreview(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-[#0B1411]">
                  Receipt — {receiptPreview.description}
                </h2>
                <button
                  type="button"
                  onClick={() => setReceiptPreview(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={receiptPreview.dataUrl}
                  alt={`Receipt for ${receiptPreview.description}`}
                  className="mx-auto max-h-[68dvh] rounded-xl border border-slate-200 object-contain"
                />
              </div>
            </motion.div>
          </motion.div>
        )}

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

        {showCsvModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowCsvModal(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Upload className="h-4 w-4 text-emerald-700" />
                  <h2 className="text-base font-bold text-slate-900">
                    Bulk Import Expenses (CSV)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCsvModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleImportCsv} className="mt-4 space-y-4">
                <p className="text-xs text-slate-600">
                  Columns supported: <code className="font-mono">date,description,category,amount,paid_by</code> (equal split across all current members, up to 100 rows).
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Upload .csv file
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const text = await file.text();
                        setCsvText(text);
                      }}
                      className="mt-1 block text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-2.5 file:py-1 file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setCsvText(
                        `date,description,category,amount,paid_by\n2026-06-01,Airport Cab,TRANSPORT,840.00,${currentMember.displayName}\n2026-06-02,Groceries & Breakfast,GROCERIES,1260.00,${currentMember.displayName}`,
                      )
                    }
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                  >
                    Fill Sample CSV
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Default Payer (when paid_by column is blank/unmatched)
                  </label>
                  <select
                    value={csvPayerId}
                    onChange={(e) => setCsvPayerId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-emerald-500"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    CSV Content
                  </label>
                  <textarea
                    rows={6}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder="date,description,category,amount,paid_by&#10;2026-06-01,Hotel Dinner,FOOD,1500.00,Aarav"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-emerald-500"
                  />
                </div>

                {csvError && (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    {csvError}
                  </p>
                )}

                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowCsvModal(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={importingCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {importingCsv && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Import Expenses
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
