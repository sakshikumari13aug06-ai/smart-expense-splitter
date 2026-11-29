import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { createGroupForUser, getUserGroupsOverview } from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { createGroupSchema } from "@/lib/validation";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const overview = await getUserGroupsOverview(user.id);
    return NextResponse.json(overview);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await parseJsonBody(request);
    const data = createGroupSchema.parse(body);
    const group = await createGroupForUser(user, data);
    return NextResponse.json({ group }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
