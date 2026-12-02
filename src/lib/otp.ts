import "server-only";
import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { maskTarget } from "./auth-helpers";
import {
  deliverOtp,
  type OtpChannel,
  type OtpPurpose,
  type SendOtpPayload,
} from "./otp-delivery";
import { prisma as defaultPrisma } from "./prisma";

export const OTP_TTL_SECONDS = 5 * 60; // 5 minutes
export const OTP_COOLDOWN_SECONDS = 60; // 60 seconds between resends
export const OTP_MAX_ATTEMPTS = 5;

const RATE_WINDOW_MS = 15 * 60 * 1000; // 15-minute sliding window
const MAX_SENDS_PER_TARGET = 5;
const MAX_SENDS_PER_IP = 15;
const MAX_VERIFY_FAILURES_PER_IP = 12;

export class OtpRateLimitError extends Error {
  status: number;
  retryAfterSeconds: number;
  constructor(message: string, retryAfterSeconds: number = 60) {
    super(message);
    this.name = "OtpRateLimitError";
    this.status = 429;
    this.retryAfterSeconds = Math.max(1, retryAfterSeconds);
  }
}

export class OtpChallengeError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number = 400, code: string = "OTP_INVALID") {
    super(message);
    this.name = "OtpChallengeError";
    this.status = status;
    this.code = code;
  }
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtpWithSalt(otp: string, salt?: string): string {
  const useSalt = salt ?? crypto.randomBytes(16).toString("hex");
  const digest = crypto
    .createHash("sha256")
    .update(`${useSalt}:${otp}`)
    .digest("hex");
  return `${useSalt}:${digest}`;
}

