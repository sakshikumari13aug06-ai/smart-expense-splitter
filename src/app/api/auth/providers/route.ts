import { connection, NextResponse } from "next/server";
import { getOtpGatewayPublicStatus } from "@/lib/otp-delivery";

export async function GET() {
  await connection();
  return NextResponse.json(getOtpGatewayPublicStatus(), {
    headers: { "Cache-Control": "no-store" },
  });
}
