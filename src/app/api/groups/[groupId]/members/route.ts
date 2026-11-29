import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { addMemberToGroup } from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { addMemberSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId } = await context.params;
    const body = await parseJsonBody(request);
    const data = addMemberSchema.parse(body);
    const member = await addMemberToGroup(groupId, user.id, data);
    return NextResponse.json({ member }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