function verifyOtpHash(otp: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const candidateHex = crypto
    .createHash("sha256")
    .update(`${salt}:${otp}`)
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const candidateBuf = Buffer.from(candidateHex, "hex");
  if (expectedBuf.length !== candidateBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

async function consumeRateLimitBucket(
  prisma: PrismaClient,
  key: string,
  limit: number,
  windowMs: number,
): Promise<void> {
  const now = new Date();
  const existing = await prisma.otpRateLimit.findUnique({ where: { key } });

  if (!existing || now.getTime() - existing.windowStart.getTime() >= windowMs) {
    await prisma.otpRateLimit.upsert({
      where: { key },
      update: { count: 1, windowStart: now },
      create: { key, count: 1, windowStart: now },
    });
    return;
  }

  if (existing.count >= limit) {
    const retryAfterSeconds = Math.ceil(
      (existing.windowStart.getTime() + windowMs - now.getTime()) / 1000,
    );
    throw new OtpRateLimitError(
      `Too many verification requests. Try again in ${Math.max(1, retryAfterSeconds)} seconds.`,
      retryAfterSeconds,
    );
  }

  await prisma.otpRateLimit.update({
    where: { key },
    data: { count: existing.count + 1 },
  });
}

export interface IssueOtpOptions {
  purpose: OtpPurpose;
  channel: OtpChannel;
  target: string;
  userId?: string | null;
  pendingPayloadJson?: string | null;
  clientIp: string;
  prismaClient?: PrismaClient;
  sender?: (payload: SendOtpPayload) => Promise<void>;
}

export interface IssueOtpResult {
  challengeId: string;
  channel: OtpChannel;
  maskedTarget: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

export async function issueOtpChallenge(
  opts: IssueOtpOptions,
): Promise<IssueOtpResult> {
  const prisma = opts.prismaClient ?? defaultPrisma;
  const sender = opts.sender ?? deliverOtp;
  const now = new Date();

  // Enforce resend cooldown for active challenge targeting same target & purpose
  const recentActive = await prisma.otpChallenge.findFirst({
    where: {
      target: opts.target,
      purpose: opts.purpose,
      consumedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });

  if (recentActive) {
    const elapsedMs = now.getTime() - recentActive.lastSentAt.getTime();
    const cooldownMs = OTP_COOLDOWN_SECONDS * 1000;
    if (elapsedMs < cooldownMs) {
      const waitSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
      throw new OtpRateLimitError(
        `Please wait ${waitSeconds} seconds before requesting another verification code.`,
        waitSeconds,
      );
    }
  }

  await consumeRateLimitBucket(
    prisma,
    `target:${opts.purpose}:${opts.target}`,
    MAX_SENDS_PER_TARGET,
    RATE_WINDOW_MS,
  );
  await consumeRateLimitBucket(
    prisma,
    `ip:send:${opts.clientIp}`,
    MAX_SENDS_PER_IP,
    RATE_WINDOW_MS,
  );

  const otp = generateSixDigitOtp();
  const otpHash = hashOtpWithSalt(otp);
  const expiresAt = new Date(now.getTime() + OTP_TTL_SECONDS * 1000);

  // Invalidate older unconsumed challenges for same target + purpose
  await prisma.otpChallenge.updateMany({
    where: {
      target: opts.target,
      purpose: opts.purpose,
      consumedAt: null,
    },
    data: { consumedAt: now },
  });

  const challenge = await prisma.otpChallenge.create({
    data: {
      purpose: opts.purpose,
      channel: opts.channel,
      target: opts.target,
      userId: opts.userId ?? null,
      otpHash,
      pendingPayloadJson: opts.pendingPayloadJson ?? null,
      maxAttempts: OTP_MAX_ATTEMPTS,
      expiresAt,
      lastSentAt: now,
    },
  });

  try {
    await sender({
      channel: opts.channel,
      target: opts.target,
      otp,
      purpose: opts.purpose,
      expiresInMinutes: Math.round(OTP_TTL_SECONDS / 60),
    });
  } catch (err) {
    // Roll back unusable challenge so delivery misconfiguration does not trigger cooldown lockouts
    await prisma.otpChallenge
      .delete({ where: { id: challenge.id } })
      .catch(() => undefined);
    throw err;
  }

  return {
    challengeId: challenge.id,
    channel: opts.channel,
    maskedTarget: maskTarget(opts.channel, opts.target),
    expiresInSeconds: OTP_TTL_SECONDS,
    cooldownSeconds: OTP_COOLDOWN_SECONDS,
  };
}

export async function resendOtpChallenge(params: {
  challengeId: string;
  clientIp: string;
  prismaClient?: PrismaClient;
  sender?: (payload: SendOtpPayload) => Promise<void>;
}): Promise<IssueOtpResult> {
  const prisma = params.prismaClient ?? defaultPrisma;
  const sender = params.sender ?? deliverOtp;
  const now = new Date();

  const existing = await prisma.otpChallenge.findUnique({
    where: { id: params.challengeId },
  });

  if (!existing || existing.consumedAt !== null) {
    throw new OtpChallengeError(
      "This verification session is no longer active. Please start again.",
      400,
      "OTP_SESSION_INVALID",
    );
  }

  const elapsedMs = now.getTime() - existing.lastSentAt.getTime();
  const cooldownMs = OTP_COOLDOWN_SECONDS * 1000;
  if (elapsedMs < cooldownMs) {
    const waitSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
    throw new OtpRateLimitError(
      `Please wait ${waitSeconds} seconds before resending your code.`,
      waitSeconds,
    );
  }

  await consumeRateLimitBucket(
    prisma,
    `target:${existing.purpose}:${existing.target}`,
    MAX_SENDS_PER_TARGET,
    RATE_WINDOW_MS,
  );
  await consumeRateLimitBucket(
    prisma,
    `ip:send:${params.clientIp}`,
    MAX_SENDS_PER_IP,
    RATE_WINDOW_MS,
  );

  const otp = generateSixDigitOtp();
  const otpHash = hashOtpWithSalt(otp);
  const expiresAt = new Date(now.getTime() + OTP_TTL_SECONDS * 1000);

  await sender({
    channel: existing.channel as OtpChannel,
    target: existing.target,
    otp,
    purpose: existing.purpose as OtpPurpose,
    expiresInMinutes: Math.round(OTP_TTL_SECONDS / 60),
  });

  await prisma.otpChallenge.update({
    where: { id: existing.id },
    data: {
      otpHash,
      attempts: 0,
      expiresAt,
      lastSentAt: now,
    },
  });

  return {
    challengeId: existing.id,
    channel: existing.channel as OtpChannel,
    maskedTarget: maskTarget(existing.channel as OtpChannel, existing.target),
    expiresInSeconds: OTP_TTL_SECONDS,
    cooldownSeconds: OTP_COOLDOWN_SECONDS,
  };
}

export async function verifyOtpChallenge(params: {
  challengeId: string;
  otp: string;
  expectedPurpose: OtpPurpose;
  clientIp: string;
  prismaClient?: PrismaClient;
}) {
  const prisma = params.prismaClient ?? defaultPrisma;
  const now = new Date();

  await consumeRateLimitBucket(
    prisma,
    `ip:verify:${params.clientIp}`,
    MAX_VERIFY_FAILURES_PER_IP,
    RATE_WINDOW_MS,
  );

  const challenge = await prisma.otpChallenge.findUnique({
    where: { id: params.challengeId },
  });

  if (!challenge || challenge.purpose !== params.expectedPurpose) {
    throw new OtpChallengeError(
      "Invalid verification session. Request a new code.",
      400,
      "OTP_SESSION_INVALID",
    );
  }

  if (challenge.consumedAt !== null) {
    throw new OtpChallengeError(
      "This verification code has already been used. Request a new code.",
      400,
      "OTP_ALREADY_USED",
    );
  }

  if (challenge.expiresAt <= now) {
    throw new OtpChallengeError(
      "Your verification code has expired. Click Resend OTP to get a fresh code.",
      400,
      "OTP_EXPIRED",
    );
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    throw new OtpChallengeError(
      "Too many incorrect OTP attempts. Request a new verification code.",
      429,
      "OTP_MAX_ATTEMPTS",
    );
  }

  const valid = verifyOtpHash(params.otp.trim(), challenge.otpHash);
  if (!valid) {
    const nextAttempts = challenge.attempts + 1;
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: nextAttempts },
    });
    const remaining = challenge.maxAttempts - nextAttempts;
    if (remaining <= 0) {
      throw new OtpChallengeError(
        "Too many incorrect OTP attempts. Request a new verification code.",
        429,
        "OTP_MAX_ATTEMPTS",
      );
    }
    throw new OtpChallengeError(
      `Incorrect verification code. ${remaining} ${remaining === 1 ? "attempt" : "attempts"} remaining.`,
      400,
      "OTP_MISMATCH",
    );
  }

  const consumed = await prisma.otpChallenge.updateMany({
    where: {
      id: challenge.id,
      consumedAt: null,
    },
    data: { consumedAt: now },
  });

  if (consumed.count !== 1) {
    throw new OtpChallengeError(
      "This verification code was already used.",
      400,
      "OTP_ALREADY_USED",
    );
  }

  return challenge;
}
