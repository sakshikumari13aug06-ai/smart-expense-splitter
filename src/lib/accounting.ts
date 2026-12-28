export const SUPPORTED_CURRENCIES = {
  INR: { code: "INR", symbol: "₹", name: "Indian Rupee" },
  USD: { code: "USD", symbol: "$", name: "US Dollar" },
  EUR: { code: "EUR", symbol: "€", name: "Euro" },
  GBP: { code: "GBP", symbol: "£", name: "British Pound" },
  CAD: { code: "CAD", symbol: "CA$", name: "Canadian Dollar" },
  AUD: { code: "AUD", symbol: "A$", name: "Australian Dollar" },
} as const;

export type CurrencyCode = keyof typeof SUPPORTED_CURRENCIES;

export const EXPENSE_CATEGORIES = {
  FOOD: { key: "FOOD", label: "Dining & Drinks", color: "#059669" },
  GROCERIES: { key: "GROCERIES", label: "Groceries", color: "#10b981" },
  LODGING: { key: "LODGING", label: "Lodging & Rent", color: "#4f46e5" },
  TRANSPORT: { key: "TRANSPORT", label: "Transport & Travel", color: "#0284c7" },
  UTILITIES: { key: "UTILITIES", label: "Utilities & Bills", color: "#d97706" },
  ENTERTAINMENT: { key: "ENTERTAINMENT", label: "Activities & Fun", color: "#db2777" },
  OTHER: { key: "OTHER", label: "Other", color: "#64748b" },
} as const;

export type ExpenseCategory = keyof typeof EXPENSE_CATEGORIES;
export type SplitType = "EQUAL" | "EXACT" | "PERCENT";

export interface LedgerMemberInput {
  id: string;
  displayName: string;
  role?: string;
}

export interface LedgerExpenseShareInput {
  memberId: string;
  owedCents: number;
  basisPoints?: number | null;
}

export interface LedgerExpenseInput {
  id: string;
  paidByMemberId: string;
  amountCents: number;
  category: string;
  incurredAt: Date | string;
  shares: LedgerExpenseShareInput[];
}

export interface LedgerSettlementInput {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amountCents: number;
  settledAt: Date | string;
}

export interface MemberBalance {
  memberId: string;
  displayName: string;
  paidCents: number;
  owedCents: number;
  settlementsSentCents: number;
  settlementsReceivedCents: number;
  netCents: number;
}

export interface SimplifiedTransfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountCents: number;
}

export interface CategorySummary {
  category: ExpenseCategory;
  label: string;
  color: string;
  amountCents: number;
  count: number;
  percentage: number;
}

export interface TimelinePoint {
  dateKey: string;
  label: string;
  amountCents: number;
}

export interface LedgerAnalysis {
  totalExpenseCents: number;
  totalSettlementCents: number;
  totalOutstandingCents: number;
  memberBalances: MemberBalance[];
  simplifiedTransfers: SimplifiedTransfer[];
  naiveTransactionCount: number;
  simplifiedTransactionCount: number;
  transactionsSaved: number;
  categoryBreakdown: CategorySummary[];
  timeline: TimelinePoint[];
}

/**
 * Strictly parses a decimal currency string (e.g. "12.50", "₹1,200") into integer minor units
 * (paise/cents) without using IEEE-754 floating-point multiplication.
 */
export function parseCurrencyToCents(raw: string): number {
  const cleaned = raw
    .trim()
    .replace(/,/g, "")
    .replace(/^(?:₹|\$|€|£|INR\s*|Rs\.?\s*)/i, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    throw new Error("Invalid currency amount. Enter up to 2 decimal places.");
  }
  const [wholePart, fracPart = ""] = cleaned.split(".");
  const whole = Number.parseInt(wholePart, 10);
  const cents = Number.parseInt(fracPart.padEnd(2, "0"), 10);
  const total = whole * 100 + cents;
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error("Currency amount is out of safe integer bounds.");
  }
  return total;
}

export function parsePositiveCurrencyToCents(raw: string): number {
  const cents = parseCurrencyToCents(raw);
  if (cents <= 0) {
    throw new Error("Amount must be greater than zero.");
  }
  return cents;
}

