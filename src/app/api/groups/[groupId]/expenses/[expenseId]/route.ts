import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { deleteExpenseFromGroup, updateExpenseInGroup } from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { expenseInputSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string; expenseId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId, expenseId } = await context.params;
    const body = await parseJsonBody(request);
    const data = expenseInputSchema.parse(body);
    const expense = await updateExpenseInGroup(groupId, expenseId, user.id, data);
    return NextResponse.json({ expense });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ groupId: string; expenseId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId, expenseId } = await context.params;
    await deleteExpenseFromGroup(groupId, expenseId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
