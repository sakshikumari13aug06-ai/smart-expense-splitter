import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { removeMemberFromGroup } from "@/lib/groups";
import { handleApiError } from "@/lib/http";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ groupId: string; memberId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId, memberId } = await context.params;
    await removeMemberFromGroup(groupId, memberId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
