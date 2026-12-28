import "server-only";
import type { PrismaClient } from "@prisma/client";
import { withPostgresAuthSchemaSync } from "./db-compat";
import { DomainError } from "./groups";
import { deliverNotificationEmailWithMeta } from "./otp-delivery";
import { prisma } from "./prisma";

export type NotificationCategory =
  | "ANNOUNCEMENT"
  | "REMINDER"
  | "SECURITY"
  | "SETTLEMENT"
  | "SYSTEM";

export type NotificationDeliveryChannel = "IN_APP" | "EMAIL" | "BOTH";
export type NotificationAudience = "ALL" | "VERIFIED" | "SELECTED";

export interface UserNotificationView {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  channel: NotificationDeliveryChannel;
  emailDelivered: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface AdminDispatchHistoryItem {
  id: string;
  userId: string;
  recipientName: string;
  recipientEmail: string;
  title: string;
  message: string;
  category: NotificationCategory;
  channel: NotificationDeliveryChannel;
  dispatchedByEmail: string | null;
  emailDelivered: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface AdminDispatchResult {
  audience: NotificationAudience;
  channel: NotificationDeliveryChannel;
  category: NotificationCategory;
  recipientCount: number;
  inAppCount: number;
  emailsSent: number;
  emailsFailed: number;
  lastEmailError: string | null;
}

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  ANNOUNCEMENT: "Announcement",
  REMINDER: "Payment Reminder",
  SECURITY: "Security Alert",
  SETTLEMENT: "Settlement Update",
  SYSTEM: "System Notice",
};

function normalizeCategory(raw: string): NotificationCategory {
  if (
    raw === "ANNOUNCEMENT" ||
    raw === "REMINDER" ||
    raw === "SECURITY" ||
    raw === "SETTLEMENT" ||
    raw === "SYSTEM"
  ) {
    return raw;
  }
  return "SYSTEM";
}

function normalizeChannel(raw: string): NotificationDeliveryChannel {
  if (raw === "IN_APP" || raw === "EMAIL" || raw === "BOTH") {
    return raw;
  }
  return "IN_APP";
}

export async function dispatchAdminNotifications(
  input: {
    audience: NotificationAudience;
    targetUserIds?: string[];
    title: string;
    message: string;
    category: NotificationCategory;
    channel: NotificationDeliveryChannel;
    actorEmail: string;
  },
  db: PrismaClient = prisma,
  sendEmailFn = deliverNotificationEmailWithMeta,
): Promise<AdminDispatchResult> {
  const title = input.title.trim();
  const message = input.message.trim();
  if (!title) {
    throw new DomainError("Notification title is required.", 400);
  }
  if (!message) {
    throw new DomainError("Notification message is required.", 400);
  }

  return withPostgresAuthSchemaSync(async () => {
    const cleanTargetIds = (input.targetUserIds ?? [])
      .map((id) => id.trim())
      .filter(Boolean);

    if (input.audience === "SELECTED" && cleanTargetIds.length === 0) {
      throw new DomainError(
        "Select at least one recipient user for targeted dispatch.",
        400,
      );
    }

    const whereClause =
      input.audience === "SELECTED"
        ? { id: { in: cleanTargetIds }, isActive: true }
        : input.audience === "VERIFIED"
          ? {
              isActive: true,
              OR: [
                { emailVerifiedAt: { not: null } },
                { mobileVerifiedAt: { not: null } },
              ],
            }
          : { isActive: true };

    const recipients = await db.user.findMany({
      where: whereClause,
      select: {
        id: true,
        email: true,
        name: true,
      },
      orderBy: { createdAt: "desc" },
    });

    if (recipients.length === 0) {
      throw new DomainError(
        "No matching active users found for this audience.",
        404,
      );
    }

    const wantsEmail = input.channel === "EMAIL" || input.channel === "BOTH";
    const categoryLabel = CATEGORY_LABELS[input.category];

    const emailSuccessUserIds = new Set<string>();
    let emailsSent = 0;
    let emailsFailed = 0;
    let lastEmailError: string | null = null;

    if (wantsEmail) {
      const BATCH_SIZE = 5;
      for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
        const batch = recipients.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (recipient) => {
            try {
              await sendEmailFn({
                to: recipient.email,
                title,
                message,
                categoryLabel,
              });
              emailsSent += 1;
              emailSuccessUserIds.add(recipient.id);
            } catch (err) {
              emailsFailed += 1;
              lastEmailError = (err as Error).message;
            }
          }),
        );
      }

      if (input.channel === "EMAIL" && emailsSent === 0 && lastEmailError) {
        throw new DomainError(
          `Email dispatch failed for all recipients: ${lastEmailError}`,
          502,
        );
      }
    }

