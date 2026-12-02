import { connection, NextResponse } from "next/server";
import { getOtpChannelAvailability } from "@/lib/otp-delivery";

export async function GET() {
  await connection();
  return NextResponse.json(getOtpChannelAvailability(), {
    headers: { "Cache-Control": "no-store" },
  });
}
