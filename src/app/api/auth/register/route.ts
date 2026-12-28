import { NextResponse } from "next/server";
import { createUserSession, hashPassword, toSessionUser } from "@/lib/auth";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { extractClientIp, issueOtpChallenge } from "@/lib/otp";
import { getOtpChannelAvailability } from "@/lib/otp-delivery";
import { prisma } from "@/lib/prisma";
import { registerRequestOtpSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = registerRequestOtpSchema.parse(body);
    const normalizedEmail = data.email.trim().toLowerCase();
    const normalizedMobile = data.mobileNumber;

    return await withPostgresAuthSchemaSync(async () => {
      const existingEmail = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });

      if (existingEmail) {
        return NextResponse.json(
          { error: "An account with this email already exists." },
          { status: 409 },
        );
      }

      if (normalizedMobile) {
        const existingMobile = await prisma.user.findUnique({
          where: { mobileNumber: normalizedMobile },
          select: { id: true },
        });

        if (existingMobile) {
          return NextResponse.json(
            { error: "An account with this mobile number already exists." },
            { status: 409 },
          );
        }
      }

      const passwordHash = await hashPassword(data.password);
      const availability = getOtpChannelAvailability();
      const channelConfigured =
        data.channel === "SMS"
          ? availability.smsConfigured
          : availability.emailConfigured;

      if (data.verifyWithOtp === true || channelConfigured) {
        const pendingPayloadJson = JSON.stringify({
          name: data.name.trim(),
          email: normalizedEmail,
          mobileNumber: normalizedMobile,
          passwordHash,
        });

        const target =
          data.channel === "SMS" && normalizedMobile
            ? normalizedMobile
            : normalizedEmail;

        const challenge = await issueOtpChallenge({
          purpose: "REGISTER",
          channel: data.channel,
          target,
          pendingPayloadJson,
          clientIp: extractClientIp(request),
        });

        return NextResponse.json({
          mode: "OTP_REQUIRED",
          ...challenge,
        });
      }

      let user: { id: string; email: string; name: string };
      try {
        user = await prisma.user.create({
          data: {
            name: data.name.trim(),
            email: normalizedEmail,
            mobileNumber: normalizedMobile,
            passwordHash,
            isActive: true,
          },
          select: { id: true, email: true, name: true },
        });
      } catch (createErr) {
        if ((createErr as { code?: string })?.code === "P2002") {
          return NextResponse.json(
            {
              error:
                "An account with this email or mobile number already exists.",
            },
            { status: 409 },
          );
        }
        throw createErr;
      }

      await createUserSession(user.id, { method: "REGISTER" });

      return NextResponse.json({ user: toSessionUser(user) }, { status: 201 });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
