import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { remindDebtorsInGroup } from "@/lib/groups";
import { handleApiError } from "@/lib/http";

export async function POST(
  _request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId } = await context.params;
    const summary = await remindDebtorsInGroup(groupId, user);
    return NextResponse.json({ summary });
  } catch (error) {
    return handleApiError(error);
  }
}
