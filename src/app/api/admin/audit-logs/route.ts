import { NextResponse } from "next/server";
import {
  listRecentLoginAuditsForAdmin,
  requireAdminUser,
} from "@/lib/admin";
import { handleApiError } from "@/lib/http";

export async function GET() {
  try {
    await requireAdminUser();
    const audits = await listRecentLoginAuditsForAdmin();
    return NextResponse.json(
      { audits },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