export function formatCents(cents: number, currency: string = "INR"): string {
  const code = currency in SUPPORTED_CURRENCIES ? currency : "INR";
  const locale = code === "INR" ? "en-IN" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatCentsPlain(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}${whole}.${frac}`;
}

/**
 * Splits an integer cent total equally across unique participants with deterministic
 * remainder allocation so SUM(owedCents) === amountCents always holds.
 */
export function computeEqualShares(
  amountCents: number,
  memberIds: string[],
): { memberId: string; owedCents: number }[] {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new Error("Expense amount must be a positive integer in cents.");
  }
  const uniqueIds = Array.from(new Set(memberIds)).sort();
  if (uniqueIds.length === 0) {
    throw new Error("At least one participant is required.");
  }

  const base = Math.floor(amountCents / uniqueIds.length);
  const remainder = amountCents % uniqueIds.length;

  return uniqueIds.map((memberId, index) => ({
    memberId,
    owedCents: base + (index < remainder ? 1 : 0),
  }));
}

/**
 * Validates exact per-member cent splits against the total expense amount.
 */
export function computeExactShares(
  amountCents: number,
  shares: { memberId: string; owedCents: number }[],
): { memberId: string; owedCents: number }[] {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new Error("Expense amount must be a positive integer in cents.");
  }
  if (shares.length === 0) {
    throw new Error("At least one participant share is required.");
  }

  const seen = new Set<string>();
  let total = 0;

  for (const share of shares) {
    if (seen.has(share.memberId)) {
      throw new Error("Duplicate participant in exact split.");
    }
    if (!Number.isInteger(share.owedCents) || share.owedCents < 0) {
      throw new Error("Each share must be a non-negative integer in cents.");
    }
    seen.add(share.memberId);
    total += share.owedCents;
  }

  if (total !== amountCents) {
    throw new Error(
      `Exact shares total (${formatCentsPlain(total)}) must equal expense total (${formatCentsPlain(amountCents)}).`,
    );
  }

  return shares
    .filter((s) => s.owedCents > 0)
    .map((s) => ({ memberId: s.memberId, owedCents: s.owedCents }));
}

/**
 * Allocates shares from integer basis points (10000 = 100.00%) using the Hamilton
 * largest-remainder method so no pennies are created or lost.
 */
export function computePercentShares(
  amountCents: number,
  shares: { memberId: string; basisPoints: number }[],
): { memberId: string; owedCents: number; basisPoints: number }[] {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new Error("Expense amount must be a positive integer in cents.");
  }
  if (shares.length === 0) {
    throw new Error("At least one participant is required.");
  }

  const seen = new Set<string>();
  let totalBps = 0;

  for (const s of shares) {
    if (seen.has(s.memberId)) {
      throw new Error("Duplicate participant in percentage split.");
    }
    if (!Number.isInteger(s.basisPoints) || s.basisPoints < 0) {
      throw new Error("Percentage basis points must be non-negative integers.");
    }
    seen.add(s.memberId);
    totalBps += s.basisPoints;
  }

  if (totalBps !== 10000) {
    throw new Error("Split percentages must sum to exactly 100.00%.");
  }

  const provisional = shares.map((s) => {
    const numerator = amountCents * s.basisPoints;
    return {
      memberId: s.memberId,
      basisPoints: s.basisPoints,
      owedCents: Math.floor(numerator / 10000),
      remainder: numerator % 10000,
    };
  });

  const allocated = provisional.reduce((acc, item) => acc + item.owedCents, 0);
  const remainingCents = amountCents - allocated;

  const priorityOrder = [...provisional].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder - a.remainder;
    }
    return a.memberId.localeCompare(b.memberId);
  });

  for (let i = 0; i < remainingCents; i += 1) {
    priorityOrder[i].owedCents += 1;
  }

  return provisional
    .filter((item) => item.owedCents > 0 || item.basisPoints > 0)
    .map((item) => ({
      memberId: item.memberId,
      owedCents: item.owedCents,
      basisPoints: item.basisPoints,
    }));
}

/**
 * Greedy max-creditor / max-debtor matching.
 * Given zero-sum member net balances, finds at most N - 1 transfers to settle all debts.
 */
export function simplifyNetBalances(
  balances: { memberId: string; displayName: string; netCents: number }[],
): SimplifiedTransfer[] {
  const sum = balances.reduce((acc, b) => acc + b.netCents, 0);
  if (sum !== 0) {
    throw new Error(`Ledger invariant violated: net balances sum to ${sum}, expected 0.`);
  }

  const creditors = balances
    .filter((b) => b.netCents > 0)
    .map((b) => ({
      memberId: b.memberId,
      displayName: b.displayName,
      amountCents: b.netCents,
    }));

  const debtors = balances
    .filter((b) => b.netCents < 0)
    .map((b) => ({
      memberId: b.memberId,
      displayName: b.displayName,
      amountCents: -b.netCents,
    }));

  const transfers: SimplifiedTransfer[] = [];

  const compareDesc = (
    a: { amountCents: number; memberId: string },
    b: { amountCents: number; memberId: string },
  ) => {
    if (b.amountCents !== a.amountCents) {
      return b.amountCents - a.amountCents;
    }
    return a.memberId.localeCompare(b.memberId);
  };

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(compareDesc);
    debtors.sort(compareDesc);

    const topCreditor = creditors[0];
    const topDebtor = debtors[0];
    const transferCents = Math.min(topCreditor.amountCents, topDebtor.amountCents);

    transfers.push({
      fromMemberId: topDebtor.memberId,
      fromName: topDebtor.displayName,
      toMemberId: topCreditor.memberId,
      toName: topCreditor.displayName,
      amountCents: transferCents,
    });

    topCreditor.amountCents -= transferCents;
    topDebtor.amountCents -= transferCents;

    if (topCreditor.amountCents === 0) {
      creditors.shift();
    }
    if (topDebtor.amountCents === 0) {
      debtors.shift();
    }
  }

  return transfers;
}

/**
 * Counts how many distinct pairwise transfers would exist after only bilateral
 * netting (without multi-party graph simplification), providing a fair O(N^2) baseline.
 */
function countPairwiseTransactions(
  expenses: LedgerExpenseInput[],
  settlements: LedgerSettlementInput[],
): number {
  const pairNets = new Map<string, number>();

  const addDirectedFlow = (fromId: string, toId: string, cents: number) => {
    if (fromId === toId || cents === 0) return;
    if (fromId < toId) {
      const key = `${fromId}::${toId}`;
      pairNets.set(key, (pairNets.get(key) ?? 0) + cents);
    } else {
      const key = `${toId}::${fromId}`;
      pairNets.set(key, (pairNets.get(key) ?? 0) - cents);
    }
  };

  for (const expense of expenses) {
    for (const share of expense.shares) {
      // Share participant owes the payer
      addDirectedFlow(share.memberId, expense.paidByMemberId, share.owedCents);
    }
  }

  for (const settlement of settlements) {
    // Settlement reduces what fromMember owes toMember (equivalent to reverse flow)
    addDirectedFlow(settlement.toMemberId, settlement.fromMemberId, settlement.amountCents);
  }

  let nonZeroEdges = 0;
  for (const net of pairNets.values()) {
    if (net !== 0) {
      nonZeroEdges += 1;
    }
  }
  return nonZeroEdges;
}

export function analyzeGroupLedger(
  members: LedgerMemberInput[],
  expenses: LedgerExpenseInput[],
  settlements: LedgerSettlementInput[],
): LedgerAnalysis {
  const balanceMap = new Map<string, MemberBalance>();
  for (const m of members) {
    balanceMap.set(m.id, {
      memberId: m.id,
      displayName: m.displayName,
      paidCents: 0,
      owedCents: 0,
      settlementsSentCents: 0,
      settlementsReceivedCents: 0,
      netCents: 0,
    });
  }

  const ensureMember = (memberId: string) => {
    const existing = balanceMap.get(memberId);
    if (existing) return existing;
    const fallback: MemberBalance = {
      memberId,
      displayName: "Former Member",
      paidCents: 0,
      owedCents: 0,
      settlementsSentCents: 0,
      settlementsReceivedCents: 0,
      netCents: 0,
    };
    balanceMap.set(memberId, fallback);
    return fallback;
  };

  let totalExpenseCents = 0;
  const categoryTotals = new Map<ExpenseCategory, { cents: number; count: number }>();
  const timelineTotals = new Map<string, number>();

  for (const expense of expenses) {
    totalExpenseCents += expense.amountCents;

    const payer = ensureMember(expense.paidByMemberId);
    payer.paidCents += expense.amountCents;

    for (const share of expense.shares) {
      const participant = ensureMember(share.memberId);
      participant.owedCents += share.owedCents;
    }

    const catKey: ExpenseCategory =
      expense.category in EXPENSE_CATEGORIES
        ? (expense.category as ExpenseCategory)
        : "OTHER";
    const prevCat = categoryTotals.get(catKey) ?? { cents: 0, count: 0 };
    categoryTotals.set(catKey, {
      cents: prevCat.cents + expense.amountCents,
      count: prevCat.count + 1,
    });

    const dateObj =
      expense.incurredAt instanceof Date
        ? expense.incurredAt
        : new Date(expense.incurredAt);
    const dateKey = Number.isNaN(dateObj.getTime())
      ? "Unknown"
      : dateObj.toISOString().slice(0, 10);
    timelineTotals.set(dateKey, (timelineTotals.get(dateKey) ?? 0) + expense.amountCents);
  }

  let totalSettlementCents = 0;
  for (const settlement of settlements) {
    totalSettlementCents += settlement.amountCents;
    const sender = ensureMember(settlement.fromMemberId);
    const receiver = ensureMember(settlement.toMemberId);
    sender.settlementsSentCents += settlement.amountCents;
    receiver.settlementsReceivedCents += settlement.amountCents;
  }

  const memberBalances = Array.from(balanceMap.values()).map((b) => ({
    ...b,
    netCents:
      b.paidCents - b.owedCents + b.settlementsSentCents - b.settlementsReceivedCents,
  }));

  const simplifiedTransfers = simplifyNetBalances(memberBalances);
  const naiveTransactionCount = countPairwiseTransactions(expenses, settlements);
  const simplifiedTransactionCount = simplifiedTransfers.length;
  const totalOutstandingCents = simplifiedTransfers.reduce(
    (acc, t) => acc + t.amountCents,
    0,
  );

  const categoryBreakdown: CategorySummary[] = Array.from(categoryTotals.entries())
    .map(([category, data]) => {
      const meta = EXPENSE_CATEGORIES[category];
      return {
        category,
        label: meta.label,
        color: meta.color,
        amountCents: data.cents,
        count: data.count,
        percentage:
          totalExpenseCents > 0
            ? Math.round((data.cents / totalExpenseCents) * 1000) / 10
            : 0,
      };
    })
    .sort((a, b) => b.amountCents - a.amountCents);

  const timeline: TimelinePoint[] = Array.from(timelineTotals.entries())
    .filter(([k]) => k !== "Unknown")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, amountCents]) => {
      const d = new Date(`${dateKey}T00:00:00Z`);
      const label = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
      return { dateKey, label, amountCents };
    });

  return {
    totalExpenseCents,
    totalSettlementCents,
    totalOutstandingCents,
    memberBalances,
    simplifiedTransfers,
    naiveTransactionCount,
    simplifiedTransactionCount,
    transactionsSaved: Math.max(0, naiveTransactionCount - simplifiedTransactionCount),
    categoryBreakdown,
    timeline,
  };
}

export interface ItemizedLineInput {
  name: string;
  amountCents: number;
  participantIds: string[];
}

/**
 * Splits line items by item participants and distributes GST/Tax + Tip proportionally
 * by each member's pre-tax subtotal using deterministic largest-remainder cent allocation.
 */
export function computeItemizedShares(input: {
  items: ItemizedLineInput[];
  taxPercent?: number;
  tipCents?: number;
  memberIds: string[];
}): {
  totalCents: number;
  subtotalCents: number;
  taxCents: number;
  tipCents: number;
  shares: { memberId: string; owedCents: number }[];
} {
  const validItems = input.items.filter((i) => i.amountCents > 0);
  if (validItems.length === 0) {
    throw new Error("Add at least one itemized entry with a positive price.");
  }

  const perMemberSubtotal = new Map<string, number>();
  for (const id of input.memberIds) {
    perMemberSubtotal.set(id, 0);
  }

  let subtotalCents = 0;
  for (const item of validItems) {
    const shares = computeEqualShares(item.amountCents, item.participantIds);
    subtotalCents += item.amountCents;
    for (const s of shares) {
      perMemberSubtotal.set(
        s.memberId,
        (perMemberSubtotal.get(s.memberId) ?? 0) + s.owedCents,
      );
    }
  }

  const taxPct = Math.max(0, Math.min(100, input.taxPercent ?? 0));
  const taxCents = Math.round((subtotalCents * taxPct) / 100);
  const tipCents = Math.max(0, Math.round(input.tipCents ?? 0));
  const extraCents = taxCents + tipCents;
  const totalCents = subtotalCents + extraCents;

  const activeEntries = Array.from(perMemberSubtotal.entries()).filter(
    ([, sub]) => sub > 0,
  );
  if (extraCents === 0 || activeEntries.length === 0 || subtotalCents <= 0) {
    return {
      totalCents,
      subtotalCents,
      taxCents,
      tipCents,
      shares: input.memberIds.map((memberId) => ({
        memberId,
        owedCents: perMemberSubtotal.get(memberId) ?? 0,
      })),
    };
  }

  // Largest-remainder apportionment of (tax + tip) across members proportional to subtotal
  const distributedExtra = new Map<string, number>();
  let assignedExtra = 0;
  const remainders: { memberId: string; rem: number }[] = [];

  for (const [memberId, sub] of activeEntries) {
    const exact = (extraCents * sub) / subtotalCents;
    const base = Math.floor(exact);
    distributedExtra.set(memberId, base);
    assignedExtra += base;
    remainders.push({ memberId, rem: exact - base });
  }

  remainders.sort((a, b) =>
    b.rem !== a.rem ? b.rem - a.rem : a.memberId.localeCompare(b.memberId),
  );
  const remainingPaise = extraCents - assignedExtra;
  for (let i = 0; i < remainingPaise; i++) {
    const target = remainders[i % remainders.length];
    if (target) {
      distributedExtra.set(
        target.memberId,
        (distributedExtra.get(target.memberId) ?? 0) + 1,
      );
    }
  }

  return {
    totalCents,
    subtotalCents,
    taxCents,
    tipCents,
    shares: input.memberIds.map((memberId) => ({
      memberId,
      owedCents:
        (perMemberSubtotal.get(memberId) ?? 0) +
        (distributedExtra.get(memberId) ?? 0),
    })),
  };
}
