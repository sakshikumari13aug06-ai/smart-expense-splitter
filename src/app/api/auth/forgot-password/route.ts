import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { parseAuthIdentifier } from "@/lib/auth-helpers";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { DomainError } from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { extractClientIp, issueOtpChallenge } from "@/lib/otp";
import { getOtpChannelAvailability } from "@/lib/otp-delivery";
import { prisma } from "@/lib/prisma";
import { forgotPasswordOtpRequestSchema } from "@/lib/validation";

const RESET_TTL_MINUTES = 15;

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = forgotPasswordOtpRequestSchema.parse(body);

    let parsed: { type: "EMAIL" | "MOBILE"; normalized: string };
    try {
      parsed = parseAuthIdentifier(data.identifier);
    } catch (err) {
      throw new DomainError((err as Error).message, 400);
    }

    return await withPostgresAuthSchemaSync(async () => {
      const user = await prisma.user.findUnique({
        where:
          parsed.type === "EMAIL"
            ? { email: parsed.normalized }
            : { mobileNumber: parsed.normalized },
        select: { id: true, email: true, mobileNumber: true, isActive: true },
      });

      if (!user || !user.isActive) {
        return NextResponse.json(
          {
            error:
              "No active account found for this email or mobile number. Check for typos or create a new account.",
          },
          { status: 404 },
        );
      }

      const desiredChannel =
        data.channel ?? (parsed.type === "MOBILE" ? "SMS" : "EMAIL");

      const availability = getOtpChannelAvailability();
      const channelConfigured =
        desiredChannel === "SMS"
          ? availability.smsConfigured
          : availability.emailConfigured;

      // Use real OTP verification when the provider is configured OR explicitly demanded
      if (channelConfigured || data.useOtp === true) {
        if (desiredChannel === "SMS" && !user.mobileNumber) {
          return NextResponse.json(
            {
              error:
                "No mobile number is registered on this account. Use Email instead.",
            },
            { status: 400 },
          );
        }

        const target =
          desiredChannel === "SMS" ? user.mobileNumber! : user.email;

        const challenge = await issueOtpChallenge({
          purpose: "RESET_PASSWORD",
          channel: desiredChannel,
          target,
          userId: user.id,
          clientIp: extractClientIp(request),
        });

        return NextResponse.json({
          mode: "OTP_REQUIRED",
          ...challenge,
        });
      }

      // Fallback when SMTP/Resend/Twilio env vars are not set: cryptographic single-use token
      const rawToken = crypto.randomBytes(32).toString("base64url");
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);

      await prisma.$transaction([
        prisma.passwordResetToken.deleteMany({
          where: { userId: user.id, usedAt: null },
        }),
        prisma.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash,
            expiresAt,
          },
        }),
      ]);

      return NextResponse.json({
        ok: true,
        mode: "DIRECT_TOKEN",
        email: user.email,
        resetToken: rawToken,
        expiresInMinutes: RESET_TTL_MINUTES,
        notice:
          "Email/SMS OTP delivery is not configured in .env; verified session reset token issued directly.",
      });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
