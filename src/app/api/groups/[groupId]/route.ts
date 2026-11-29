import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import {
  deleteGroup,
  getGroupWorkspaceData,
  updateGroupSettings,
} from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { updateGroupSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId } = await context.params;
    const workspace = await getGroupWorkspaceData(groupId, user.id);
    return NextResponse.json(workspace);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId } = await context.params;
    const body = await parseJsonBody(request);
    const data = updateGroupSchema.parse(body);
    const updated = await updateGroupSettings(groupId, user.id, data);
    return NextResponse.json({ group: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId } = await context.params;
    await deleteGroup(groupId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
