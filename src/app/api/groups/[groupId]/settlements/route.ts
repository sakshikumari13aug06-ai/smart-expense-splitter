import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { createSettlementInGroup } from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { settlementInputSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId } = await context.params;
    const body = await parseJsonBody(request);
    const data = settlementInputSchema.parse(body);
    const settlement = await createSettlementInGroup(groupId, user.id, data);
    return NextResponse.json({ settlement }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
