import { NextResponse } from "next/server";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { extractClientIp, verifyOtpChallenge } from "@/lib/otp";
import { prisma } from "@/lib/prisma";
import {
  getResetSigningSecret,
  issueSignedResetToken,
  RESET_TOKEN_TTL_MINUTES,
} from "@/lib/reset-token";
import { otpVerifyChallengeSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = otpVerifyChallengeSchema.parse(body);
    // Validate reset signing configuration before consuming the single-use OTP.
    getResetSigningSecret();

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

      const { token, tokenHash, expiresAt } = issueSignedResetToken(
        challenge.id,
      );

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
        resetToken: token,
        expiresInMinutes: RESET_TOKEN_TTL_MINUTES,
      });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
