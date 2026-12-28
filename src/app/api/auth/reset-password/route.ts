import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import {
  getResetSigningSecret,
  parseAndVerifySignedResetToken,
} from "@/lib/reset-token";
import { resetPasswordSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = resetPasswordSchema.parse(body);
    // Validate signing configuration upfront so missing env errors surface explicitly.
    getResetSigningSecret();

    const parsedToken = parseAndVerifySignedResetToken(data.token);
    if (!parsedToken) {
      return NextResponse.json(
        {
          error:
            "OTP verification is required before resetting your password. Please request and verify a fresh OTP.",
        },
        { status: 400 },
      );
    }

    return await withPostgresAuthSchemaSync(async () => {
      const record = await prisma.passwordResetToken.findUnique({
        where: { tokenHash: parsedToken.tokenHash },
        select: { id: true, userId: true, expiresAt: true, usedAt: true },
      });

      if (!record) {
        return NextResponse.json(
          {
            error:
              "Invalid or expired reset session. Please verify a fresh OTP code.",
          },
          { status: 400 },
        );
      }
      if (record.usedAt !== null) {
        return NextResponse.json(
          {
            error:
              "This reset token has already been used. Please request a new OTP.",
          },
          { status: 400 },
        );
      }
      if (record.expiresAt <= new Date()) {
        return NextResponse.json(
          { error: "This reset token has expired. Please request a new OTP." },
          { status: 400 },
        );
      }

      const verifiedChallenge = await prisma.otpChallenge.findUnique({
        where: { id: parsedToken.challengeId },
        select: { id: true, userId: true, purpose: true, consumedAt: true },
      });

      if (
        !verifiedChallenge ||
        verifiedChallenge.userId !== record.userId ||
        verifiedChallenge.purpose !== "RESET_PASSWORD" ||
        verifiedChallenge.consumedAt === null
      ) {
        return NextResponse.json(
          {
            error:
              "OTP challenge has not been verified for this password reset request.",
          },
          { status: 403 },
        );
      }

      const passwordHash = await hashPassword(data.password);

      await prisma.$transaction([
        prisma.user.update({
          where: { id: record.userId },
          data: { passwordHash },
        }),
        prisma.passwordResetToken.deleteMany({
          where: { userId: record.userId },
        }),
        prisma.otpChallenge.deleteMany({
          where: {
            userId: record.userId,
            purpose: "RESET_PASSWORD",
          },
        }),
        prisma.userSession.deleteMany({
          where: { userId: record.userId },
        }),
      ]);

      return NextResponse.json({ ok: true });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
