import "server-only";
import type { PrismaClient } from "@prisma/client";
import { getConfiguredAdminEmails, isAdminEmail } from "./admin-config";
import { AuthError, getSessionUser, type SessionUser } from "./auth";
import { withPostgresAuthSchemaSync } from "./db-compat";
import { DomainError } from "./groups";
import { prisma } from "./prisma";

export interface AdminUserRecord {
  id: string;
  name: string;
  email: string;
  mobileNumber: string | null;
  emailVerifiedAt: string | null;
  mobileVerifiedAt: string | null;
  isActive: boolean;
  isAdmin: boolean;
  isDemo: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  counts: {
    memberships: number;
    createdGroups: number;
    createdExpenses: number;
    settlements: number;
    sessions: number;
  };
}

export interface AdminUsersOverview {
  users: AdminUserRecord[];
  stats: {
    totalUsers: number;
    filteredUsers: number;
    verifiedUsers: number;
    adminUsers: number;
    recentLogins24h: number;
    totalGroups: number;
    totalExpenses: number;
    adminConfigured: boolean;
  };
}

export interface DeleteUserResult {
  deletedUserId: string;
  deletedEmail: string;
  deletedName: string;
  deletedGroupsCount: number;
}

export interface LoginAuditRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  method: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

/**
 * Ensures the active session belongs to a configured administrator email.
 */
export async function requireAdminUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthError("Unauthorized. Please sign in to continue.", 401);
  }
  if (!isAdminEmail(user.email)) {
    throw new AuthError(
      "Forbidden. Administrator privileges are required to view or remove users.",
      403,
    );
  }
  return user;
}

export async function ensureConfiguredAdminAccount(
  email: string,
  db: PrismaClient = prisma,
): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!isAdminEmail(normalized)) return false;

  const rawHash = (process.env.ADMIN_PASSWORD_HASH || "")
    .trim()
    .replace(/^['"]|['"]$/g, "");
  if (!rawHash.startsWith("$2") || rawHash.length < 50) return false;

  const existing = await db.user.findUnique({
    where: { email: normalized },
    select: { id: true },
  });
  if (existing) return false;

  await db.user.create({
    data: {
      email: normalized,
      name: "Administrator",
      passwordHash: rawHash,
      emailVerifiedAt: new Date(),
      isActive: true,
    },
  });
  return true;
}

/**
 * Fetches all registered users (without password or token hashes) plus summary stats.
 */
export async function listUsersForAdmin(
  searchQuery?: string,
  db: PrismaClient = prisma,
): Promise<AdminUsersOverview> {
  const query = searchQuery?.trim().toLowerCase() ?? "";

  return withPostgresAuthSchemaSync(async () => {
    const [rows, totalGroups, totalExpenses] = await Promise.all([
      db.user.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          mobileNumber: true,
          emailVerifiedAt: true,
          mobileVerifiedAt: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              memberships: true,
              createdGroups: true,
              createdExpenses: true,
              settlements: true,
              sessions: true,
            },
          },
        },
      }),
      db.group.count(),
      db.expense.count(),
    ]);

    const mapped: AdminUserRecord[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      mobileNumber: row.mobileNumber,
      emailVerifiedAt: row.emailVerifiedAt
        ? row.emailVerifiedAt.toISOString()
        : null,
      mobileVerifiedAt: row.mobileVerifiedAt
        ? row.mobileVerifiedAt.toISOString()
        : null,
      isActive: row.isActive,
      isAdmin: isAdminEmail(row.email),
      isDemo: row.email.toLowerCase().endsWith("@splitwise-demo.dev"),
      lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      counts: {
        memberships: row._count.memberships,
        createdGroups: row._count.createdGroups,
        createdExpenses: row._count.createdExpenses,
        settlements: row._count.settlements,
        sessions: row._count.sessions,
      },
    }));

    const dayAgoMs = Date.now() - 24 * 60 * 60 * 1000;
    const filtered = query
      ? mapped.filter(
          (u) =>
            u.name.toLowerCase().includes(query) ||
            u.email.toLowerCase().includes(query) ||
            (u.mobileNumber?.toLowerCase().includes(query) ?? false),
        )
      : mapped;

    return {
      users: filtered,
      stats: {
        totalUsers: mapped.length,
        filteredUsers: filtered.length,
        verifiedUsers: mapped.filter(
          (u) => Boolean(u.emailVerifiedAt || u.mobileVerifiedAt),
        ).length,
        adminUsers: mapped.filter((u) => u.isAdmin).length,
        recentLogins24h: mapped.filter(
          (u) =>
            u.lastLoginAt !== null && new Date(u.lastLoginAt).getTime() >= dayAgoMs,
        ).length,
        totalGroups,
        totalExpenses,
        adminConfigured: getConfiguredAdminEmails().length > 0,
      },
    };
  });
}

/**
 * Safely deletes a user account, its owned groups, and auth tokens inside an atomic
 * transaction while preserving shared expenses/settlements in other users' groups.
 */
