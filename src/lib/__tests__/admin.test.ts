import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));

import { getConfiguredAdminEmails, isAdminEmail } from "../admin-config";
import {
  deleteUserByAdmin,
  ensureConfiguredAdminAccount,
  listUsersForAdmin,
  setUserActiveStatusByAdmin,
} from "../admin";
import { DomainError } from "../groups";

const originalAdminEmail = process.env.ADMIN_EMAIL;
const originalAdminEmails = process.env.ADMIN_EMAILS;
const originalAdminPasswordHash = process.env.ADMIN_PASSWORD_HASH;

afterEach(() => {
  if (originalAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
  else process.env.ADMIN_EMAIL = originalAdminEmail;

  if (originalAdminEmails === undefined) delete process.env.ADMIN_EMAILS;
  else process.env.ADMIN_EMAILS = originalAdminEmails;

  if (originalAdminPasswordHash === undefined) {
    delete process.env.ADMIN_PASSWORD_HASH;
  } else {
    process.env.ADMIN_PASSWORD_HASH = originalAdminPasswordHash;
  }
});

describe("admin email configuration", () => {
  it("normalizes single and multi-admin env configuration", () => {
    process.env.ADMIN_EMAIL = "  BossAdmin@Example.com ";
    process.env.ADMIN_EMAILS = "ops@example.com; invalid-token";

    expect(getConfiguredAdminEmails()).toEqual([
      "bossadmin@example.com",
      "ops@example.com",
    ]);
    expect(isAdminEmail("bossadmin@example.com")).toBe(true);
    expect(isAdminEmail("  OPS@EXAMPLE.COM  ")).toBe(true);
    expect(isAdminEmail("member@example.com")).toBe(false);
    expect(isAdminEmail(null)).toBe(false);
  });

  it("returns empty when no admin email env vars are set", () => {
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_EMAILS;

    expect(getConfiguredAdminEmails()).toEqual([]);
    expect(isAdminEmail("anyone@example.com")).toBe(false);
  });
});

function createAdminMockPrisma() {
  const ops: string[] = [];
  const sampleUsers = [
    {
      id: "u_admin",
      name: "Admin Owner",
      email: "admin@example.com",
      mobileNumber: "+919800000001",
      emailVerifiedAt: new Date("2026-01-01T00:00:00.000Z"),
      mobileVerifiedAt: null,
      isActive: true,
      lastLoginAt: new Date(),
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-02T00:00:00.000Z"),
      _count: {
        memberships: 1,
        createdGroups: 1,
        createdExpenses: 2,
        settlements: 0,
        sessions: 1,
      },
    },
    {
      id: "u_member",
      name: "Rohan Verma",
      email: "rohan@example.com",
      mobileNumber: "+919800000002",
      emailVerifiedAt: null,
      mobileVerifiedAt: null,
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date("2026-01-05T00:00:00.000Z"),
      updatedAt: new Date("2026-01-05T00:00:00.000Z"),
      _count: {
        memberships: 2,
        createdGroups: 1,
        createdExpenses: 3,
        settlements: 1,
        sessions: 2,
      },
    },
  ];

  const tx = {
    group: {
      findMany: vi.fn(async () => [{ id: "g_owned" }]),
      deleteMany: vi.fn(async (args: unknown) => {
        ops.push(`group.deleteMany:${JSON.stringify(args)}`);
        return { count: 1 };
      }),
    },
    expenseShare: {
      deleteMany: vi.fn(async () => {
        ops.push("expenseShare.deleteMany");
        return { count: 2 };
      }),
    },
    expense: {
      deleteMany: vi.fn(async () => {
        ops.push("expense.deleteMany");
        return { count: 1 };
      }),
      findMany: vi.fn(async () => [
        { groupId: "g_other", group: { createdById: "u_other_owner" } },
      ]),
      updateMany: vi.fn(async (args: unknown) => {
        ops.push(`expense.updateMany:${JSON.stringify(args)}`);
        return { count: 1 };
      }),
    },
    settlement: {
      deleteMany: vi.fn(async () => {
        ops.push("settlement.deleteMany");
        return { count: 0 };
      }),
      findMany: vi.fn(async () => [
        { groupId: "g_other", group: { createdById: "u_other_owner" } },
      ]),
      updateMany: vi.fn(async (args: unknown) => {
        ops.push(`settlement.updateMany:${JSON.stringify(args)}`);
        return { count: 1 };
      }),
    },
    groupMember: {
      deleteMany: vi.fn(async () => {
        ops.push("groupMember.deleteMany");
        return { count: 2 };
      }),
      updateMany: vi.fn(async (args: unknown) => {
        ops.push(`groupMember.updateMany:${JSON.stringify(args)}`);
        return { count: 1 };
      }),
    },
    groupActivityComment: {
      deleteMany: vi.fn(async () => {
        ops.push("groupActivityComment.deleteMany");
        return { count: 0 };
      }),
    },
    loginAuditEvent: {
      deleteMany: vi.fn(async () => {
        ops.push("loginAuditEvent.deleteMany");
        return { count: 0 };
      }),
    },
    userNotification: {
      deleteMany: vi.fn(async () => {
        ops.push("userNotification.deleteMany");
        return { count: 0 };
      }),
    },
    userSession: {
      deleteMany: vi.fn(async () => {
        ops.push("userSession.deleteMany");
        return { count: 2 };
      }),
    },
    passwordResetToken: {
      deleteMany: vi.fn(async () => {
        ops.push("passwordResetToken.deleteMany");
        return { count: 0 };
      }),
    },
    otpChallenge: {
      deleteMany: vi.fn(async () => {
        ops.push("otpChallenge.deleteMany");
        return { count: 1 };
      }),
    },
    user: {
      delete: vi.fn(async (args: unknown) => {
        ops.push(`user.delete:${JSON.stringify(args)}`);
        return { id: "u_member" };
      }),
    },
  };

  const client = {
    __ops: ops,
    __tx: tx,
    user: {
      findMany: vi.fn(async () => sampleUsers),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const hit = sampleUsers.find((u) => u.id === where.id);
        return hit
          ? {
              id: hit.id,
              email: hit.email,
              mobileNumber: hit.mobileNumber,
              name: hit.name,
            }
          : null;
      }),
    },
    group: {
      count: vi.fn(async () => 4),
    },
    expense: {
      count: vi.fn(async () => 9),
    },
    $transaction: vi.fn(async (cb: (clientTx: typeof tx) => Promise<unknown>) =>
      cb(tx),
    ),
  };

  return client;
}

