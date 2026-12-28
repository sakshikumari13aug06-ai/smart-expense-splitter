import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/admin";
import { handleApiError, parseJsonBody } from "@/lib/http";
import {
  dispatchAdminNotifications,
  listRecentDispatchesForAdmin,
} from "@/lib/notifications";

const dispatchSchema = z.object({
  audience: z.enum(["ALL", "VERIFIED", "SELECTED"]).default("ALL"),
  targetUserIds: z.array(z.string().trim().min(1)).max(200).optional(),
  title: z.string().trim().min(2, "Title must be at least 2 characters.").max(120),
  message: z
    .string()
    .trim()
    .min(4, "Message must be at least 4 characters.")
    .max(2000),
  category: z
    .enum(["ANNOUNCEMENT", "REMINDER", "SECURITY", "SETTLEMENT", "SYSTEM"])
    .default("ANNOUNCEMENT"),
  channel: z.enum(["IN_APP", "EMAIL", "BOTH"]).default("BOTH"),
});

export async function GET() {
  try {
    await requireAdminUser();
    const dispatches = await listRecentDispatchesForAdmin();
    return NextResponse.json(
      { dispatches },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminUser();
    const body = await parseJsonBody(request);
    const data = dispatchSchema.parse(body);

    const result = await dispatchAdminNotifications({
      audience: data.audience,
      targetUserIds: data.targetUserIds,
      title: data.title,
      message: data.message,
      category: data.category,
      channel: data.channel,
      actorEmail: admin.email,
    });
    const dispatches = await listRecentDispatchesForAdmin();

    return NextResponse.json(
      { result, dispatches },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
