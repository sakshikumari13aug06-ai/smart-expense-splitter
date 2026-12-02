import { NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { extractClientIp, resendOtpChallenge } from "@/lib/otp";
import { resendOtpSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = resendOtpSchema.parse(body);

    const result = await resendOtpChallenge({
      challengeId: data.challengeId,
      clientIp: extractClientIp(request),
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
