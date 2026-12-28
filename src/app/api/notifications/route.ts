import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/http";
import {
  listNotificationsForUser,
  markNotificationsReadForUser,
} from "@/lib/notifications";

const markNotificationsSchema = z.object({
  notificationId: z.string().trim().min(1).optional(),
  markAll: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    const data = await listNotificationsForUser(user.id);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await parseJsonBody(request);
    const data = markNotificationsSchema.parse(body);

    const updated = await markNotificationsReadForUser(
      user.id,
      data.markAll ? undefined : data.notificationId,
    );
    return NextResponse.json({
      ok: true,
      unreadCount: updated.unreadCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
