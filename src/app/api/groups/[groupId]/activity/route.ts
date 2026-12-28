import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { postCommentInGroup } from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { activityCommentSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId } = await context.params;
    const body = await parseJsonBody(request);
    const data = activityCommentSchema.parse(body);
    const comment = await postCommentInGroup(groupId, user.id, data);
    return NextResponse.json({ comment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
