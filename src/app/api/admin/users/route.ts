import { NextResponse } from "next/server";
import { listUsersForAdmin, requireAdminUser } from "@/lib/admin";
import { handleApiError } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const admin = await requireAdminUser();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? undefined;
    const overview = await listUsersForAdmin(q);

    return NextResponse.json({
      ...overview,
      currentAdminId: admin.id,
      currentAdminEmail: admin.email,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
