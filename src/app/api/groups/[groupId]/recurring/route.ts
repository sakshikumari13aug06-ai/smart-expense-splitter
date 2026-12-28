import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { createRecurringRuleInGroup } from "@/lib/recurring";
import { recurringRuleInputSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId } = await context.params;
    const body = await parseJsonBody(request);
    const data = recurringRuleInputSchema.parse(body);
    const rule = await createRecurringRuleInGroup(groupId, user.id, data);
    return NextResponse.json({ rule }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
