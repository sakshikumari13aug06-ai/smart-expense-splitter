import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { deleteSettlementFromGroup } from "@/lib/groups";
import { handleApiError } from "@/lib/http";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ groupId: string; settlementId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId, settlementId } = await context.params;
    await deleteSettlementFromGroup(groupId, settlementId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
