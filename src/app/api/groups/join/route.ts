import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { joinGroupByInvite } from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { joinGroupSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await parseJsonBody(request);
    const data = joinGroupSchema.parse(body);
    const result = await joinGroupByInvite(user, data.inviteToken, data.claimMemberId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
