import { NextResponse } from "next/server";
import { bulkManageUsersByAdmin, requireAdminUser } from "@/lib/admin";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { bulkAdminActionSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const admin = await requireAdminUser();
    const body = await parseJsonBody(request);
    const data = bulkAdminActionSchema.parse(body);
    const summary = await bulkManageUsersByAdmin(
      data.action,
      data.userIds,
      admin,
    );
    return NextResponse.json({ summary });
  } catch (error) {
    return handleApiError(error);
  }
}
