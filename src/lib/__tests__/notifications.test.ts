import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));

import {
  dispatchAdminNotifications,
  listNotificationsForUser,
  markNotificationsReadForUser,
} from "../notifications";
import { DomainError } from "../groups";

describe("admin notification dispatcher & user inbox", () => {
  it("dispatches in-app + email notifications and tolerates partial email failure when BOTH is selected", async () => {
    const createdRows: Array<Record<string, unknown>> = [];
    const mockDb = {
      user: {
        findMany: vi.fn(async () => [
          { id: "u_1", email: "alice@example.com", name: "Alice" },
          { id: "u_2", email: "bob@example.com", name: "Bob" },
        ]),
      },
      userNotification: {
        createMany: vi.fn(async ({ data }: { data: Array<Record<string, unknown>> }) => {
          createdRows.push(...data);
          return { count: data.length };
        }),
      },
    } as unknown as PrismaClient;

    const sendEmailMock = vi.fn(async ({ to }: { to: string }) => {
      if (to === "bob@example.com") {
        throw new Error("SMTP mailbox unavailable");
      }
      return { dispatchedVia: "GMAIL_SMTP" as const, fallbackUsed: false };
    });

    const result = await dispatchAdminNotifications(
      {
        audience: "ALL",
        title: "Monthly Settlement Reminder",
        message: "Please clear pending Goa Trip balances.",
        category: "REMINDER",
        channel: "BOTH",
        actorEmail: "admin@example.com",
      },
      mockDb,
      sendEmailMock,
    );

    expect(result).toEqual({
      audience: "ALL",
      channel: "BOTH",
      category: "REMINDER",
      recipientCount: 2,
      inAppCount: 2,
      emailsSent: 1,
      emailsFailed: 1,
      lastEmailError: "SMTP mailbox unavailable",
    });
    expect(createdRows).toHaveLength(2);
    expect(createdRows[0]?.emailDelivered).toBe(true);
    expect(createdRows[1]?.emailDelivered).toBe(false);
  });

  it("rejects SELECTED dispatch when targetUserIds is empty", async () => {
    const mockDb = {} as PrismaClient;
    await expect(
      dispatchAdminNotifications(
        {
          audience: "SELECTED",
          targetUserIds: [],
          title: "Direct Notice",
          message: "Hello user",
          category: "ANNOUNCEMENT",
          channel: "IN_APP",
          actorEmail: "admin@example.com",
        },
        mockDb,
      ),
    ).rejects.toThrow(DomainError);
  });

  it("lists unread/read notifications and marks one or all as read", async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const count = vi.fn(async () => 0);
    const findMany = vi.fn(async () => [
      {
        id: "n_1",
        title: "System Update",
        message: "PDF exports upgraded.",
        category: "SYSTEM",
        channel: "IN_APP",
        emailDelivered: false,
        readAt: null,
        createdAt: new Date("2026-12-28T19:00:00.000Z"),
      },
    ]);

    const mockDb = {
      userNotification: { findMany, count, updateMany },
    } as unknown as PrismaClient;

    const inbox = await listNotificationsForUser("u_1", 10, mockDb);
    expect(inbox.unreadCount).toBe(0);
    expect(inbox.notifications[0]?.title).toBe("System Update");

    const afterSingle = await markNotificationsReadForUser("u_1", "n_1", mockDb);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: "n_1", userId: "u_1", readAt: null },
      data: { readAt: expect.any(Date) },
    });
    expect(afterSingle.unreadCount).toBe(0);

    await markNotificationsReadForUser("u_1", undefined, mockDb);
    expect(updateMany).toHaveBeenLastCalledWith({
      where: { userId: "u_1", readAt: null },
      data: { readAt: expect.any(Date) },
    });
  });
});
