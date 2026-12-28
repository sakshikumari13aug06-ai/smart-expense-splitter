import "server-only";
import crypto from "node:crypto";
import { prisma } from "./prisma";
import {
  analyzeGroupLedger,
  computeEqualShares,
  computeExactShares,
  computePercentShares,
  formatCents,
  formatCentsPlain,
  parseCurrencyToCents,
  parsePositiveCurrencyToCents,
  type LedgerAnalysis,
} from "./accounting";
import { withPostgresAuthSchemaSync } from "./db-compat";
import type { GroupExportData } from "./export";
import { parseExpenseImportCsv } from "./import-csv";
import { dispatchAdminNotifications, notifyUsersInApp } from "./notifications";
import { getOtpChannelAvailability } from "./otp-delivery";

export class DomainError extends Error {
  status: number;
  constructor(message: string, status: number = 400) {
    super(message);
    this.status = status;
  }
}

function generateInviteToken(): string {
  return crypto.randomBytes(6).toString("base64url");
}

export async function requireGroupMembership(groupId: string, userId: string) {
  const membership = await prisma.groupMember.findFirst({
    where: { groupId, userId },
    include: {
      group: true,
    },
  });
  if (!membership) {
    throw new DomainError("Group not found or access denied.", 404);
  }
  return membership;
}

export interface GroupSummaryCard {
  id: string;
  name: string;
  description: string | null;
  currency: string;
  inviteToken: string;
  memberCount: number;
  expenseCount: number;
  totalExpenseCents: number;
  myNetCents: number;
  simplifiedTransactionCount: number;
  myRole: string;
  updatedAt: string;
}

export async function getUserGroupsOverview(userId: string): Promise<{
  groups: GroupSummaryCard[];
  totalOwedToMeCentsByCurrency: Record<string, number>;
  totalIOweCentsByCurrency: Record<string, number>;
}> {
  const memberships = await prisma.groupMember.findMany({
    where: { userId },
    include: {
      group: {
        include: {
          members: {
            select: { id: true, displayName: true, role: true },
          },
          expenses: {
            include: {
              shares: {
                select: { memberId: true, owedCents: true, basisPoints: true },
              },
            },
          },
          settlements: true,
        },
      },
    },
    orderBy: { group: { updatedAt: "desc" } },
  });

  const totalOwedToMeCentsByCurrency: Record<string, number> = {};
  const totalIOweCentsByCurrency: Record<string, number> = {};

  const groups: GroupSummaryCard[] = memberships.map((membership) => {
    const g = membership.group;
    const analysis = analyzeGroupLedger(g.members, g.expenses, g.settlements);
    const myBalance = analysis.memberBalances.find(
      (b) => b.memberId === membership.id,
    );
    const myNetCents = myBalance?.netCents ?? 0;

    if (myNetCents > 0) {
      totalOwedToMeCentsByCurrency[g.currency] =
        (totalOwedToMeCentsByCurrency[g.currency] ?? 0) + myNetCents;
    } else if (myNetCents < 0) {
      totalIOweCentsByCurrency[g.currency] =
        (totalIOweCentsByCurrency[g.currency] ?? 0) + -myNetCents;
    }

    return {
      id: g.id,
      name: g.name,
      description: g.description,
      currency: g.currency,
      inviteToken: g.inviteToken,
      memberCount: g.members.length,
      expenseCount: g.expenses.length,
      totalExpenseCents: analysis.totalExpenseCents,
      myNetCents,
      simplifiedTransactionCount: analysis.simplifiedTransactionCount,
      myRole: membership.role,
      updatedAt: g.updatedAt.toISOString(),
    };
  });

  return {
    groups,
    totalOwedToMeCentsByCurrency,
    totalIOweCentsByCurrency,
  };
}

export interface GroupWorkspaceData {
  group: {
    id: string;
    name: string;
    description: string | null;
    currency: string;
    budgetCents: number | null;
    inviteToken: string;
    createdAt: string;
  };
  currentMember: {
    id: string;
    displayName: string;
    role: string;
  };
  members: {
    id: string;
    displayName: string;
    email: string | null;
    upiId: string | null;
    role: string;
    isLinkedUser: boolean;
    joinedAt: string;
  }[];
  expenses: {
    id: string;
    description: string;
    category: string;
    amountCents: number;
    splitType: string;
    paidByMemberId: string;
    paidByName: string;
    createdByUserId: string;
    originalCurrency: string | null;
    originalAmountCents: number | null;
    fxRateScale: number | null;
    receiptDataUrl: string | null;
    incurredAt: string;
    canEdit: boolean;
    shares: {
      memberId: string;
      memberName: string;
      owedCents: number;
      basisPoints: number | null;
    }[];
  }[];
  settlements: {
    id: string;
    fromMemberId: string;
    fromName: string;
    toMemberId: string;
    toName: string;
    amountCents: number;
    note: string | null;
    settledAt: string;
    canDelete: boolean;
  }[];
  recurringRules: {
    id: string;
    description: string;
    category: string;
    amountCents: number;
    paidByMemberId: string;
    paidByName: string;
    frequency: "WEEKLY" | "MONTHLY";
    nextDueAt: string;
    canDelete: boolean;
  }[];
  comments: {
    id: string;
    expenseId: string | null;
    userId: string;
    authorName: string;
    kind: "COMMENT" | "ACTIVITY";
    body: string;
    createdAt: string;
  }[];
  analysis: LedgerAnalysis;
}

