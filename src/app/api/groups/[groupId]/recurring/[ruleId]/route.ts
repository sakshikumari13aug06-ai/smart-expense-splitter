import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/http";
import {
  deleteRecurringRuleFromGroup,
  triggerRecurringRuleInGroup,
} from "@/lib/recurring";

export async function POST(
  _request: Request,
  context: { params: Promise<{ groupId: string; ruleId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId, ruleId } = await context.params;
    const result = await triggerRecurringRuleInGroup(groupId, ruleId, user.id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ groupId: string; ruleId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId, ruleId } = await context.params;
    await deleteRecurringRuleFromGroup(groupId, ruleId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
