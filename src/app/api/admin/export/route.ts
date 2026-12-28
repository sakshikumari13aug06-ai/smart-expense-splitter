import { NextResponse } from "next/server";
import { generateAdminCsvExport, requireAdminUser } from "@/lib/admin";
import { handleApiError } from "@/lib/http";

export async function GET(request: Request) {
  try {
    await requireAdminUser();
    const { searchParams } = new URL(request.url);
    const kind = searchParams.get("format") === "audits" ? "audits" : "users";
    const csv = await generateAdminCsvExport(kind);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="settleflow-${kind}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