export async function getGroupWorkspaceData(
  groupId: string,
  userId: string,
): Promise<GroupWorkspaceData> {
  return withPostgresAuthSchemaSync(async () => {
    const membership = await requireGroupMembership(groupId, userId);

    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: {
          orderBy: [{ role: "desc" }, { joinedAt: "asc" }],
        },
        expenses: {
          orderBy: [{ incurredAt: "desc" }, { createdAt: "desc" }],
          include: {
            paidBy: { select: { id: true, displayName: true } },
            shares: {
              include: {
                member: { select: { id: true, displayName: true } },
              },
            },
          },
        },
        settlements: {
          orderBy: [{ settledAt: "desc" }, { createdAt: "desc" }],
          include: {
            fromMember: { select: { id: true, displayName: true } },
            toMember: { select: { id: true, displayName: true } },
          },
        },
        recurringRules: {
          where: { isActive: true },
          orderBy: { nextDueAt: "asc" },
        },
        comments: {
          orderBy: { createdAt: "desc" },
          take: 40,
        },
      },
    });

    if (!group) {
      throw new DomainError("Group not found.", 404);
    }

    const analysis = analyzeGroupLedger(
      group.members,
      group.expenses,
      group.settlements,
    );

    const isOwner = membership.role === "OWNER";
    const memberNameMap = new Map(
      group.members.map((m) => [m.id, m.displayName]),
    );

    return {
      group: {
        id: group.id,
        name: group.name,
        description: group.description,
        currency: group.currency,
        budgetCents: group.budgetCents ?? null,
        inviteToken: group.inviteToken,
        createdAt: group.createdAt.toISOString(),
      },
      currentMember: {
        id: membership.id,
        displayName: membership.displayName,
        role: membership.role,
      },
      members: group.members.map((m) => ({
        id: m.id,
        displayName: m.displayName,
        email: m.email,
        upiId: m.upiId ?? null,
        role: m.role,
        isLinkedUser: m.userId !== null,
        joinedAt: m.joinedAt.toISOString(),
      })),
      expenses: group.expenses.map((e) => ({
        id: e.id,
        description: e.description,
        category: e.category,
        amountCents: e.amountCents,
        splitType: e.splitType,
        paidByMemberId: e.paidByMemberId,
        paidByName: e.paidBy.displayName,
        createdByUserId: e.createdByUserId,
        originalCurrency: e.originalCurrency ?? null,
        originalAmountCents: e.originalAmountCents ?? null,
        fxRateScale: e.fxRateScale ?? null,
        receiptDataUrl: e.receiptDataUrl ?? null,
        incurredAt: e.incurredAt.toISOString(),
        canEdit:
          isOwner ||
          e.createdByUserId === userId ||
          e.paidByMemberId === membership.id,
        shares: e.shares.map((s) => ({
          memberId: s.memberId,
          memberName: s.member.displayName,
          owedCents: s.owedCents,
          basisPoints: s.basisPoints,
        })),
      })),
      settlements: group.settlements.map((s) => ({
        id: s.id,
        fromMemberId: s.fromMemberId,
        fromName: s.fromMember.displayName,
        toMemberId: s.toMemberId,
        toName: s.toMember.displayName,
        amountCents: s.amountCents,
        note: s.note,
        settledAt: s.settledAt.toISOString(),
        canDelete:
          isOwner ||
          s.createdByUserId === userId ||
          s.fromMemberId === membership.id ||
          s.toMemberId === membership.id,
      })),
      recurringRules: group.recurringRules.map((r) => ({
        id: r.id,
        description: r.description,
        category: r.category,
        amountCents: r.amountCents,
        paidByMemberId: r.paidByMemberId,
        paidByName: memberNameMap.get(r.paidByMemberId) ?? "Member",
        frequency: r.frequency === "WEEKLY" ? "WEEKLY" : "MONTHLY",
        nextDueAt: r.nextDueAt.toISOString(),
        canDelete: isOwner || r.createdByUserId === userId,
      })),
      comments: group.comments.map((c) => ({
        id: c.id,
        expenseId: c.expenseId ?? null,
        userId: c.userId,
        authorName: c.authorName,
        kind: c.kind === "ACTIVITY" ? "ACTIVITY" : "COMMENT",
        body: c.body,
        createdAt: c.createdAt.toISOString(),
      })),
      analysis,
    };
  });
}

