import { NextResponse } from "next/server";
import { createUserSession, toSessionUser } from "@/lib/auth";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { ensureDemoData } from "@/lib/seed-data";

export async function POST() {
  try {
    return await withPostgresAuthSchemaSync(async () => {
      const alex = await ensureDemoData(prisma);
      const sessionUser = toSessionUser(alex);
      await createUserSession(alex.id, { method: "DEMO" });

      return NextResponse.json({ user: sessionUser });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
