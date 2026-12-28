import { afterEach, describe, expect, it, vi } from "vitest";
import nodemailer from "nodemailer";
import type { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));

import {
  issueOtpChallenge,
  OTP_COOLDOWN_SECONDS,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_SECONDS,
  OtpChallengeError,
  OtpRateLimitError,
  resendOtpChallenge,
  verifyOtpChallenge,
} from "../otp";
import {
  deliverOtp,
  deliverOtpWithMeta,
  getOtpChannelAvailability,
  getOtpGatewayDiagnostics,
  getOtpGatewayPublicStatus,
  OtpConfigError,
} from "../otp-delivery";

interface ChallengeRow {
  id: string;
  purpose: string;
  channel: string;
  target: string;
  userId: string | null;
  otpHash: string;
  pendingPayloadJson: string | null;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  lastSentAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

interface RateLimitRow {
  key: string;
  count: number;
  windowStart: Date;
}

function createInMemoryOtpPrisma() {
  let seq = 1;
  const challenges = new Map<string, ChallengeRow>();
  const limits = new Map<string, RateLimitRow>();

  const mock = {
    __challenges: challenges,
    otpRateLimit: {
      findUnique: async ({ where }: { where: { key: string } }) =>
        limits.get(where.key) ?? null,
      upsert: async ({
        where,
        update,
        create,
      }: {
        where: { key: string };
        update: { count: number; windowStart: Date };
        create: RateLimitRow;
      }) => {
        const existing = limits.get(where.key);
        const row = existing
          ? { key: where.key, count: update.count, windowStart: update.windowStart }
          : { ...create };
        limits.set(where.key, row);
        return row;
      },
      update: async ({
        where,
        data,
      }: {
        where: { key: string };
        data: { count: number };
      }) => {
        const row = limits.get(where.key);
        if (!row) throw new Error("Missing rate limit row");
        row.count = data.count;
        return row;
      },
    },
    otpChallenge: {
      findFirst: async ({
        where,
      }: {
        where: {
          target: string;
          purpose: string;
          consumedAt: null;
          expiresAt: { gt: Date };
        };
      }) => {
        const list = Array.from(challenges.values())
          .filter(
            (c) =>
              c.target === where.target &&
              c.purpose === where.purpose &&
              c.consumedAt === null &&
              c.expiresAt > where.expiresAt.gt,
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return list[0] ?? null;
      },
      findUnique: async ({ where }: { where: { id: string } }) =>
        challenges.get(where.id) ?? null,
      create: async ({
        data,
      }: {
        data: Omit<ChallengeRow, "id" | "attempts" | "consumedAt" | "createdAt">;
      }) => {
        const row: ChallengeRow = {
          id: `otp_${seq++}`,
          attempts: 0,
          consumedAt: null,
          createdAt: new Date(),
          ...data,
        };
        challenges.set(row.id, row);
        return row;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: {
          id?: string;
          target?: string;
          purpose?: string;
          consumedAt: null;
        };
        data: { consumedAt: Date };
      }) => {
        let count = 0;
        for (const row of challenges.values()) {
          if (where.id && row.id !== where.id) continue;
          if (where.target && row.target !== where.target) continue;
          if (where.purpose && row.purpose !== where.purpose) continue;
          if (where.consumedAt === null && row.consumedAt !== null) continue;
          row.consumedAt = data.consumedAt;
          count++;
        }
        return { count };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<ChallengeRow>;
      }) => {
        const row = challenges.get(where.id);
        if (!row) throw new Error("Missing challenge row");
        Object.assign(row, data);
        return row;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        challenges.delete(where.id);
      },
    },
  };

  return mock as unknown as PrismaClient & {
    __challenges: Map<string, ChallengeRow>;
  };
}