describe("admin user directory and removal", () => {
  it("lists users cleanly, supports filtering, and computes stats", async () => {
    process.env.ADMIN_EMAIL = "admin@example.com";
    const mockDb = createAdminMockPrisma();

    const all = await listUsersForAdmin(
      undefined,
      mockDb as unknown as PrismaClient,
    );
    expect(all.users).toHaveLength(2);
    expect(all.users[0]?.isAdmin).toBe(true);
    expect(all.users[1]?.isAdmin).toBe(false);
    expect(all.users[0]?.lastLoginAt).toEqual(expect.any(String));
    expect(all.users[1]?.lastLoginAt).toBeNull();
    expect(all.stats).toEqual({
      totalUsers: 2,
      filteredUsers: 2,
      verifiedUsers: 1,
      adminUsers: 1,
      recentLogins24h: 1,
      totalGroups: 4,
      totalExpenses: 9,
      adminConfigured: true,
    });

    const filtered = await listUsersForAdmin(
      "rohan",
      mockDb as unknown as PrismaClient,
    );
    expect(filtered.users).toHaveLength(1);
    expect(filtered.users[0]?.email).toBe("rohan@example.com");
    expect(filtered.stats.totalUsers).toBe(2);
    expect(filtered.stats.filteredUsers).toBe(1);
  });

  it("blocks self-deletion, protected admin deletion, and missing users", async () => {
    process.env.ADMIN_EMAIL = "admin@example.com";
    const mockDb = createAdminMockPrisma();

    await expect(
      deleteUserByAdmin(
        "u_admin",
        { id: "u_admin", email: "admin@example.com" },
        mockDb as unknown as PrismaClient,
      ),
    ).rejects.toThrow(DomainError);

    await expect(
      deleteUserByAdmin(
        "u_admin",
        { id: "u_other_admin", email: "ops@example.com" },
        mockDb as unknown as PrismaClient,
      ),
    ).rejects.toThrow("Protected administrator accounts cannot be removed");

    await expect(
      deleteUserByAdmin(
        "u_missing",
        { id: "u_admin", email: "admin@example.com" },
        mockDb as unknown as PrismaClient,
      ),
    ).rejects.toThrow("User account not found");
  });

  it("safely deletes owned groups, preserves other groups' ledgers, and deletes user", async () => {
    process.env.ADMIN_EMAIL = "admin@example.com";
    const mockDb = createAdminMockPrisma();

    const result = await deleteUserByAdmin(
      "u_member",
      { id: "u_admin", email: "admin@example.com" },
      mockDb as unknown as PrismaClient,
    );

    expect(result).toEqual({
      deletedUserId: "u_member",
      deletedEmail: "rohan@example.com",
      deletedName: "Rohan Verma",
      deletedGroupsCount: 1,
    });

    expect(mockDb.__tx.expenseShare.deleteMany).toHaveBeenCalledTimes(1);
    expect(mockDb.__tx.expense.updateMany).toHaveBeenCalledWith({
      where: { groupId: "g_other", createdByUserId: "u_member" },
      data: { createdByUserId: "u_other_owner" },
    });
    expect(mockDb.__tx.settlement.updateMany).toHaveBeenCalledWith({
      where: { groupId: "g_other", createdByUserId: "u_member" },
      data: { createdByUserId: "u_other_owner" },
    });
    expect(mockDb.__tx.groupMember.updateMany).toHaveBeenCalledWith({
      where: { userId: "u_member" },
      data: { userId: null, email: null },
    });
    expect(mockDb.__tx.user.delete).toHaveBeenCalledWith({
      where: { id: "u_member" },
    });
  });

  it("bootstraps configured admin account only when email, valid bcrypt hash, and DB absence match", async () => {
    process.env.ADMIN_EMAIL = "admin@example.com";
    const findUnique = vi.fn(async () => null as { id: string } | null);
    const create = vi.fn(async () => ({ id: "u_new_admin" }));
    const mockDb = {
      user: { findUnique, create },
    } as unknown as PrismaClient;

    delete process.env.ADMIN_PASSWORD_HASH;
    await expect(
      ensureConfiguredAdminAccount("admin@example.com", mockDb),
    ).resolves.toBe(false);
    expect(create).not.toHaveBeenCalled();

    const syntheticBcryptHash =
      "$2b$10$000000000000000000000u0000000000000000000000000000000";
    process.env.ADMIN_PASSWORD_HASH = syntheticBcryptHash;

    await expect(
      ensureConfiguredAdminAccount("member@example.com", mockDb),
    ).resolves.toBe(false);
    expect(create).not.toHaveBeenCalled();

    await expect(
      ensureConfiguredAdminAccount("  ADMIN@EXAMPLE.COM  ", mockDb),
    ).resolves.toBe(true);
    expect(create).toHaveBeenCalledWith({
      data: {
        email: "admin@example.com",
        name: "Administrator",
        passwordHash: syntheticBcryptHash,
        emailVerifiedAt: expect.any(Date),
        isActive: true,
      },
    });

    create.mockClear();
    findUnique.mockResolvedValueOnce({ id: "u_existing_admin" });
    await expect(
      ensureConfiguredAdminAccount("admin@example.com", mockDb),
    ).resolves.toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it("suspends and reactivates non-admin users while revoking active sessions on suspension", async () => {
    process.env.ADMIN_EMAIL = "admin@example.com";
    const sessionDeleteMany = vi.fn(async () => ({ count: 2 }));
    const userUpdate = vi.fn(async ({ data }: { data: { isActive: boolean } }) => ({
      id: "u_member",
      email: "rohan@example.com",
      name: "Rohan Verma",
      isActive: data.isActive,
    }));
    const tx = {
      user: { update: userUpdate },
      userSession: { deleteMany: sessionDeleteMany },
    };
    const mockDb = {
      user: {
        findUnique: vi.fn(async () => ({
          id: "u_member",
          email: "rohan@example.com",
          name: "Rohan Verma",
        })),
      },
      $transaction: vi.fn(async (cb: (clientTx: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
    } as unknown as PrismaClient;

    const suspended = await setUserActiveStatusByAdmin(
      "u_member",
      false,
      { id: "u_admin", email: "admin@example.com" },
      mockDb,
    );
    expect(suspended.isActive).toBe(false);
    expect(sessionDeleteMany).toHaveBeenCalledWith({
      where: { userId: "u_member" },
    });

    await expect(
      setUserActiveStatusByAdmin(
        "u_admin",
        false,
        { id: "u_admin", email: "admin@example.com" },
        mockDb,
      ),
    ).rejects.toThrow("cannot suspend your own");
  });
});
