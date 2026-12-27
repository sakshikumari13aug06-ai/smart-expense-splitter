import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { extractClientIp, verifyOtpChallenge } from "@/lib/otp";
import { prisma } from "@/lib/prisma";
import { otpVerifyChallengeSchema } from "@/lib/validation";

const RESET_TTL_MINUTES = 15;

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = otpVerifyChallengeSchema.parse(body);

    return await withPostgresAuthSchemaSync(async () => {
      const challenge = await verifyOtpChallenge({
        challengeId: data.challengeId,
        otp: data.otp,
        expectedPurpose: "RESET_PASSWORD",
        clientIp: extractClientIp(request),
      });

      if (!challenge.userId) {
        return NextResponse.json(
          { error: "Associated user not found." },
          { status: 404 },
        );
      }

      const rawToken = crypto.randomBytes(32).toString("base64url");
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);

      await prisma.$transaction([
        prisma.passwordResetToken.deleteMany({
          where: { userId: challenge.userId, usedAt: null },
        }),
        prisma.passwordResetToken.create({
          data: {
            userId: challenge.userId,
            tokenHash,
            expiresAt,
          },
        }),
      ]);

      return NextResponse.json({
        ok: true,
        resetToken: rawToken,
        expiresInMinutes: RESET_TTL_MINUTES,
      });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