describe("Backend OTP security lifecycle", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("issues 6-digit OTPs, stores salted hashes (never plaintext), and verifies cleanly", async () => {
    const db = createInMemoryOtpPrisma();
    let capturedOtp = "";

    const result = await issueOtpChallenge({
      purpose: "REGISTER",
      channel: "EMAIL",
      target: "sakshi@example.com",
      pendingPayloadJson: JSON.stringify({ name: "Sakshi" }),
      clientIp: "127.0.0.1",
      prismaClient: db,
      sender: async (payload) => {
        capturedOtp = payload.otp;
      },
    });

    expect(capturedOtp).toMatch(/^\d{6}$/);
    expect(result.maskedTarget).toBe("sa***@example.com");
    expect(result.expiresInSeconds).toBe(OTP_TTL_SECONDS);

    const stored = db.__challenges.get(result.challengeId);
    expect(stored?.otpHash).not.toContain(capturedOtp);
    expect(stored?.otpHash.split(":").length).toBe(2);

    const verified = await verifyOtpChallenge({
      challengeId: result.challengeId,
      otp: capturedOtp,
      expectedPurpose: "REGISTER",
      clientIp: "127.0.0.1",
      prismaClient: db,
    });
    expect(verified.target).toBe("sakshi@example.com");

    // Reusing the same OTP must be rejected
    await expect(
      verifyOtpChallenge({
        challengeId: result.challengeId,
        otp: capturedOtp,
        expectedPurpose: "REGISTER",
        clientIp: "127.0.0.1",
        prismaClient: db,
      }),
    ).rejects.toMatchObject({ code: "OTP_ALREADY_USED" });
  });

  it("enforces resend cooldown and locks out after max wrong attempts", async () => {
    const db = createInMemoryOtpPrisma();
    let capturedOtp = "";

    const issued = await issueOtpChallenge({
      purpose: "LOGIN",
      channel: "SMS",
      target: "+919876543210",
      clientIp: "10.0.0.1",
      prismaClient: db,
      sender: async (payload) => {
        capturedOtp = payload.otp;
      },
    });

    // Immediate resend violates cooldown
    await expect(
      resendOtpChallenge({
        challengeId: issued.challengeId,
        clientIp: "10.0.0.1",
        prismaClient: db,
        sender: async () => {},
      }),
    ).rejects.toBeInstanceOf(OtpRateLimitError);

    // Backdate lastSentAt beyond cooldown -> resend succeeds with a new code
    const row = db.__challenges.get(issued.challengeId)!;
    row.lastSentAt = new Date(Date.now() - (OTP_COOLDOWN_SECONDS + 5) * 1000);

    let resentOtp = "";
    await resendOtpChallenge({
      challengeId: issued.challengeId,
      clientIp: "10.0.0.1",
      prismaClient: db,
      sender: async (payload) => {
        resentOtp = payload.otp;
      },
    });
    expect(resentOtp).toMatch(/^\d{6}$/);

    // Exceeding OTP_MAX_ATTEMPTS wrong guesses locks the challenge
    for (let i = 0; i < OTP_MAX_ATTEMPTS - 1; i++) {
      await expect(
        verifyOtpChallenge({
          challengeId: issued.challengeId,
          otp: resentOtp === "000000" ? "111111" : "000000",
          expectedPurpose: "LOGIN",
          clientIp: "10.0.0.2",
          prismaClient: db,
        }),
      ).rejects.toMatchObject({ code: "OTP_MISMATCH" });
    }

    await expect(
      verifyOtpChallenge({
        challengeId: issued.challengeId,
        otp: resentOtp === "000000" ? "111111" : "000000",
        expectedPurpose: "LOGIN",
        clientIp: "10.0.0.2",
        prismaClient: db,
      }),
    ).rejects.toMatchObject({ code: "OTP_MAX_ATTEMPTS", status: 429 });

    // Even entering the real OTP after lockout must fail
    await expect(
      verifyOtpChallenge({
        challengeId: issued.challengeId,
        otp: resentOtp || capturedOtp,
        expectedPurpose: "LOGIN",
        clientIp: "10.0.0.2",
        prismaClient: db,
      }),
    ).rejects.toMatchObject({ code: "OTP_MAX_ATTEMPTS" });
  });

  it("rejects expired OTP challenges and rolls back failed deliveries", async () => {
    const db = createInMemoryOtpPrisma();

    // Delivery failure must roll back stored challenge so user is not locked out
    await expect(
      issueOtpChallenge({
        purpose: "RESET_PASSWORD",
        channel: "EMAIL",
        target: "reset@example.com",
        clientIp: "10.0.0.5",
        prismaClient: db,
        sender: async () => {
          throw new OtpConfigError("Missing SMTP");
        },
      }),
    ).rejects.toBeInstanceOf(OtpConfigError);
    expect(db.__challenges.size).toBe(0);

    // Issue successfully then expire timestamp
    let code = "";
    const issued = await issueOtpChallenge({
      purpose: "RESET_PASSWORD",
      channel: "EMAIL",
      target: "reset@example.com",
      clientIp: "10.0.0.5",
      prismaClient: db,
      sender: async (p) => {
        code = p.otp;
      },
    });
    const row = db.__challenges.get(issued.challengeId)!;
    row.expiresAt = new Date(Date.now() - 1000);

    await expect(
      verifyOtpChallenge({
        challengeId: issued.challengeId,
        otp: code,
        expectedPurpose: "RESET_PASSWORD",
        clientIp: "10.0.0.5",
        prismaClient: db,
      }),
    ).rejects.toMatchObject({ code: "OTP_EXPIRED" });

    // Wrong purpose rejected cleanly
    row.expiresAt = new Date(Date.now() + 60_000);
    await expect(
      verifyOtpChallenge({
        challengeId: issued.challengeId,
        otp: code,
        expectedPurpose: "LOGIN",
        clientIp: "10.0.0.5",
        prismaClient: db,
      }),
    ).rejects.toBeInstanceOf(OtpChallengeError);
  });

  it("fails explicitly with 503 OtpConfigError when email or SMS provider creds are missing", async () => {
    const prevEnv = { ...process.env };
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.EMAIL_FROM;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_FROM_NUMBER;
    delete process.env.TWILIO_MESSAGING_SERVICE_SID;

    try {
      expect(getOtpChannelAvailability()).toEqual({
        emailConfigured: false,
        smsConfigured: false,
      });

      await expect(
        deliverOtp({
          channel: "EMAIL",
          target: "test@example.com",
          otp: "123456",
          purpose: "REGISTER",
          expiresInMinutes: 5,
        }),
      ).rejects.toBeInstanceOf(OtpConfigError);

      await expect(
        deliverOtp({
          channel: "SMS",
          target: "+919876543210",
          otp: "123456",
          purpose: "LOGIN",
          expiresInMinutes: 5,
        }),
      ).rejects.toBeInstanceOf(OtpConfigError);
    } finally {
      process.env = prevEnv;
    }
  });

  it("normalizes Gmail SMTP App Password whitespace and uses SettleFlow sender formatting", async () => {
    const prevEnv = { ...process.env };
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.EMAIL_FROM;
    delete process.env.SMTP_FROM;
    process.env.SMTP_HOST = "smtp.gmail.com";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_SECURE = "false";
    process.env.SMTP_USER = "sender.test@gmail.com";
    process.env.SMTP_PASS = " abcd efgh ijkl mnop ";

    const sendMailSpy = vi.fn().mockResolvedValue({ messageId: "test-123" });
    const createTransportSpy = vi
      .spyOn(nodemailer, "createTransport")
      .mockReturnValue({
        sendMail: sendMailSpy,
      } as unknown as ReturnType<typeof nodemailer.createTransport>);

    try {
      expect(getOtpChannelAvailability().emailConfigured).toBe(true);
      await deliverOtp({
        channel: "EMAIL",
        target: "user@gmail.com",
        otp: "654321",
        purpose: "LOGIN",
        expiresInMinutes: 5,
      });

      expect(createTransportSpy).toHaveBeenCalledWith({
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        auth: {
          user: "sender.test@gmail.com",
          pass: "abcdefghijklmnop",
        },
      });
      expect(sendMailSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "SettleFlow <sender.test@gmail.com>",
          to: "user@gmail.com",
          subject: "Your SettleFlow login code",
        }),
      );
    } finally {
      createTransportSpy.mockRestore();
      process.env = prevEnv;
    }
  });

  it("defaults Gmail SMTP to port 465 with secure TLS and surfaces EAUTH clearly", async () => {
    const prevEnv = { ...process.env };
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.EMAIL_FROM;
    delete process.env.SMTP_FROM;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_SECURE;
    process.env.SMTP_HOST = '"smtp.gmail.com"';
    process.env.SMTP_USER = '"sender.test@gmail.com"';
    process.env.SMTP_PASS = '"abcd efgh ijkl mnop"';

    const sendMailSpy = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error("Auth failed"), { code: "EAUTH", responseCode: 535 }))
      .mockResolvedValueOnce({ messageId: "ok-465" });
    const createTransportSpy = vi
      .spyOn(nodemailer, "createTransport")
      .mockReturnValue({
        sendMail: sendMailSpy,
      } as unknown as ReturnType<typeof nodemailer.createTransport>);

    try {
      await expect(
        deliverOtp({
          channel: "EMAIL",
          target: "user@gmail.com",
          otp: "112233",
          purpose: "RESET_PASSWORD",
          expiresInMinutes: 5,
        }),
      ).rejects.toThrow("535 EAUTH");

      await deliverOtp({
        channel: "EMAIL",
        target: "user@gmail.com",
        otp: "112233",
        purpose: "RESET_PASSWORD",
        expiresInMinutes: 5,
      });

      expect(createTransportSpy).toHaveBeenLastCalledWith({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: {
          user: "sender.test@gmail.com",
          pass: "abcdefghijklmnop",
        },
      });
    } finally {
      createTransportSpy.mockRestore();
      process.env = prevEnv;
    }
  });

  it("prioritizes Gmail SMTP in OTP gateway auto mode and falls back to Resend only when backup is configured", async () => {
    const prevEnv = { ...process.env };
    const origFetch = globalThis.fetch;
    process.env.OTP_GATEWAY_PROVIDER = "auto";
    process.env.SMTP_HOST = "smtp.gmail.com";
    process.env.SMTP_PORT = "465";
    process.env.SMTP_SECURE = "true";
    process.env.SMTP_USER = "gateway@gmail.com";
    process.env.SMTP_PASS = "abcd efgh ijkl mnop";
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.RESEND_FROM_EMAIL = "SettleFlow <no-reply@example.com>";

    const sendMailSpy = vi
      .fn()
      .mockResolvedValueOnce({ messageId: "gmail-ok" })
      .mockRejectedValueOnce(Object.assign(new Error("535"), { code: "EAUTH", responseCode: 535 }));
    const createTransportSpy = vi
      .spyOn(nodemailer, "createTransport")
      .mockReturnValue({
        sendMail: sendMailSpy,
      } as unknown as ReturnType<typeof nodemailer.createTransport>);
    const fetchSpy = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "re_1" }), { status: 200 }));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    try {
      expect(getOtpGatewayPublicStatus()).toMatchObject({
        emailConfigured: true,
        activeEmailProvider: "GMAIL_SMTP",
        gmailConfigured: true,
        resendConfigured: true,
      });
      expect(getOtpGatewayDiagnostics().maskedSenderEmail).toBe("ga***@gmail.com");

      // First call uses Gmail SMTP directly
      const first = await deliverOtpWithMeta({
        channel: "EMAIL",
        target: "user@example.com",
        otp: "112233",
        purpose: "REGISTER",
        expiresInMinutes: 5,
      });
      expect(first).toEqual({ dispatchedVia: "GMAIL_SMTP", fallbackUsed: false });
      expect(fetchSpy).not.toHaveBeenCalled();

      // If Gmail SMTP rejects and Resend backup is present in auto mode, fails over cleanly
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const second = await deliverOtpWithMeta({
        channel: "EMAIL",
        target: "user@example.com",
        otp: "445566",
        purpose: "LOGIN",
        expiresInMinutes: 5,
      });
      warnSpy.mockRestore();
      expect(second).toEqual({ dispatchedVia: "RESEND", fallbackUsed: true });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      createTransportSpy.mockRestore();
      globalThis.fetch = origFetch;
      process.env = prevEnv;
    }
  });
});