function parseOptionalBudgetCents(raw: string | null | undefined): number | null {
  const cleaned = (raw ?? "").trim();
  if (!cleaned) return null;
  try {
    return parsePositiveCurrencyToCents(cleaned);
  } catch (err) {
    throw new DomainError((err as Error).message, 400);
  }
}

export async function createGroupForUser(
  user: { id: string; name: string; email: string },
  input: {
    name: string;
    description?: string | null;
    currency: string;
    budget?: string | null;
    initialMembers?: { displayName: string; email?: string }[];
  },
) {
  const budgetCents = parseOptionalBudgetCents(input.budget);
  return prisma.$transaction(async (tx) => {
    const group = await tx.group.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        currency: input.currency,
        budgetCents,
        inviteToken: generateInviteToken(),
        createdById: user.id,
      },
    });

    await tx.groupMember.create({
      data: {
        groupId: group.id,
        userId: user.id,
        displayName: user.name,
        email: user.email.toLowerCase(),
        role: "OWNER",
      },
    });

    if (input.initialMembers && input.initialMembers.length > 0) {
      for (const member of input.initialMembers) {
        const cleanEmail = member.email?.trim().toLowerCase() || null;
        if (cleanEmail && cleanEmail === user.email.toLowerCase()) {
          continue;
        }
        const matchedUser = cleanEmail
          ? await tx.user.findUnique({
              where: { email: cleanEmail },
              select: { id: true },
            })
          : null;

        await tx.groupMember.create({
          data: {
            groupId: group.id,
            userId: matchedUser?.id ?? null,
            displayName: member.displayName,
            email: cleanEmail,
            role: "MEMBER",
          },
        });
      }
    }

    return group;
  });
}

export async function updateGroupSettings(
  groupId: string,
  userId: string,
  input: {
    name?: string;
    description?: string | null;
    currency?: string;
    budget?: string | null;
    regenerateInvite?: boolean;
  },
) {
  const membership = await requireGroupMembership(groupId, userId);
  if (membership.role !== "OWNER") {
    throw new DomainError("Only group owners can update group settings.", 403);
  }

  const budgetCents =
    input.budget !== undefined ? parseOptionalBudgetCents(input.budget) : undefined;

  return prisma.group.update({
    where: { id: groupId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.currency !== undefined ? { currency: input.currency } : {}),
      ...(budgetCents !== undefined ? { budgetCents } : {}),
      ...(input.regenerateInvite ? { inviteToken: generateInviteToken() } : {}),
    },
  });
}

export async function deleteGroup(groupId: string, userId: string) {
  const membership = await requireGroupMembership(groupId, userId);
  if (membership.role !== "OWNER") {
    throw new DomainError("Only group owners can delete a group.", 403);
  }
  await prisma.group.delete({ where: { id: groupId } });
}

export async function addMemberToGroup(
  groupId: string,
  userId: string,
  input: { displayName: string; email?: string; upiId?: string | null },
) {
  await requireGroupMembership(groupId, userId);
  const cleanEmail = input.email?.trim().toLowerCase() || null;

  if (cleanEmail) {
    const existingByEmail = await prisma.groupMember.findFirst({
      where: { groupId, email: cleanEmail },
    });
    if (existingByEmail) {
      throw new DomainError("A member with that email already exists in this group.", 409);
    }
  }

  const matchedUser = cleanEmail
    ? await prisma.user.findUnique({
        where: { email: cleanEmail },
        select: { id: true, upiId: true },
      })
    : null;

  if (matchedUser) {
    const existingByUser = await prisma.groupMember.findFirst({
      where: { groupId, userId: matchedUser.id },
    });
    if (existingByUser) {
      throw new DomainError("This user is already a member of the group.", 409);
    }
  }

  return prisma.groupMember.create({
    data: {
      groupId,
      userId: matchedUser?.id ?? null,
      displayName: input.displayName,
      email: cleanEmail,
      upiId: input.upiId ?? matchedUser?.upiId ?? null,
      role: "MEMBER",
    },
  });
}

export async function updateMemberUpiInGroup(
  groupId: string,
  memberId: string,
  userId: string,
  upiId: string | null,
) {
  const actor = await requireGroupMembership(groupId, userId);
  if (actor.role !== "OWNER" && actor.id !== memberId) {
    throw new DomainError(
      "You can only update your own UPI ID unless you are the group owner.",
      403,
    );
  }

  const target = await prisma.groupMember.findFirst({
    where: { id: memberId, groupId },
    select: { id: true, userId: true },
  });
  if (!target) {
    throw new DomainError("Member not found in this group.", 404);
  }

  const updated = await prisma.groupMember.update({
    where: { id: memberId },
    data: { upiId },
  });

  if (target.userId === userId) {
    await prisma.user
      .update({
        where: { id: userId },
        data: { upiId },
      })
      .catch(() => undefined);
  }

  return updated;
}

