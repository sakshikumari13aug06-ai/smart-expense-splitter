import "server-only";
import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { isAdminEmail } from "./admin-config";
import { withPostgresAuthSchemaSync } from "./db-compat";
import { deliverNotificationEmailWithMeta, getOtpChannelAvailability } from "./otp-delivery";
import { prisma } from "./prisma";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
} from "./session-token";

export { hashPassword, verifyPassword } from "./password";
export { SESSION_COOKIE_NAME };

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
}

export function toSessionUser(user: {
  id: string;
  email: string;
  name: string;
}): SessionUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    isAdmin: isAdminEmail(user.email),
  };
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

async function shouldUseSecureCookie(): Promise<boolean> {
  const reqHeaders = await headers();
  const forwardedProto = reqHeaders
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto) {
    return forwardedProto === "https";
  }

  const hostHeader = (
    reqHeaders.get("x-forwarded-host") ||
    reqHeaders.get("host") ||
    ""
  ).toLowerCase();
  const hostname = hostHeader.split(":")[0] ?? "";
  const isLocalOrLan =
    !hostname ||
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname) ||
    hostname.endsWith(".local");

  return process.env.NODE_ENV === "production" && !isLocalOrLan;
}

export type LoginMethod = "PASSWORD" | "OTP" | "DEMO" | "REGISTER";

export async function createUserSession(
  userId: string,
  meta?: { method?: LoginMethod },
): Promise<void> {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  const reqHeaders = await headers();
  const forwardedFor = reqHeaders.get("x-forwarded-for");
  const ipAddress =
    (forwardedFor ? forwardedFor.split(",")[0]?.trim() : null) ||
    reqHeaders.get("x-real-ip")?.trim() ||
    null;
  const userAgent = reqHeaders.get("user-agent")?.trim().slice(0, 220) || null;
  const method = meta?.method ?? "PASSWORD";

  const loggedInAt = new Date();
  const previousLogin =
    method !== "REGISTER"
      ? await withPostgresAuthSchemaSync(() =>
          prisma.loginAuditEvent.findFirst({
            where: { userId },
            orderBy: { createdAt: "desc" },
            select: { ipAddress: true, userAgent: true },
          }),
        ).catch(() => null)
      : null;

  await withPostgresAuthSchemaSync(() =>
    Promise.all([
      prisma.userSession.create({
        data: {
          userId,
          tokenHash,
          expiresAt,
        },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { lastLoginAt: loggedInAt },
      }),
      prisma.loginAuditEvent.create({
        data: {
          userId,
          method,
          ipAddress,
          userAgent,
          createdAt: loggedInAt,
        },
      }),
    ]),
  );

  // Security notice when an existing account signs in from a different IP or browser/device
  if (
    previousLogin &&
    ((ipAddress && previousLogin.ipAddress && ipAddress !== previousLogin.ipAddress) ||
      (userAgent && previousLogin.userAgent && userAgent !== previousLogin.userAgent))
  ) {
    void (async () => {
      try {
        const userRecord = await prisma.user.findUnique({
          where: { id: userId },
          select: { email: true, notifyOnEmail: true },
        });
        if (!userRecord) return;
        const deviceSummary = userAgent?.slice(0, 90) || "Unknown device";
        const msg = `New sign-in detected (${method}) from ${ipAddress ?? "unknown IP"} · ${deviceSummary}.`;
        await prisma.userNotification.create({
          data: {
            userId,
            title: "New sign-in device detected",
            message: msg,
            category: "SECURITY",
            channel: "IN_APP",
          },
        });
        if (userRecord.notifyOnEmail && getOtpChannelAvailability().emailConfigured) {
          await deliverNotificationEmailWithMeta({
            to: userRecord.email,
            title: "Security Alert: New Sign-In Detected",
            message: msg,
            categoryLabel: "Security Alert",
          }).catch(() => undefined);
        }
      } catch {
        // Non-blocking security notice
      }
    })();
  }

  const [store, secure] = await Promise.all([
    cookies(),
    shouldUseSecureCookie(),
  ]);

  store.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function revokeCurrentSession(): Promise<void> {
  const store = await cookies();
  const rawToken = store.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const tokenHash = hashSessionToken(rawToken);
    await prisma.userSession
      .deleteMany({ where: { tokenHash } })
      .catch(() => undefined);
  }
  store.delete(SESSION_COOKIE_NAME);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const rawToken = store.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken || rawToken.length < 32) return null;

  const tokenHash = hashSessionToken(rawToken);
  const session = await withPostgresAuthSchemaSync(() =>
    prisma.userSession.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        expiresAt: true,
        user: {
          select: { id: true, email: true, name: true, isActive: true },
        },
      },
    }),
  );

  if (!session || !session.user.isActive) return null;

  if (session.expiresAt <= new Date()) {
    await prisma.userSession
      .delete({ where: { id: session.id } })
      .catch(() => undefined);
    return null;
  }

  return toSessionUser(session.user);
}

export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthError("Unauthorized");
  }
  return user;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number = 401) {
    super(message);
    this.status = status;
  }
}
