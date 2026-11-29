import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  analyzeGroupLedger,
  EXPENSE_CATEGORIES,
  formatCentsPlain,
  type ExpenseCategory,
  type LedgerExpenseInput,
  type LedgerMemberInput,
  type LedgerSettlementInput,
} from "./accounting";

export interface ExportExpenseRow extends LedgerExpenseInput {
  description: string;
  splitType: string;
  paidByName: string;
  shareSummary: string;
}

export interface ExportSettlementRow extends LedgerSettlementInput {
  fromName: string;
  toName: string;
  note: string | null;
}

export interface GroupExportData {
  groupName: string;
  currency: string;
  generatedAt: Date;
  members: LedgerMemberInput[];
  expenses: ExportExpenseRow[];
  settlements: ExportSettlementRow[];
}

const FORMULA_PREFIX_RE = /^[\s]*[=+\-@\t\r]/;

/**
 * Escapes a single CSV cell per RFC-4180 while neutralizing spreadsheet formula
 * injection (CWE-1236) by prefixing dangerous leading tokens with a single quote.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r']/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function csvRow(cells: (string | number | null | undefined)[]): string {
  return cells.map(escapeCsvCell).join(",");
}

export function sanitizeDownloadFilename(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "expense-group";
}

export function generateGroupCsv(data: GroupExportData): string {
  const analysis = analyzeGroupLedger(data.members, data.expenses, data.settlements);
  const lines: string[] = [];

  lines.push(csvRow(["Group Summary"]));
  lines.push(csvRow(["Group", data.groupName]));
  lines.push(csvRow(["Currency", data.currency]));
  lines.push(csvRow(["Generated At (UTC)", data.generatedAt.toISOString()]));
  lines.push(csvRow(["Total Group Spend", formatCentsPlain(analysis.totalExpenseCents)]));
  lines.push(csvRow(["Total Recorded Settlements", formatCentsPlain(analysis.totalSettlementCents)]));
  lines.push(csvRow(["Pairwise Transfers Before Simplification", analysis.naiveTransactionCount]));
  lines.push(csvRow(["Optimal Transfers After Simplification", analysis.simplifiedTransactionCount]));
  lines.push("");

  lines.push(csvRow(["Member Balances"]));
  lines.push(
    csvRow([
      "Member",
      "Total Paid",
      "Total Fair Share",
      "Settlements Sent",
      "Settlements Received",
      "Net Amount",
      "Status",
    ]),
  );
  for (const b of analysis.memberBalances) {
    const status = b.netCents > 0 ? "Is Owed" : b.netCents < 0 ? "Owes Group" : "Settled";
    lines.push(
      csvRow([
        b.displayName,
        formatCentsPlain(b.paidCents),
        formatCentsPlain(b.owedCents),
        formatCentsPlain(b.settlementsSentCents),
        formatCentsPlain(b.settlementsReceivedCents),
        formatCentsPlain(Math.abs(b.netCents)),
        status,
      ]),
    );
  }
  lines.push("");

  lines.push(csvRow(["Optimal Settlement Plan (Minimum Transactions)"]));
  lines.push(csvRow(["From", "To", "Amount", "Currency"]));
  if (analysis.simplifiedTransfers.length === 0) {
    lines.push(csvRow(["All balances settled", "-", "0.00", data.currency]));
  } else {
    for (const t of analysis.simplifiedTransfers) {
      lines.push(csvRow([t.fromName, t.toName, formatCentsPlain(t.amountCents), data.currency]));
    }
  }
  lines.push("");

  lines.push(csvRow(["Category Breakdown"]));
  lines.push(csvRow(["Category", "Expense Count", "Total", "Share (%)"]));
  for (const c of analysis.categoryBreakdown) {
    lines.push(csvRow([c.label, c.count, formatCentsPlain(c.amountCents), `${c.percentage}%`]));
  }
  lines.push("");

  lines.push(csvRow(["Itemized Expenses"]));
  lines.push(
    csvRow([
      "Date",
      "Description",
      "Category",
      "Paid By",
      "Amount",
      "Split Type",
      "Participant Shares",
    ]),
  );
  for (const exp of data.expenses) {
    const dateStr =
      exp.incurredAt instanceof Date
        ? exp.incurredAt.toISOString().slice(0, 10)
        : String(exp.incurredAt).slice(0, 10);
    const catLabel =
      exp.category in EXPENSE_CATEGORIES
        ? EXPENSE_CATEGORIES[exp.category as ExpenseCategory].label
        : exp.category;
    lines.push(
      csvRow([
        dateStr,
        exp.description,
        catLabel,
        exp.paidByName,
        formatCentsPlain(exp.amountCents),
        exp.splitType,
        exp.shareSummary,
      ]),
    );
  }
  lines.push("");

  lines.push(csvRow(["Recorded Settlements"]));
  lines.push(csvRow(["Date", "From", "To", "Amount", "Note"]));
  for (const s of data.settlements) {
    const dateStr =
      s.settledAt instanceof Date
        ? s.settledAt.toISOString().slice(0, 10)
        : String(s.settledAt).slice(0, 10);
    lines.push(
      csvRow([
        dateStr,
        s.fromName,
        s.toName,
        formatCentsPlain(s.amountCents),
        s.note ?? "",
      ]),
    );
  }

  return `${lines.join("\r\n")}\r\n`;
}

/**
 * Normalizes strings to WinAnsi-safe text for PDF StandardFonts (Helvetica),
 * replacing common non-WinAnsi currency symbols and stripping unsupported glyphs.
 */
