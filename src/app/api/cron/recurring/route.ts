import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/admin";
import { handleApiError } from "@/lib/http";
import { processDueRecurringRules } from "@/lib/recurring";

async function isAuthorizedCronOrAdmin(request: Request): Promise<boolean> {
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  const authHeader = (request.headers.get("authorization") || "").trim();
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }
  await requireAdminUser();
  return true;
}

export async function GET(request: Request) {
  try {
    await isAuthorizedCronOrAdmin(request);
    const summary = await processDueRecurringRules();
    return NextResponse.json({ ok: true, summary });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await isAuthorizedCronOrAdmin(request);
    const summary = await processDueRecurringRules();
    return NextResponse.json({ ok: true, summary });
  } catch (error) {
    return handleApiError(error);
  }
}
