import "server-only";
import { formatCentsPlain, parsePositiveCurrencyToCents } from "./accounting";
import { withPostgresAuthSchemaSync } from "./db-compat";
import {
  createExpenseInGroup,
  DomainError,
  requireGroupMembership,
} from "./groups";
import { prisma } from "./prisma";

export function computeNextRecurringDueDate(
  currentDueAt: Date,
  frequency: "WEEKLY" | "MONTHLY",
): Date {
  const next = new Date(currentDueAt.getTime());
  if (frequency === "WEEKLY") {
    next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }
  const day = next.getUTCDate();
  next.setUTCMonth(next.getUTCMonth() + 1);
  // Clamp month overflow (e.g., Jan 31 -> Feb 28/29 instead of Mar 3)
  if (next.getUTCDate() < day) {
    next.setUTCDate(0);
  }
  return next;
}

export async function createRecurringRuleInGroup(
  groupId: string,
  userId: string,
  input: {
    description: string;
    category: string;
    amount: string;
    paidByMemberId: string;
    frequency: "WEEKLY" | "MONTHLY";
    nextDueAt?: string;
  },
) {
  return withPostgresAuthSchemaSync(async () => {
    await requireGroupMembership(groupId, userId);

    const payer = await prisma.groupMember.findFirst({
      where: { id: input.paidByMemberId, groupId },
      select: { id: true },
    });
    if (!payer) {
      throw new DomainError("Selected payer is not a member of this group.", 400);
    }

    let amountCents: number;
    try {
      amountCents = parsePositiveCurrencyToCents(input.amount);
    } catch (err) {
      throw new DomainError((err as Error).message, 400);
    }

    const nextDueDate = input.nextDueAt ? new Date(input.nextDueAt) : new Date();
    if (Number.isNaN(nextDueDate.getTime())) {
      throw new DomainError("Invalid due date.", 400);
    }

    return prisma.recurringExpenseRule.create({
      data: {
        groupId,
        paidByMemberId: input.paidByMemberId,
        createdByUserId: userId,
        description: input.description,
        category: input.category,
        amountCents,
        frequency: input.frequency,
        nextDueAt: nextDueDate,
        isActive: true,
      },
    });
  });
}

export async function triggerRecurringRuleInGroup(
  groupId: string,
  ruleId: string,
  userId: string,
) {
  return withPostgresAuthSchemaSync(async () => {
    await requireGroupMembership(groupId, userId);

    const rule = await prisma.recurringExpenseRule.findFirst({
      where: { id: ruleId, groupId, isActive: true },
    });
    if (!rule) {
      throw new DomainError("Recurring expense rule not found.", 404);
    }

    const members = await prisma.groupMember.findMany({
      where: { groupId },
      select: { id: true },
    });
    const participantIds = members.map((m) => m.id);
    if (participantIds.length === 0) {
      throw new DomainError("No group members available to split bill.", 400);
    }

    const expense = await createExpenseInGroup(groupId, userId, {
      description: rule.description,
      category: rule.category,
      amount: formatCentsPlain(rule.amountCents),
      paidByMemberId: rule.paidByMemberId,
      splitType: "EQUAL",
      participantIds,
    });

    const freq = rule.frequency === "WEEKLY" ? "WEEKLY" : "MONTHLY";
    const updatedRule = await prisma.recurringExpenseRule.update({
      where: { id: rule.id },
      data: {
        nextDueAt: computeNextRecurringDueDate(rule.nextDueAt, freq),
      },
    });

    return { expense, rule: updatedRule };
  });
}

export async function deleteRecurringRuleFromGroup(
  groupId: string,
  ruleId: string,
  userId: string,
) {
  return withPostgresAuthSchemaSync(async () => {
    const actor = await requireGroupMembership(groupId, userId);
    const rule = await prisma.recurringExpenseRule.findFirst({
      where: { id: ruleId, groupId },
    });
    if (!rule) {
      throw new DomainError("Recurring rule not found.", 404);
    }

    if (actor.role !== "OWNER" && rule.createdByUserId !== userId) {
      throw new DomainError("You do not have permission to delete this rule.", 403);
    }

    await prisma.recurringExpenseRule.delete({ where: { id: rule.id } });
  });
}

export async function processDueRecurringRules(limit = 50): Promise<{
  processedCount: number;
  failedCount: number;
}> {
  return withPostgresAuthSchemaSync(async () => {
    const now = new Date();
    const dueRules = await prisma.recurringExpenseRule.findMany({
      where: { isActive: true, nextDueAt: { lte: now } },
      orderBy: { nextDueAt: "asc" },
      take: limit,
    });

    let processedCount = 0;
    let failedCount = 0;

    for (const rule of dueRules) {
      try {
        await triggerRecurringRuleInGroup(
          rule.groupId,
          rule.id,
          rule.createdByUserId,
        );
        processedCount += 1;
      } catch {
        failedCount += 1;
      }
    }

    return { processedCount, failedCount };
  });
}
