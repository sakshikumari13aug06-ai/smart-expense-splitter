import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/admin";
import { handleApiError, parseJsonBody } from "@/lib/http";
import {
  deliverOtpWithMeta,
  getOtpGatewayDiagnostics,
  verifyGmailSmtpGateway,
} from "@/lib/otp-delivery";

const adminGatewayActionSchema = z.object({
  action: z.enum(["verify", "send_test"]),
  testEmail: z.string().trim().email().optional(),
});

export async function GET() {
  try {
    await requireAdminUser();
    return NextResponse.json(getOtpGatewayDiagnostics(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminUser();
    const body = await parseJsonBody(request);
    const data = adminGatewayActionSchema.parse(body);

    if (data.action === "verify") {
      const verification = await verifyGmailSmtpGateway();
      return NextResponse.json({
        diagnostics: getOtpGatewayDiagnostics(),
        verification,
      });
    }

    const target = data.testEmail?.trim().toLowerCase() || admin.email;
    const testOtp = String(crypto.randomInt(100000, 1000000));
    const delivery = await deliverOtpWithMeta({
      channel: "EMAIL",
      target,
      otp: testOtp,
      purpose: "LOGIN",
      expiresInMinutes: 5,
    });

    return NextResponse.json({
      ok: true,
      target,
      dispatchedVia: delivery.dispatchedVia,
      fallbackUsed: delivery.fallbackUsed,
      diagnostics: getOtpGatewayDiagnostics(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
