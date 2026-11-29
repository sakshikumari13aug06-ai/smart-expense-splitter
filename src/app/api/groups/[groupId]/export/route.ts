import { NextRequest } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import {
  generateGroupCsv,
  generateGroupPdf,
  sanitizeDownloadFilename,
} from "@/lib/export";
import { buildGroupExportData } from "@/lib/groups";
import { handleApiError } from "@/lib/http";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { groupId } = await context.params;
    const format = request.nextUrl.searchParams.get("format")?.toLowerCase() ?? "csv";

    const exportData = await buildGroupExportData(groupId, user.id);
    const slug = sanitizeDownloadFilename(exportData.groupName);

    if (format === "pdf") {
      const pdfBytes = await generateGroupPdf(exportData);
      return new Response(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${slug}-summary.pdf"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const csv = generateGroupCsv(exportData);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}-summary.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
