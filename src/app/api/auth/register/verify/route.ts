import { NextResponse } from "next/server";
import { createUserSession, toSessionUser } from "@/lib/auth";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { extractClientIp, verifyOtpChallenge } from "@/lib/otp";
import { prisma } from "@/lib/prisma";
import { otpVerifyChallengeSchema } from "@/lib/validation";

interface PendingRegistration {
  name: string;
  email: string;
  mobileNumber: string | null;
  passwordHash: string;
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = otpVerifyChallengeSchema.parse(body);

    return await withPostgresAuthSchemaSync(async () => {
      const challenge = await verifyOtpChallenge({
        challengeId: data.challengeId,
        otp: data.otp,
        expectedPurpose: "REGISTER",
        clientIp: extractClientIp(request),
      });

      if (!challenge.pendingPayloadJson) {
        return NextResponse.json(
          { error: "Registration details missing. Please sign up again." },
          { status: 400 },
        );
      }

      const pending = JSON.parse(
        challenge.pendingPayloadJson,
      ) as PendingRegistration;
      const now = new Date();

      let user: { id: string; email: string; name: string };
      try {
        user = await prisma.user.create({
          data: {
            name: pending.name,
            email: pending.email,
            mobileNumber: pending.mobileNumber,
            passwordHash: pending.passwordHash,
            emailVerifiedAt: challenge.channel === "EMAIL" ? now : null,
            mobileVerifiedAt: challenge.channel === "SMS" ? now : null,
            isActive: true,
          },
          select: { id: true, email: true, name: true },
        });
      } catch (err) {
        if ((err as { code?: string })?.code === "P2002") {
          return NextResponse.json(
            {
              error:
                "An account with this email or mobile number already exists.",
            },
            { status: 409 },
          );
        }
        throw err;
      }

      await createUserSession(user.id, { method: "REGISTER" });

      return NextResponse.json({ user: toSessionUser(user) }, { status: 201 });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
