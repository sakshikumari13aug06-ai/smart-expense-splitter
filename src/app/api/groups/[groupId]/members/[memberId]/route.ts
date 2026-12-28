import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { removeMemberFromGroup, updateMemberUpiInGroup } from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { updateMemberUpiSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string; memberId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId, memberId } = await context.params;
    const body = await parseJsonBody(request);
    const data = updateMemberUpiSchema.parse(body);
    const member = await updateMemberUpiInGroup(
      groupId,
      memberId,
      user.id,
      data.upiId ?? null,
    );
    return NextResponse.json({ member });
  } catch (error) {
    return handleApiError(error);
  }
}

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