    await db.userNotification.createMany({
      data: recipients.map((recipient) => ({
        userId: recipient.id,
        title,
        message,
        category: input.category,
        channel: input.channel,
        dispatchedByEmail: input.actorEmail,
        emailDelivered: emailSuccessUserIds.has(recipient.id),
      })),
    });

    return {
      audience: input.audience,
      channel: input.channel,
      category: input.category,
      recipientCount: recipients.length,
      inAppCount: recipients.length,
      emailsSent,
      emailsFailed,
      lastEmailError,
    };
  });
}

export async function listNotificationsForUser(
  userId: string,
  limit = 25,
  db: PrismaClient = prisma,
): Promise<{ notifications: UserNotificationView[]; unreadCount: number }> {
  return withPostgresAuthSchemaSync(async () => {
    const [rows, unreadCount] = await Promise.all([
      db.userNotification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: limit,
        select: {
          id: true,
          title: true,
          message: true,
          category: true,
          channel: true,
          emailDelivered: true,
          readAt: true,
          createdAt: true,
        },
      }),
      db.userNotification.count({
        where: { userId, readAt: null },
      }),
    ]);

    return {
      unreadCount,
      notifications: rows.map((row) => ({
        id: row.id,
        title: row.title,
        message: row.message,
        category: normalizeCategory(row.category),
        channel: normalizeChannel(row.channel),
        emailDelivered: row.emailDelivered,
        readAt: row.readAt ? row.readAt.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  });
}

export async function markNotificationsReadForUser(
  userId: string,
  notificationId?: string,
  db: PrismaClient = prisma,
): Promise<{ unreadCount: number }> {
  return withPostgresAuthSchemaSync(async () => {
    const now = new Date();
    if (notificationId?.trim()) {
      await db.userNotification.updateMany({
        where: {
          id: notificationId.trim(),
          userId,
          readAt: null,
        },
        data: { readAt: now },
      });
    } else {
      await db.userNotification.updateMany({
        where: {
          userId,
          readAt: null,
        },
        data: { readAt: now },
      });
    }

    const unreadCount = await db.userNotification.count({
      where: { userId, readAt: null },
    });

    return { unreadCount };
  });
}

export async function listRecentDispatchesForAdmin(
  limit = 20,
  db: PrismaClient = prisma,
): Promise<AdminDispatchHistoryItem[]> {
  return withPostgresAuthSchemaSync(async () => {
    const rows = await db.userNotification.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        userId: true,
        title: true,
        message: true,
        category: true,
        channel: true,
        dispatchedByEmail: true,
        emailDelivered: true,
        readAt: true,
        createdAt: true,
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      recipientName: row.user.name,
      recipientEmail: row.user.email,
      title: row.title,
      message: row.message,
      category: normalizeCategory(row.category),
      channel: normalizeChannel(row.channel),
      dispatchedByEmail: row.dispatchedByEmail,
      emailDelivered: row.emailDelivered,
      readAt: row.readAt ? row.readAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    }));
  });
}

export async function notifyUsersInApp(
  entries: Array<{
    userId: string;
    title: string;
    message: string;
    category: NotificationCategory;
    dispatchedByEmail?: string | null;
  }>,
  db: PrismaClient = prisma,
): Promise<number> {
  if (entries.length === 0) return 0;
  try {
    return await withPostgresAuthSchemaSync(async () => {
      const userIds = Array.from(new Set(entries.map((e) => e.userId)));
      const prefs = await db.user.findMany({
        where: { id: { in: userIds }, notifyOnExpense: true },
        select: { id: true },
      });
      const allowedIds = new Set(prefs.map((p) => p.id));
      const filtered = entries.filter((e) => allowedIds.has(e.userId));
      if (filtered.length === 0) return 0;

      await db.userNotification.createMany({
        data: filtered.map((entry) => ({
          userId: entry.userId,
          title: entry.title.trim().slice(0, 120),
          message: entry.message.trim().slice(0, 2000),
          category: entry.category,
          channel: "IN_APP",
          dispatchedByEmail: entry.dispatchedByEmail ?? null,
          emailDelivered: false,
        })),
      });
      return filtered.length;
    });
  } catch {
    // Non-blocking: domain actions like adding expenses never fail if notification write fails
    return 0;
  }
}
