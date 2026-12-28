import { NextResponse } from "next/server";
import { createUserSession, toSessionUser } from "@/lib/auth";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { extractClientIp, verifyOtpChallenge } from "@/lib/otp";
import { prisma } from "@/lib/prisma";
import { otpVerifyChallengeSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = otpVerifyChallengeSchema.parse(body);

    return await withPostgresAuthSchemaSync(async () => {
      const challenge = await verifyOtpChallenge({
        challengeId: data.challengeId,
        otp: data.otp,
        expectedPurpose: "LOGIN",
        clientIp: extractClientIp(request),
      });

      if (!challenge.userId) {
        return NextResponse.json(
          { error: "Associated user not found." },
          { status: 404 },
        );
      }

      const user = await prisma.user.findUnique({
        where: { id: challenge.userId },
        select: {
          id: true,
          email: true,
          name: true,
          isActive: true,
          emailVerifiedAt: true,
          mobileVerifiedAt: true,
        },
      });

      if (!user || !user.isActive) {
        return NextResponse.json(
          { error: "Account is inactive or unavailable." },
          { status: 403 },
        );
      }

      const now = new Date();
      if (
        (challenge.channel === "EMAIL" && !user.emailVerifiedAt) ||
        (challenge.channel === "SMS" && !user.mobileVerifiedAt)
      ) {
        await prisma.user.update({
          where: { id: user.id },
          data: {
            ...(challenge.channel === "EMAIL" ? { emailVerifiedAt: now } : {}),
            ...(challenge.channel === "SMS" ? { mobileVerifiedAt: now } : {}),
          },
        });
      }

      await createUserSession(user.id, { method: "OTP" });

      return NextResponse.json({
        user: toSessionUser(user),
      });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
