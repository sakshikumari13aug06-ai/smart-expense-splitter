"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Link2,
  Loader2,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { formatCents, SUPPORTED_CURRENCIES } from "@/lib/accounting";
import type { GroupSummaryCard } from "@/lib/groups";

interface DashboardClientProps {
  userName: string;
  initialGroups: GroupSummaryCard[];
  owedToMeByCurrency: Record<string, number>;
  iOweByCurrency: Record<string, number>;
}

function formatMultiCurrency(map: Record<string, number>): string {
  const entries = Object.entries(map).filter(([, cents]) => cents > 0);
  if (entries.length === 0) return formatCents(0, "INR");
  return entries.map(([curr, cents]) => formatCents(cents, curr)).join(" · ");
}

export function DashboardClient({
  userName,
  initialGroups,
  owedToMeByCurrency,
  iOweByCurrency,
}: DashboardClientProps) {
  const router = useRouter();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);

  // Create Group form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [budget, setBudget] = useState("");
  const [memberRows, setMemberRows] = useState<
    { displayName: string; email: string }[]
  >([{ displayName: "", email: "" }]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);

  // Join Group form state
  const [inviteInput, setInviteInput] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  function addMemberRow() {
    setMemberRows((prev) => [...prev, { displayName: "", email: "" }]);
  }

  function removeMemberRow(idx: number) {
    setMemberRows((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleLoadSampleGroup() {
    setLoadingSample(true);
    try {
      const res = await fetch("/api/groups/sample", { method: "POST" });
      if (res.ok) {
        const json = await res.json();
        router.push(`/groups/${json.group.id}`);
        router.refresh();
      }
    } finally {
      setLoadingSample(false);
    }
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const cleanedMembers = memberRows
        .map((m) => ({
          displayName: m.displayName.trim(),
          email: m.email.trim(),
        }))
        .filter((m) => m.displayName.length > 0);

      const res = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description.trim() || null,
          currency,
          budget: budget.trim() || null,
          initialMembers: cleanedMembers,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCreateError(json.error ?? "Failed to create group.");
        return;
      }

      setShowCreateModal(false);
      router.push(`/groups/${json.group.id}`);
      router.refresh();
    } catch {
      setCreateError("Network error creating group.");
    } finally {
      setCreating(false);
    }
  }

  function extractToken(raw: string): string {
    const trimmed = raw.trim();
    const match = trimmed.match(/\/join\/([A-Za-z0-9_-]+)/);
    return match ? match[1] : trimmed;
  }

  function handleInspectInvite(e: React.FormEvent) {
    e.preventDefault();
    setJoinError(null);
    const token = extractToken(inviteInput);
    if (token.length < 4) {
      setJoinError("Enter a valid invite code or invite URL.");
      return;
    }
    setJoining(true);
    router.push(`/join/${encodeURIComponent(token)}`);
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Welcome back, {userName.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage shared roommate bills, trip ledgers, and optimal ₹ settlement
            plans.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setJoinError(null);
              setInviteInput("");
              setShowJoinModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <Link2 className="h-4 w-4" />
            Join via Invite
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setName("");
              setDescription("");
              setCurrency("INR");
              setMemberRows([{ displayName: "", email: "" }]);
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B1411] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#13221D] active:scale-[0.99]"
          >
            <Plus className="h-4 w-4" />
            New Group
          </button>
        </div>
      </motion.div>

      {/* Portfolio Balance KPIs */}
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Total Owed To You",
            value: formatMultiCurrency(owedToMeByCurrency),
            sub: "Across all active groups after simplification",
            valueClass: "text-emerald-700",
          },
          {
            label: "Total You Owe",
            value: formatMultiCurrency(iOweByCurrency),
            sub: "Remaining balance pending settlement",
            valueClass: "text-rose-600",
          },
          {
            label: "Active Groups",
            value: String(initialGroups.length),
            sub: "Multi-tenant ledgers with PDF & CSV export",
            valueClass: "text-slate-900",
          },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: idx * 0.06 }}
            className="rounded-2xl border border-slate-900/10 bg-white p-5 shadow-2xs transition hover:border-slate-900/20 hover:shadow-md"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {kpi.label}
            </p>
            <p className={`mt-2 text-2xl font-bold tabular-nums ${kpi.valueClass}`}>
              {kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{kpi.sub}</p>
          </motion.div>
        ))}
      </div>

      {/* Group Cards */}
      <div className="mt-8">
        <h2 className="text-base font-semibold text-slate-900">Your Groups</h2>

        {initialGroups.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mt-4 flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-slate-900">
              No expense groups yet
            </h3>
            <p className="mt-1 max-w-md text-sm text-slate-600">
              Create your first group in Indian Rupees (₹) for a trip or shared
              flat, or load a sample Goa trip group to explore charts and exports
              immediately.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B1411] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#13221D]"
              >
                <Plus className="h-4 w-4" />
                Create First Group
              </button>
              <button
                type="button"
                disabled={loadingSample}
                onClick={handleLoadSampleGroup}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
              >
                {loadingSample ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Load Sample INR Goa Trip
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {initialGroups.map((g, idx) => {
              const netLabel =
                g.myNetCents > 0
                  ? `You are owed ${formatCents(g.myNetCents, g.currency)}`
                  : g.myNetCents < 0
                    ? `You owe ${formatCents(-g.myNetCents, g.currency)}`
                    : "All settled up";
              const netBadgeClass =
                g.myNetCents > 0
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : g.myNetCents < 0
                    ? "bg-rose-50 text-rose-700 border-rose-200"
                    : "bg-slate-100 text-slate-600 border-slate-200";

              return (
                <motion.div
                  key={g.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: idx * 0.05 }}
                >
                  <Link
                    href={`/groups/${g.id}`}
                    className="group flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition duration-300 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-lg"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-lg font-bold text-slate-900 transition group-hover:text-emerald-700">
                            {g.name}
                          </h3>
                          {g.description && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                              {g.description}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700">
                          {g.currency}
                        </span>
                      </div>

                      <div
                        className={`mt-4 inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums ${netBadgeClass}`}
                      >
                        {netLabel}
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-600">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
                          {g.memberCount}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Receipt className="h-3.5 w-3.5 text-slate-400" />
                          {g.expenseCount} bills
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-900 tabular-nums">
                        {formatCents(g.totalExpenseCents, g.currency)}
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                      </span>
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Group Modal */}
      <AnimatePresence>
        {showCreateModal && (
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
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="text-lg font-bold text-slate-900">
                  Create Expense Group
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {createError && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                  {createError}
                </div>
              )}

              <form onSubmit={handleCreateGroup} className="mt-4 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Group name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Manali Road Trip or Flat 4B"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-700">
                      Description (optional)
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Weekend stay, cabs & meals"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Currency
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                    >
                      {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-sm font-medium text-slate-700">
                      Spending Budget Cap (optional, {currency})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      placeholder="e.g. 20000.00 (alerts members at 80% & 100%)"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-sm font-medium text-slate-700">
                      Add roommates or trip members
                    </label>
                    <button
                      type="button"
                      onClick={addMemberRow}
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      + Add person
                    </button>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    You are added automatically. You can also share an invite link
                    later.
                  </p>

                  <div className="mt-2.5 space-y-2">
                    {memberRows.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Name (e.g. Priya)"
                          value={row.displayName}
                          onChange={(e) =>
                            setMemberRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, displayName: e.target.value } : r,
                              ),
                            )
                          }
                          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                        />
                        <input
                          type="email"
                          placeholder="Gmail (optional)"
                          value={row.email}
                          onChange={(e) =>
                            setMemberRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, email: e.target.value } : r,
                              ),
                            )
                          }
                          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                        />
                        {memberRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeMemberRow(idx)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create Group
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Join Modal */}
      <AnimatePresence>
        {showJoinModal && (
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
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="text-lg font-bold text-slate-900">
                  Join Group via Invite
                </h2>
                <button
                  type="button"
                  onClick={() => setShowJoinModal(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {joinError && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                  {joinError}
                </div>
              )}

              <form onSubmit={handleInspectInvite} className="mt-4 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Invite code or full URL
                  </label>
                  <input
                    type="text"
                    required
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                    placeholder="e.g. goa-villa-2026 or https://.../join/goa-villa-2026"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div className="flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowJoinModal(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={joining}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {joining && <Loader2 className="h-4 w-4 animate-spin" />}
                    Continue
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
