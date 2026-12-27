import { NextResponse } from "next/server";
import { deleteUserByAdmin, requireAdminUser } from "@/lib/admin";
import { handleApiError } from "@/lib/http";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await requireAdminUser();
    const { userId } = await context.params;
    const result = await deleteUserByAdmin(userId, admin);

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