export async function removeMemberFromGroup(
  groupId: string,
  memberId: string,
  userId: string,
) {
  const actor = await requireGroupMembership(groupId, userId);
  if (actor.role !== "OWNER" && actor.id !== memberId) {
    throw new DomainError("Only group owners can remove other members.", 403);
  }

  const target = await prisma.groupMember.findFirst({
    where: { id: memberId, groupId },
  });
  if (!target) {
    throw new DomainError("Member not found in this group.", 404);
  }

  if (target.role === "OWNER") {
    const ownerCount = await prisma.groupMember.count({
      where: { groupId, role: "OWNER" },
    });
    if (ownerCount <= 1) {
      throw new DomainError("Cannot remove the sole group owner.", 400);
    }
  }

  const [paidCount, shareCount, settlementCount] = await Promise.all([
    prisma.expense.count({ where: { paidByMemberId: memberId } }),
    prisma.expenseShare.count({ where: { memberId } }),
    prisma.settlement.count({
      where: { OR: [{ fromMemberId: memberId }, { toMemberId: memberId }] },
    }),
  ]);

  if (paidCount > 0 || shareCount > 0 || settlementCount > 0) {
    throw new DomainError(
      "Cannot remove a member with existing expenses or settlements.",
      400,
    );
  }

  await prisma.groupMember.delete({ where: { id: memberId } });
}

export async function getInvitePreview(inviteToken: string) {
  const group = await prisma.group.findUnique({
    where: { inviteToken },
    include: {
      members: {
        select: {
          id: true,
          displayName: true,
          email: true,
          userId: true,
          role: true,
        },
        orderBy: { joinedAt: "asc" },
      },
      _count: {
        select: { expenses: true },
      },
    },
  });
  if (!group) return null;

  return {
    groupId: group.id,
    name: group.name,
    description: group.description,
    currency: group.currency,
    memberCount: group.members.length,
    expenseCount: group._count.expenses,
    unclaimedMembers: group.members
      .filter((m) => m.userId === null)
      .map((m) => ({ id: m.id, displayName: m.displayName })),
  };
}

export async function joinGroupByInvite(
  user: { id: string; name: string; email: string },
  inviteToken: string,
  claimMemberId?: string,
) {
  const group = await prisma.group.findUnique({
    where: { inviteToken },
    include: { members: true },
  });
  if (!group) {
    throw new DomainError("Invalid or expired invite link.", 404);
  }

  const already = group.members.find((m) => m.userId === user.id);
  if (already) {
    return { groupId: group.id, alreadyMember: true };
  }

  const cleanEmail = user.email.toLowerCase();
  const claimTarget = claimMemberId
    ? group.members.find((m) => m.id === claimMemberId && m.userId === null)
    : group.members.find(
        (m) => m.userId === null && m.email?.toLowerCase() === cleanEmail,
      );

  if (claimMemberId && !claimTarget) {
    throw new DomainError("Selected member slot is unavailable or already claimed.", 400);
  }

  if (claimTarget) {
    await prisma.groupMember.update({
      where: { id: claimTarget.id },
      data: {
        userId: user.id,
        email: cleanEmail,
      },
    });
  } else {
    await prisma.groupMember.create({
      data: {
        groupId: group.id,
        userId: user.id,
        displayName: user.name,
        email: cleanEmail,
        role: "MEMBER",
      },
    });
  }

  const ownerUserIds = group.members
    .filter((m) => m.role === "OWNER" && m.userId && m.userId !== user.id)
    .map((m) => m.userId as string);
  if (ownerUserIds.length > 0) {
    await notifyUsersInApp(
      ownerUserIds.map((ownerId) => ({
        userId: ownerId,
        title: `New member joined ${group.name}`,
        message: `${user.name} (${cleanEmail}) joined your group via invite link.`,
        category: "SYSTEM",
      })),
    );
  }

  return { groupId: group.id, alreadyMember: false };
}

interface ParsedExpenseInput {
  description: string;
  category: string;
  amount: string;
  paidByMemberId: string;
  splitType: "EQUAL" | "EXACT" | "PERCENT";
  incurredAt?: string;
  originalCurrency?: string | null;
  originalAmount?: string | null;
  fxRate?: string | null;
  receiptDataUrl?: string | null;
  participantIds?: string[];
  exactShares?: { memberId: string; amount: string }[];
  percentShares?: { memberId: string; percent: number }[];
}

function parseFxMetadata(input: ParsedExpenseInput, groupCurrency: string): {
  originalCurrency: string | null;
  originalAmountCents: number | null;
  fxRateScale: number | null;
} {
  if (!input.originalCurrency || input.originalCurrency === groupCurrency || !input.originalAmount) {
    return { originalCurrency: null, originalAmountCents: null, fxRateScale: null };
  }
  const origCents = parsePositiveCurrencyToCents(input.originalAmount);
  const rateNum = Number.parseFloat((input.fxRate ?? "").trim());
  if (!Number.isFinite(rateNum) || rateNum <= 0) {
    throw new DomainError("Enter a valid positive FX conversion rate.", 400);
  }
  return {
    originalCurrency: input.originalCurrency,
    originalAmountCents: origCents,
    fxRateScale: Math.round(rateNum * 10000),
  };
}

