import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { createSampleGroupForUser } from "@/lib/seed-data";

export async function POST() {
  try {
    const user = await requireSessionUser();
    const group = await createSampleGroupForUser(prisma, user);
    return NextResponse.json({ group }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