export function sanitizePdfText(input: string): string {
  return input
    .replace(/₹/g, "INR ")
    .replace(/€|£/g, (ch) => ch)
    .replace(/[—–]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/→/g, "->")
    .replace(/[^\x20-\x7E\xA0-\xFF\u20AC]/g, "")
    .trim();
}

function formatPdfMoney(cents: number, currency: string): string {
  const prefix =
    currency === "USD"
      ? "$"
      : currency === "EUR"
        ? "EUR "
        : currency === "GBP"
          ? "GBP "
          : `${currency} `;
  const sign = cents < 0 ? "-" : "";
  return `${sign}${prefix}${formatCentsPlain(Math.abs(cents))}`;
}

function truncateToFit(text: string, font: PDFFont, fontSize: number, maxWidth: number): string {
  const safe = sanitizePdfText(text);
  if (font.widthOfTextAtSize(safe, fontSize) <= maxWidth) {
    return safe;
  }
  let clipped = safe;
  while (clipped.length > 3 && font.widthOfTextAtSize(`${clipped}...`, fontSize) > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}...`;
}

export async function generateGroupPdf(data: GroupExportData): Promise<Uint8Array> {
  const analysis = analyzeGroupLedger(data.members, data.expenses, data.settlements);
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const PAGE_WIDTH = 595.28; // A4
  const PAGE_HEIGHT = 841.89;
  const MARGIN = 44;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

  const colors = {
    slate900: rgb(0.06, 0.09, 0.16),
    slate600: rgb(0.28, 0.33, 0.41),
    slate400: rgb(0.58, 0.64, 0.72),
    slate200: rgb(0.89, 0.91, 0.94),
    slate50: rgb(0.97, 0.98, 0.99),
    emerald: rgb(0.02, 0.59, 0.41),
    emeraldBg: rgb(0.92, 0.99, 0.96),
    rose: rgb(0.88, 0.11, 0.28),
    indigo: rgb(0.31, 0.27, 0.9),
  };

  let page: PDFPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const ensureSpace = (needed: number) => {
    if (y - needed < MARGIN + 20) {
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(34);
    y -= 10;
    page.drawText(sanitizePdfText(title), {
      x: MARGIN,
      y,
      size: 12,
      font: fontBold,
      color: colors.slate900,
    });
    y -= 6;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_WIDTH - MARGIN, y },
      thickness: 0.75,
      color: colors.slate200,
    });
    y -= 14;
  };

  // Header Banner
  page.drawRectangle({
    x: MARGIN,
    y: y - 56,
    width: CONTENT_WIDTH,
    height: 62,
    color: colors.slate900,
  });

  page.drawText(truncateToFit(data.groupName, fontBold, 17, CONTENT_WIDTH - 24), {
    x: MARGIN + 14,
    y: y - 22,
    size: 17,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  page.drawText(
    sanitizePdfText(
      `Expense & Settlement Summary  |  Currency: ${data.currency}  |  Generated ${data.generatedAt.toISOString().slice(0, 10)}`,
    ),
    {
      x: MARGIN + 14,
      y: y - 42,
      size: 9,
      font: fontRegular,
      color: rgb(0.8, 0.84, 0.9),
    },
  );
  y -= 74;

  // KPI Strip
  const kpis = [
    { label: "Total Group Spend", value: formatPdfMoney(analysis.totalExpenseCents, data.currency) },
    { label: "Total Settled", value: formatPdfMoney(analysis.totalSettlementCents, data.currency) },
    {
      label: "Transactions Minimized",
      value: `${analysis.naiveTransactionCount} pairwise -> ${analysis.simplifiedTransactionCount} optimal`,
    },
  ];
  const kpiWidth = (CONTENT_WIDTH - 16) / 3;
  kpis.forEach((kpi, idx) => {
    const x = MARGIN + idx * (kpiWidth + 8);
    page.drawRectangle({
      x,
      y: y - 42,
      width: kpiWidth,
      height: 44,
      color: colors.slate50,
      borderColor: colors.slate200,
      borderWidth: 0.75,
    });
    page.drawText(kpi.label, {
      x: x + 8,
      y: y - 15,
      size: 8,
      font: fontRegular,
      color: colors.slate600,
    });
    page.drawText(truncateToFit(kpi.value, fontBold, 10.5, kpiWidth - 16), {
      x: x + 8,
      y: y - 32,
      size: 10.5,
      font: fontBold,
      color: colors.slate900,
    });
  });
  y -= 58;

  // Section 1: Optimal Settlement Plan
  drawSectionHeading("Optimal Settlement Plan (Minimum Transfers)");
  if (analysis.simplifiedTransfers.length === 0) {
    ensureSpace(24);
    page.drawRectangle({
      x: MARGIN,
      y: y - 18,
      width: CONTENT_WIDTH,
      height: 24,
      color: colors.emeraldBg,
    });
    page.drawText("Everyone is all settled up. No transfers needed.", {
      x: MARGIN + 10,
      y: y - 10,
      size: 9.5,
      font: fontBold,
      color: colors.emerald,
    });
    y -= 28;
  } else {
    for (const t of analysis.simplifiedTransfers) {
      ensureSpace(20);
      page.drawText(
        truncateToFit(`${t.fromName}  ->  ${t.toName}`, fontRegular, 9.5, CONTENT_WIDTH - 110),
        {
          x: MARGIN + 4,
          y,
          size: 9.5,
          font: fontRegular,
          color: colors.slate900,
        },
      );
      const amt = formatPdfMoney(t.amountCents, data.currency);
      const amtW = fontBold.widthOfTextAtSize(amt, 9.5);
      page.drawText(amt, {
        x: PAGE_WIDTH - MARGIN - amtW - 4,
        y,
        size: 9.5,
        font: fontBold,
        color: colors.emerald,
      });
      y -= 16;
    }
  }

  // Section 2: Member Balances
  drawSectionHeading("Member Net Balances");
  ensureSpace(20);
  page.drawText("Member", { x: MARGIN, y, size: 8.5, font: fontBold, color: colors.slate600 });
  page.drawText("Paid", { x: MARGIN + 190, y, size: 8.5, font: fontBold, color: colors.slate600 });
  page.drawText("Share", { x: MARGIN + 275, y, size: 8.5, font: fontBold, color: colors.slate600 });
  page.drawText("Net Position", {
    x: MARGIN + 365,
    y,
    size: 8.5,
    font: fontBold,
    color: colors.slate600,
  });
  y -= 14;

  for (const m of analysis.memberBalances) {
    ensureSpace(18);
    page.drawText(truncateToFit(m.displayName, fontRegular, 9, 175), {
      x: MARGIN,
      y,
      size: 9,
      font: fontRegular,
      color: colors.slate900,
    });
    page.drawText(formatPdfMoney(m.paidCents, data.currency), {
      x: MARGIN + 190,
      y,
      size: 9,
      font: fontRegular,
      color: colors.slate600,
    });
    page.drawText(formatPdfMoney(m.owedCents, data.currency), {
      x: MARGIN + 275,
      y,
      size: 9,
      font: fontRegular,
      color: colors.slate600,
    });
    const statusLabel =
      m.netCents > 0
        ? `Owed ${formatPdfMoney(m.netCents, data.currency)}`
        : m.netCents < 0
          ? `Owes ${formatPdfMoney(-m.netCents, data.currency)}`
          : "Settled";
    page.drawText(statusLabel, {
      x: MARGIN + 365,
      y,
      size: 9,
      font: fontBold,
      color: m.netCents > 0 ? colors.emerald : m.netCents < 0 ? colors.rose : colors.slate600,
    });
    y -= 15;
  }

  // Section 3: Spending by Category
  drawSectionHeading("Spending Breakdown by Category");
  if (analysis.categoryBreakdown.length === 0) {
    ensureSpace(16);
    page.drawText("No expenses recorded yet.", {
      x: MARGIN,
      y,
      size: 9,
      font: fontRegular,
      color: colors.slate600,
    });
    y -= 16;
  } else {
    const barAreaWidth = 180;
    for (const cat of analysis.categoryBreakdown) {
      ensureSpace(18);
      page.drawText(truncateToFit(cat.label, fontRegular, 9, 145), {
        x: MARGIN,
        y,
        size: 9,
        font: fontRegular,
        color: colors.slate900,
      });
      page.drawRectangle({
        x: MARGIN + 155,
        y: y - 1,
        width: barAreaWidth,
        height: 8,
        color: colors.slate200,
      });
      const fillWidth = Math.max(2, (cat.percentage / 100) * barAreaWidth);
      page.drawRectangle({
        x: MARGIN + 155,
        y: y - 1,
        width: fillWidth,
        height: 8,
        color: colors.indigo,
      });
      const label = `${formatPdfMoney(cat.amountCents, data.currency)} (${cat.percentage}%)`;
      page.drawText(label, {
        x: MARGIN + 345,
        y,
        size: 8.5,
        font: fontBold,
        color: colors.slate900,
      });
      y -= 16;
    }
  }

  // Section 4: Itemized Expenses
  drawSectionHeading("Itemized Expenses");
  ensureSpace(20);
  page.drawText("Date", { x: MARGIN, y, size: 8.5, font: fontBold, color: colors.slate600 });
  page.drawText("Description", { x: MARGIN + 72, y, size: 8.5, font: fontBold, color: colors.slate600 });
  page.drawText("Paid By", { x: MARGIN + 275, y, size: 8.5, font: fontBold, color: colors.slate600 });
  page.drawText("Split", { x: MARGIN + 375, y, size: 8.5, font: fontBold, color: colors.slate600 });
  page.drawText("Amount", { x: MARGIN + 435, y, size: 8.5, font: fontBold, color: colors.slate600 });
  y -= 14;

  if (data.expenses.length === 0) {
    ensureSpace(16);
    page.drawText("No expenses logged.", {
      x: MARGIN,
      y,
      size: 9,
      font: fontRegular,
      color: colors.slate600,
    });
    y -= 16;
  } else {
    for (const exp of data.expenses) {
      ensureSpace(16);
      const dateStr =
        exp.incurredAt instanceof Date
          ? exp.incurredAt.toISOString().slice(0, 10)
          : String(exp.incurredAt).slice(0, 10);
      page.drawText(dateStr, { x: MARGIN, y, size: 8.5, font: fontRegular, color: colors.slate600 });
      page.drawText(truncateToFit(exp.description, fontRegular, 8.5, 195), {
        x: MARGIN + 72,
        y,
        size: 8.5,
        font: fontRegular,
        color: colors.slate900,
      });
      page.drawText(truncateToFit(exp.paidByName, fontRegular, 8.5, 92), {
        x: MARGIN + 275,
        y,
        size: 8.5,
        font: fontRegular,
        color: colors.slate600,
      });
      page.drawText(exp.splitType, {
        x: MARGIN + 375,
        y,
        size: 8,
        font: fontRegular,
        color: colors.slate600,
      });
      page.drawText(formatPdfMoney(exp.amountCents, data.currency), {
        x: MARGIN + 435,
        y,
        size: 8.5,
        font: fontBold,
        color: colors.slate900,
      });
      y -= 14;
    }
  }

  // Footer page numbering
  const totalPages = pdfDoc.getPageCount();
  for (let i = 0; i < totalPages; i += 1) {
    const p = pdfDoc.getPage(i);
    p.drawText(`Page ${i + 1} of ${totalPages}`, {
      x: PAGE_WIDTH - MARGIN - 55,
      y: 22,
      size: 8,
      font: fontRegular,
      color: colors.slate400,
    });
  }

  return pdfDoc.save();
}