function buildValidatedShares(
  validMemberIds: Set<string>,
  input: ParsedExpenseInput,
): {
  amountCents: number;
  shares: { memberId: string; owedCents: number; basisPoints?: number | null }[];
} {
  if (!validMemberIds.has(input.paidByMemberId)) {
    throw new DomainError("Selected payer is not a member of this group.", 400);
  }

  let amountCents: number;
  try {
    amountCents = parsePositiveCurrencyToCents(input.amount);
  } catch (err) {
    throw new DomainError((err as Error).message, 400);
  }

  if (input.splitType === "EQUAL") {
    const ids = input.participantIds ?? [];
    for (const id of ids) {
      if (!validMemberIds.has(id)) {
        throw new DomainError("Invalid participant in split.", 400);
      }
    }
    try {
      const shares = computeEqualShares(amountCents, ids);
      return { amountCents, shares };
    } catch (err) {
      throw new DomainError((err as Error).message, 400);
    }
  }

  if (input.splitType === "EXACT") {
    const entries = input.exactShares ?? [];
    const parsedEntries = entries.map((entry) => {
      if (!validMemberIds.has(entry.memberId)) {
        throw new DomainError("Invalid participant in exact split.", 400);
      }
      try {
        return {
          memberId: entry.memberId,
          owedCents: parseCurrencyToCents(entry.amount || "0"),
        };
      } catch (err) {
        throw new DomainError((err as Error).message, 400);
      }
    });
    try {
      const shares = computeExactShares(amountCents, parsedEntries);
      return { amountCents, shares };
    } catch (err) {
      throw new DomainError((err as Error).message, 400);
    }
  }

  // PERCENT
  const entries = input.percentShares ?? [];
  const bpsEntries = entries.map((entry) => {
    if (!validMemberIds.has(entry.memberId)) {
      throw new DomainError("Invalid participant in percentage split.", 400);
    }
    return {
      memberId: entry.memberId,
      basisPoints: Math.round(entry.percent * 100),
    };
  });

  try {
    const shares = computePercentShares(amountCents, bpsEntries);
    return { amountCents, shares };
  } catch (err) {
    throw new DomainError((err as Error).message, 400);
  }
}

export async function createExpenseInGroup(
  groupId: string,
  userId: string,
  input: ParsedExpenseInput,
) {
  const actor = await requireGroupMembership(groupId, userId);
  const members = await prisma.groupMember.findMany({
    where: { groupId },
    select: { id: true, userId: true, displayName: true },
  });
  const validMemberIds = new Set(members.map((m) => m.id));
  const { amountCents, shares } = buildValidatedShares(validMemberIds, input);
  const fxMeta = parseFxMetadata(input, actor.group.currency);

  const incurredDate = input.incurredAt ? new Date(input.incurredAt) : new Date();
  if (Number.isNaN(incurredDate.getTime())) {
    throw new DomainError("Invalid expense date.", 400);
  }

  const payer = members.find((m) => m.id === input.paidByMemberId);

  const created = await prisma.$transaction(async (tx) => {
    const expense = await tx.expense.create({
      data: {
        groupId,
        paidByMemberId: input.paidByMemberId,
        createdByUserId: userId,
        description: input.description,
        category: input.category,
        amountCents,
        splitType: input.splitType,
        originalCurrency: fxMeta.originalCurrency,
        originalAmountCents: fxMeta.originalAmountCents,
        fxRateScale: fxMeta.fxRateScale,
        receiptDataUrl: input.receiptDataUrl ?? null,
        incurredAt: incurredDate,
        shares: {
          create: shares.map((s) => ({
            memberId: s.memberId,
            owedCents: s.owedCents,
            basisPoints: s.basisPoints ?? null,
          })),
        },
      },
      include: { shares: true },
    });

    await tx.groupActivityComment.create({
      data: {
        groupId,
        expenseId: expense.id,
        userId,
        authorName: actor.displayName,
        kind: "ACTIVITY",
        body: `Added expense "${input.description}" (${formatCents(amountCents, actor.group.currency)}), paid by ${payer?.displayName ?? actor.displayName}.`,
      },
    });

    await tx.group.update({
      where: { id: groupId },
      data: { updatedAt: new Date() },
    });

    return expense;
  });

  const memberById = new Map(members.map((m) => [m.id, m]));
  const notifyEntries = shares
    .filter((s) => s.owedCents > 0)
    .map((s) => ({ share: s, member: memberById.get(s.memberId) }))
    .filter(
      (item): item is { share: (typeof shares)[number]; member: (typeof members)[number] } =>
        Boolean(item.member?.userId && item.member.userId !== userId),
    )
    .map(({ share, member }) => ({
      userId: member.userId as string,
      title: `New expense in ${actor.group.name}: ${input.description}`,
      message: `${payer?.displayName ?? actor.displayName} paid ${formatCents(amountCents, actor.group.currency)}. Your share is ${formatCents(share.owedCents, actor.group.currency)}.`,
      category: "SETTLEMENT" as const,
    }));

  if (actor.group.budgetCents && actor.group.budgetCents > 0) {
    const agg = await prisma.expense.aggregate({
      where: { groupId },
      _sum: { amountCents: true },
    });
    const newTotal = agg._sum.amountCents ?? 0;
    const prevTotal = newTotal - amountCents;
    const ratioNew = newTotal / actor.group.budgetCents;
    const ratioPrev = prevTotal / actor.group.budgetCents;
    const crossedHundred = ratioNew >= 1 && ratioPrev < 1;
    const crossedEighty = ratioNew >= 0.8 && ratioPrev < 0.8;
    if (crossedHundred || crossedEighty) {
      const linkedUsers = members
        .map((m) => m.userId)
        .filter((uid): uid is string => Boolean(uid));
      for (const uid of linkedUsers) {
        notifyEntries.push({
          userId: uid,
          title: crossedHundred
            ? `Budget exceeded in ${actor.group.name}`
            : `80% budget reached in ${actor.group.name}`,
          message: `Group spending reached ${formatCents(newTotal, actor.group.currency)} of your ${formatCents(actor.group.budgetCents, actor.group.currency)} budget.`,
          category: "SETTLEMENT",
        });
      }
    }
  }

  if (notifyEntries.length > 0) {
    await notifyUsersInApp(notifyEntries);
  }

  return created;
}

