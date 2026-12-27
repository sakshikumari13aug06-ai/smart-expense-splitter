import { NextResponse } from "next/server";
import { createUserSession, verifyPassword } from "@/lib/auth";
import { parseAuthIdentifier } from "@/lib/auth-helpers";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { DomainError } from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { extractClientIp, issueOtpChallenge } from "@/lib/otp";
import { getOtpChannelAvailability } from "@/lib/otp-delivery";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = loginSchema.parse(body);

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
        select: {
          id: true,
          email: true,
          name: true,
          passwordHash: true,
          isActive: true,
        },
      });

      if (!user || !user.isActive) {
        return NextResponse.json(
          {
            error: "No account found for this email or mobile number.",
            code: "USER_NOT_FOUND",
          },
          { status: 401 },
        );
      }

      const passwordMatches = await verifyPassword(
        data.password,
        user.passwordHash,
      );
      if (!passwordMatches) {
        return NextResponse.json(
          {
            error: "Incorrect password. Please double-check and try again.",
            code: "INVALID_PASSWORD",
          },
          { status: 401 },
        );
      }

      const { emailConfigured } = getOtpChannelAvailability();
      if (emailConfigured) {
        const challenge = await issueOtpChallenge({
          purpose: "LOGIN",
          channel: "EMAIL",
          target: user.email,
          userId: user.id,
          clientIp: extractClientIp(request),
        });

        return NextResponse.json({
          mode: "OTP_REQUIRED",
          ...challenge,
        });
      }

      const sessionUser = { id: user.id, email: user.email, name: user.name };
      await createUserSession(user.id);

      return NextResponse.json({ user: sessionUser });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
