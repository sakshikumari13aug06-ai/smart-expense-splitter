import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "./auth";
import { DomainError } from "./groups";
import { SessionConfigError } from "./session-token";

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new DomainError("Invalid JSON request body.", 400);
  }
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof DomainError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof SessionConfigError) {
    return NextResponse.json({ error: error.message }, { status: 500 });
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

  const errObj = error as { code?: string; name?: string; message?: string };
  if (errObj?.code === "P2021") {
    return NextResponse.json(
      { error: "Database tables are not initialized. Run prisma db push." },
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
