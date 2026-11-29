import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "./auth";
import { DomainError } from "./groups";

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
  console.error("Unhandled API error:", error);
  return NextResponse.json(
    { error: "An unexpected server error occurred." },
    { status: 500 },
  );
}
