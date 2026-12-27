import { NextResponse } from "next/server";
import { parseAuthIdentifier } from "@/lib/auth-helpers";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { DomainError } from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { extractClientIp, issueOtpChallenge } from "@/lib/otp";
import { prisma } from "@/lib/prisma";
import { loginOtpRequestSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = loginOtpRequestSchema.parse(body);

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
            error: "No active account found for this email or mobile number.",
            code: "USER_NOT_FOUND",
          },
          { status: 404 },
        );
      }

      const desiredChannel =
        data.channel ?? (parsed.type === "MOBILE" ? "SMS" : "EMAIL");

      if (desiredChannel === "SMS" && !user.mobileNumber) {
        return NextResponse.json(
          {
            error:
              "This account does not have a mobile number registered. Use Email OTP instead.",
          },
          { status: 400 },
        );
      }

      const target =
        desiredChannel === "SMS" ? user.mobileNumber! : user.email;

      const challenge = await issueOtpChallenge({
        purpose: "LOGIN",
        channel: desiredChannel,
        target,
        userId: user.id,
        clientIp: extractClientIp(request),
      });

      return NextResponse.json(challenge);
    });
  } catch (error) {
    return handleApiError(error);
  }
}