export async function updateExpenseInGroup(
  groupId: string,
  expenseId: string,
  userId: string,
  input: ParsedExpenseInput,
) {
  const actor = await requireGroupMembership(groupId, userId);
  const existing = await prisma.expense.findFirst({
    where: { id: expenseId, groupId },
  });
  if (!existing) {
    throw new DomainError("Expense not found.", 404);
  }

  const canEdit =
    actor.role === "OWNER" ||
    existing.createdByUserId === userId ||
    existing.paidByMemberId === actor.id;
  if (!canEdit) {
    throw new DomainError("You do not have permission to edit this expense.", 403);
  }

  const members = await prisma.groupMember.findMany({
    where: { groupId },
    select: { id: true },
  });
  const validMemberIds = new Set(members.map((m) => m.id));
  const { amountCents, shares } = buildValidatedShares(validMemberIds, input);

  const incurredDate = input.incurredAt
    ? new Date(input.incurredAt)
    : existing.incurredAt;
  if (Number.isNaN(incurredDate.getTime())) {
    throw new DomainError("Invalid expense date.", 400);
  }

  const fxMeta = parseFxMetadata(input, actor.group.currency);

  return prisma.$transaction(async (tx) => {
    await tx.expenseShare.deleteMany({ where: { expenseId } });
    const updated = await tx.expense.update({
      where: { id: expenseId },
      data: {
        paidByMemberId: input.paidByMemberId,
        description: input.description,
        category: input.category,
        amountCents,
        splitType: input.splitType,
        originalCurrency: fxMeta.originalCurrency,
        originalAmountCents: fxMeta.originalAmountCents,
        fxRateScale: fxMeta.fxRateScale,
        ...(input.receiptDataUrl !== undefined
          ? { receiptDataUrl: input.receiptDataUrl }
          : {}),
        incurredAt: incurredDate,
        shares: {
          create: shares.map((s) => ({
            memberId: s.memberId,
            owedCents: s.owedCents,
            basisPoints: s.basisPoints ?? null,
          })),
        },
      },
      include: { shares: true },
    });

    await tx.groupActivityComment.create({
      data: {
        groupId,
        expenseId: updated.id,
        userId,
        authorName: actor.displayName,
        kind: "ACTIVITY",
        body: `Updated expense "${input.description}" (${formatCents(amountCents, actor.group.currency)}).`,
      },
    });

    await tx.group.update({
      where: { id: groupId },
      data: { updatedAt: new Date() },
    });

    return updated;
  });
}

export async function deleteExpenseFromGroup(
  groupId: string,
  expenseId: string,
  userId: string,
) {
  const actor = await requireGroupMembership(groupId, userId);
  const existing = await prisma.expense.findFirst({
    where: { id: expenseId, groupId },
  });
  if (!existing) {
    throw new DomainError("Expense not found.", 404);
  }

  const canDelete =
    actor.role === "OWNER" ||
    existing.createdByUserId === userId ||
    existing.paidByMemberId === actor.id;
  if (!canDelete) {
    throw new DomainError("You do not have permission to delete this expense.", 403);
  }

  await prisma.$transaction([
    prisma.groupActivityComment.create({
      data: {
        groupId,
        userId,
        authorName: actor.displayName,
        kind: "ACTIVITY",
        body: `Deleted expense "${existing.description}" (${formatCents(existing.amountCents, actor.group.currency)}).`,
      },
    }),
    prisma.expense.delete({ where: { id: expenseId } }),
    prisma.group.update({ where: { id: groupId }, data: { updatedAt: new Date() } }),
  ]);
}

