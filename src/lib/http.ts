import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "./auth";
import { DomainError } from "./groups";
import { OtpChallengeError, OtpRateLimitError } from "./otp";
import { OtpConfigError, OtpDeliveryError } from "./otp-delivery";

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new DomainError("Invalid JSON request body.", 400);
  }
}

export function handleApiError(error: unknown): NextResponse {
  const errObj = error as { code?: string; name?: string; message?: string; digest?: string };
  if (
    errObj?.digest === "HANGING_PROMISE_REJECTION" ||
    (typeof errObj?.digest === "string" && errObj.digest.startsWith("NEXT_"))
  ) {
    throw error;
  }
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof DomainError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof OtpRateLimitError) {
    return NextResponse.json(
      {
        error: error.message,
        code: "RATE_LIMITED",
        retryAfterSeconds: error.retryAfterSeconds,
      },
      {
        status: error.status,
        headers: { "Retry-After": String(error.retryAfterSeconds) },
      },
    );
  }
  if (error instanceof OtpChallengeError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  if (error instanceof OtpConfigError || error instanceof OtpDeliveryError) {
    return NextResponse.json(
      { error: error.message, code: error.name },
      { status: error.status },
    );
  }
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Validation failed.",
        issues: error.issues,
      },
      { status: 400 },
    );
  }

  if (errObj?.code === "P2021") {
    return NextResponse.json(
      { error: "Database tables are not initialized. Run prisma db push." },
      { status: 500 },
    );
  }
  if (errObj?.code === "P2022") {
    return NextResponse.json(
      { error: "Database schema columns are out of sync. Run prisma db push." },
      { status: 500 },
    );
  }
  if (errObj?.code === "P1001" || errObj?.code === "P1000") {
    return NextResponse.json(
      { error: "Unable to connect to the database. Check DATABASE_URL." },
      { status: 500 },
    );
  }
  if (
    errObj?.code === "P1012" ||
    errObj?.name === "PrismaClientInitializationError"
  ) {
    return NextResponse.json(
      {
        error:
          "Database initialization error. Verify DATABASE_URL matches your Prisma provider.",
      },
      { status: 500 },
    );
  }

  console.error("Unhandled API error:", error);
  return NextResponse.json(
    { error: "An unexpected server error occurred." },
    { status: 500 },
  );
}