export async function deleteUserByAdmin(
  targetUserId: string,
  actorUser: Pick<SessionUser, "id" | "email">,
  db: PrismaClient = prisma,
): Promise<DeleteUserResult> {
  const cleanTargetId = targetUserId.trim();
  if (!cleanTargetId) {
    throw new DomainError("User ID is required.", 400);
  }
  if (cleanTargetId === actorUser.id) {
    throw new DomainError(
      "You cannot remove your own currently signed-in administrator account.",
      400,
    );
  }

  return withPostgresAuthSchemaSync(async () => {
    const targetUser = await db.user.findUnique({
      where: { id: cleanTargetId },
      select: {
        id: true,
        email: true,
        mobileNumber: true,
        name: true,
      },
    });

    if (!targetUser) {
      throw new DomainError("User account not found.", 404);
    }
    if (isAdminEmail(targetUser.email)) {
      throw new DomainError(
        "Protected administrator accounts cannot be removed from the panel.",
        400,
      );
    }

    return db.$transaction(async (tx) => {
      const ownedGroups = await tx.group.findMany({
        where: { createdById: cleanTargetId },
        select: { id: true },
      });
      const ownedGroupIds = ownedGroups.map((g) => g.id);

      // Delete full owned-group graphs in child-before-parent order to satisfy Restrict FKs.
      if (ownedGroupIds.length > 0) {
        await tx.expenseShare.deleteMany({
          where: { expense: { groupId: { in: ownedGroupIds } } },
        });
        await tx.expense.deleteMany({
          where: { groupId: { in: ownedGroupIds } },
        });
        await tx.settlement.deleteMany({
          where: { groupId: { in: ownedGroupIds } },
        });
        await tx.groupMember.deleteMany({
          where: { groupId: { in: ownedGroupIds } },
        });
        await tx.group.deleteMany({
          where: { id: { in: ownedGroupIds } },
        });
      }

      // Preserve expenses and settlements created by this user in other owners' groups
      // by transferring attribution to each group's owner before deleting the User record.
      const [otherExpenses, otherSettlements] = await Promise.all([
        tx.expense.findMany({
          where: { createdByUserId: cleanTargetId },
          select: {
            groupId: true,
            group: { select: { createdById: true } },
          },
        }),
        tx.settlement.findMany({
          where: { createdByUserId: cleanTargetId },
          select: {
            groupId: true,
            group: { select: { createdById: true } },
          },
        }),
      ]);

      const groupOwnerMap = new Map<string, string>();
      for (const row of [...otherExpenses, ...otherSettlements]) {
        const ownerId =
          row.group.createdById !== cleanTargetId
            ? row.group.createdById
            : actorUser.id;
        groupOwnerMap.set(row.groupId, ownerId);
      }

      for (const [groupId, fallbackOwnerId] of groupOwnerMap.entries()) {
        await tx.expense.updateMany({
          where: { groupId, createdByUserId: cleanTargetId },
          data: { createdByUserId: fallbackOwnerId },
        });
        await tx.settlement.updateMany({
          where: { groupId, createdByUserId: cleanTargetId },
          data: { createdByUserId: fallbackOwnerId },
        });
      }

      // Detach user identity & email from surviving memberships without breaking group balances.
      await tx.groupMember.updateMany({
        where: { userId: cleanTargetId },
        data: { userId: null, email: null },
      });

      const otpTargets = [
        targetUser.email,
        ...(targetUser.mobileNumber ? [targetUser.mobileNumber] : []),
      ];
      await tx.loginAuditEvent.deleteMany({ where: { userId: cleanTargetId } });
      await tx.userNotification.deleteMany({ where: { userId: cleanTargetId } });
      await tx.userSession.deleteMany({ where: { userId: cleanTargetId } });
      await tx.passwordResetToken.deleteMany({
        where: { userId: cleanTargetId },
      });
      await tx.otpChallenge.deleteMany({
        where: {
          OR: [{ userId: cleanTargetId }, { target: { in: otpTargets } }],
        },
      });

      await tx.user.delete({ where: { id: cleanTargetId } });

      return {
        deletedUserId: targetUser.id,
        deletedEmail: targetUser.email,
        deletedName: targetUser.name,
        deletedGroupsCount: ownedGroupIds.length,
      };
    });
  });
}

export async function setUserActiveStatusByAdmin(
  targetUserId: string,
  isActive: boolean,
  actorUser: Pick<SessionUser, "id" | "email">,
  db: PrismaClient = prisma,
): Promise<{ id: string; email: string; name: string; isActive: boolean }> {
  const cleanTargetId = targetUserId.trim();
  if (!cleanTargetId) {
    throw new DomainError("User ID is required.", 400);
  }
  if (cleanTargetId === actorUser.id && !isActive) {
    throw new DomainError(
      "You cannot suspend your own currently signed-in administrator account.",
      400,
    );
  }

  return withPostgresAuthSchemaSync(async () => {
    const targetUser = await db.user.findUnique({
      where: { id: cleanTargetId },
      select: { id: true, email: true, name: true },
    });
    if (!targetUser) {
      throw new DomainError("User account not found.", 404);
    }
    if (isAdminEmail(targetUser.email) && !isActive) {
      throw new DomainError(
        "Protected administrator accounts cannot be suspended.",
        400,
      );
    }

    const updated = await db.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: cleanTargetId },
        data: { isActive },
        select: { id: true, email: true, name: true, isActive: true },
      });
      if (!isActive) {
        await tx.userSession.deleteMany({ where: { userId: cleanTargetId } });
      }
      return user;
    });

    return updated;
  });
}

export async function listRecentLoginAuditsForAdmin(
  limit = 25,
  db: PrismaClient = prisma,
): Promise<LoginAuditRecord[]> {
  return withPostgresAuthSchemaSync(async () => {
    const rows = await db.loginAuditEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        userId: true,
        method: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        user: {
          select: { name: true, email: true },
        },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      userName: row.user.name,
      userEmail: row.user.email,
      method: row.method,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent,
      createdAt: row.createdAt.toISOString(),
    }));
  });
}
