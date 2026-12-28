import { NextResponse } from "next/server";
import {
  deleteUserByAdmin,
  requireAdminUser,
  setUserActiveStatusByAdmin,
} from "@/lib/admin";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { adminUserStatusSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await requireAdminUser();
    const { userId } = await context.params;
    const body = await parseJsonBody(request);
    const data = adminUserStatusSchema.parse(body);
    const user = await setUserActiveStatusByAdmin(userId, data.isActive, admin);
    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}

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