export async function createSettlementInGroup(
  groupId: string,
  userId: string,
  input: {
    fromMemberId: string;
    toMemberId: string;
    amount: string;
    note?: string | null;
    settledAt?: string;
  },
) {
  const actor = await requireGroupMembership(groupId, userId);
  if (input.fromMemberId === input.toMemberId) {
    throw new DomainError("Sender and recipient must be different members.", 400);
  }

  const members = await prisma.groupMember.findMany({
    where: { groupId, id: { in: [input.fromMemberId, input.toMemberId] } },
    select: { id: true, userId: true, displayName: true },
  });
  if (members.length !== 2) {
    throw new DomainError("Both members must belong to this group.", 400);
  }

  let amountCents: number;
  try {
    amountCents = parsePositiveCurrencyToCents(input.amount);
  } catch (err) {
    throw new DomainError((err as Error).message, 400);
  }

  const settledDate = input.settledAt ? new Date(input.settledAt) : new Date();
  if (Number.isNaN(settledDate.getTime())) {
    throw new DomainError("Invalid settlement date.", 400);
  }

  const settlement = await prisma.$transaction(async (tx) => {
    const created = await tx.settlement.create({
      data: {
        groupId,
        fromMemberId: input.fromMemberId,
        toMemberId: input.toMemberId,
        amountCents,
        note: input.note ?? null,
        settledAt: settledDate,
        createdByUserId: userId,
      },
    });
    await tx.group.update({
      where: { id: groupId },
      data: { updatedAt: new Date() },
    });
    return created;
  });

  const fromM = members.find((m) => m.id === input.fromMemberId);
  const toM = members.find((m) => m.id === input.toMemberId);
  const recipients = [fromM, toM].filter(
    (m): m is (typeof members)[number] => Boolean(m?.userId && m.userId !== userId),
  );
  if (recipients.length > 0) {
    await notifyUsersInApp(
      recipients.map((rec) => ({
        userId: rec.userId as string,
        title: `Settlement recorded in ${actor.group.name}`,
        message: `${fromM?.displayName ?? "Member"} paid ${toM?.displayName ?? "Member"} ${formatCents(amountCents, actor.group.currency)}${input.note ? ` (${input.note})` : ""}.`,
        category: "SETTLEMENT",
      })),
    );
  }

  return settlement;
}

export async function remindDebtorsInGroup(
  groupId: string,
  actorUser: { id: string; email: string; name: string },
): Promise<{
  notifiedCount: number;
  unlinkedDebtorsCount: number;
  emailsSent: number;
  emailsFailed: number;
}> {
  const actorMembership = await requireGroupMembership(groupId, actorUser.id);
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    include: {
      members: { select: { id: true, userId: true, displayName: true } },
      expenses: { include: { shares: true } },
      settlements: true,
    },
  });
  if (!group) {
    throw new DomainError("Group not found.", 404);
  }

  const analysis = analyzeGroupLedger(group.members, group.expenses, group.settlements);
  const memberById = new Map(group.members.map((m) => [m.id, m]));

  const debtorUserIds: string[] = [];
  let unlinkedDebtorsCount = 0;

  for (const bal of analysis.memberBalances) {
    if (bal.netCents >= 0) continue;
    const member = memberById.get(bal.memberId);
    if (!member) continue;
    if (!member.userId) {
      unlinkedDebtorsCount += 1;
      continue;
    }
    if (member.userId !== actorUser.id) {
      debtorUserIds.push(member.userId);
    }
  }

  if (debtorUserIds.length === 0) {
    if (unlinkedDebtorsCount > 0) {
      throw new DomainError(
        `${unlinkedDebtorsCount} pending member(s) have not joined with an account yet. Share the group invite link first.`,
        400,
      );
    }
    throw new DomainError("All linked group members are already settled up!", 400);
  }

  const { emailConfigured } = getOtpChannelAvailability();
  const res = await dispatchAdminNotifications({
    audience: "SELECTED",
    targetUserIds: debtorUserIds,
    title: `Settlement reminder for ${group.name}`,
    message: `${actorMembership.displayName} sent a settlement reminder in "${group.name}". Total pending group balance: ${formatCents(analysis.totalOutstandingCents, group.currency)}.`,
    category: "REMINDER",
    channel: emailConfigured ? "BOTH" : "IN_APP",
    actorEmail: actorUser.email,
  });

  return {
    notifiedCount: res.inAppCount,
    unlinkedDebtorsCount,
    emailsSent: res.emailsSent,
    emailsFailed: res.emailsFailed,
  };
}

