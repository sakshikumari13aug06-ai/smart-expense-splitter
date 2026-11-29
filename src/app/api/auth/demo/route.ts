import { NextResponse } from "next/server";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { handleApiError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { ensureDemoData } from "@/lib/seed-data";

export async function POST() {
  try {
    const alex = await ensureDemoData(prisma);
    const sessionUser = { id: alex.id, email: alex.email, name: alex.name };
    const token = await createSessionToken(sessionUser);
    await setSessionCookie(token);

    return NextResponse.json({ user: sessionUser });
  } catch (error) {
    return handleApiError(error);
  }
}