export async function deleteSettlementFromGroup(
  groupId: string,
  settlementId: string,
  userId: string,
) {
  const actor = await requireGroupMembership(groupId, userId);
  const existing = await prisma.settlement.findFirst({
    where: { id: settlementId, groupId },
  });
  if (!existing) {
    throw new DomainError("Settlement not found.", 404);
  }

  const canDelete =
    actor.role === "OWNER" ||
    existing.createdByUserId === userId ||
    existing.fromMemberId === actor.id ||
    existing.toMemberId === actor.id;
  if (!canDelete) {
    throw new DomainError("You do not have permission to remove this settlement.", 403);
  }

  await prisma.$transaction([
    prisma.settlement.delete({ where: { id: settlementId } }),
    prisma.group.update({ where: { id: groupId }, data: { updatedAt: new Date() } }),
  ]);
}

export async function buildGroupExportData(
  groupId: string,
  userId: string,
): Promise<GroupExportData> {
  const workspace = await getGroupWorkspaceData(groupId, userId);

  return {
    groupName: workspace.group.name,
    currency: workspace.group.currency,
    generatedAt: new Date(),
    members: workspace.members.map((m) => ({
      id: m.id,
      displayName: m.displayName,
      role: m.role,
    })),
    expenses: workspace.expenses.map((e) => ({
      id: e.id,
      paidByMemberId: e.paidByMemberId,
      paidByName: e.paidByName,
      description: e.description,
      category: e.category,
      amountCents: e.amountCents,
      splitType: e.splitType,
      incurredAt: e.incurredAt,
      shares: e.shares.map((s) => ({
        memberId: s.memberId,
        owedCents: s.owedCents,
        basisPoints: s.basisPoints,
      })),
      shareSummary: e.shares
        .map((s) => `${s.memberName}: ${formatCentsPlain(s.owedCents)}`)
        .join("; "),
    })),
    settlements: workspace.settlements.map((s) => ({
      id: s.id,
      fromMemberId: s.fromMemberId,
      fromName: s.fromName,
      toMemberId: s.toMemberId,
      toName: s.toName,
      amountCents: s.amountCents,
      settledAt: s.settledAt,
      note: s.note,
    })),
  };
}

export async function postCommentInGroup(
  groupId: string,
  userId: string,
  input: { body: string; expenseId?: string | null },
) {
  const actor = await requireGroupMembership(groupId, userId);
  if (input.expenseId) {
    const exp = await prisma.expense.findFirst({
      where: { id: input.expenseId, groupId },
      select: { id: true },
    });
    if (!exp) {
      throw new DomainError("Referenced expense not found in this group.", 404);
    }
  }

  return prisma.groupActivityComment.create({
    data: {
      groupId,
      expenseId: input.expenseId ?? null,
      userId,
      authorName: actor.displayName,
      kind: "COMMENT",
      body: input.body.trim(),
    },
  });
}

export async function importCsvExpensesIntoGroup(
  groupId: string,
  userId: string,
  input: { csvText: string; defaultPaidByMemberId: string },
): Promise<{ importedCount: number }> {
  const actor = await requireGroupMembership(groupId, userId);
  const members = await prisma.groupMember.findMany({
    where: { groupId },
    select: { id: true, displayName: true },
  });
  const validIds = new Set(members.map((m) => m.id));
  if (!validIds.has(input.defaultPaidByMemberId)) {
    throw new DomainError("Default payer is not a member of this group.", 400);
  }

  let parsedRows;
  try {
    parsedRows = parseExpenseImportCsv(input.csvText);
  } catch (err) {
    throw new DomainError((err as Error).message, 400);
  }

  const allMemberIds = members.map((m) => m.id);
  const memberByName = new Map(
    members.map((m) => [m.displayName.trim().toLowerCase(), m.id]),
  );

  await prisma.$transaction(async (tx) => {
    for (const row of parsedRows) {
      const matchedPayerId =
        row.paidByName
          ? memberByName.get(row.paidByName.trim().toLowerCase()) ??
            input.defaultPaidByMemberId
          : input.defaultPaidByMemberId;

      const amountCents = parsePositiveCurrencyToCents(row.amount);
      const shares = computeEqualShares(amountCents, allMemberIds);
      await tx.expense.create({
        data: {
          groupId,
          paidByMemberId: matchedPayerId,
          createdByUserId: userId,
          description: row.description,
          category: row.category,
          amountCents,
          splitType: "EQUAL",
          incurredAt: new Date(row.incurredAt),
          shares: {
            create: shares.map((s) => ({
              memberId: s.memberId,
              owedCents: s.owedCents,
              basisPoints: null,
            })),
          },
        },
      });
    }

    await tx.groupActivityComment.create({
      data: {
        groupId,
        userId,
        authorName: actor.displayName,
        kind: "ACTIVITY",
        body: `Bulk imported ${parsedRows.length} expense${parsedRows.length === 1 ? "" : "s"} from CSV.`,
      },
    });

    await tx.group.update({
      where: { id: groupId },
      data: { updatedAt: new Date() },
    });
  });

  return { importedCount: parsedRows.length };
}
