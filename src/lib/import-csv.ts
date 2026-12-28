import { EXPENSE_CATEGORIES, parsePositiveCurrencyToCents, type ExpenseCategory } from "./accounting";

export interface ParsedCsvExpenseRow {
  description: string;
  amount: string;
  category: ExpenseCategory;
  incurredAt: string;
  paidByName?: string;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeCategory(raw: string | undefined): ExpenseCategory {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper in EXPENSE_CATEGORIES) return upper as ExpenseCategory;
  if (upper.includes("FOOD") || upper.includes("DIN") || upper.includes("REST")) return "FOOD";
  if (upper.includes("GROC")) return "GROCERIES";
  if (upper.includes("RENT") || upper.includes("LODG") || upper.includes("HOTEL")) return "LODGING";
  if (upper.includes("TRANS") || upper.includes("CAB") || upper.includes("UBER") || upper.includes("FUEL")) return "TRANSPORT";
  if (upper.includes("UTIL") || upper.includes("WIFI") || upper.includes("ELEC") || upper.includes("BILL")) return "UTILITIES";
  if (upper.includes("FUN") || upper.includes("ENT") || upper.includes("MOVIE")) return "ENTERTAINMENT";
  return "OTHER";
}

function normalizeIsoDate(raw: string | undefined): string {
  const cleaned = (raw ?? "").trim();
  if (!cleaned) return new Date().toISOString();
  const parsed = new Date(cleaned);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

/**
 * Parses a CSV expense import with flexible column headers
 * (date, description/title, category, amount, paid_by/payer).
 */
export function parseExpenseImportCsv(csvText: string): ParsedCsvExpenseRow[] {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    throw new Error("CSV input is empty.");
  }

  const firstCells = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const hasHeader = firstCells.some(
    (c) =>
      c.includes("desc") ||
      c.includes("title") ||
      c.includes("amount") ||
      c.includes("date"),
  );

  const dataLines = hasHeader ? lines.slice(1) : lines;
  if (dataLines.length === 0) {
    throw new Error("No expense rows found below the CSV header.");
  }
  if (dataLines.length > 100) {
    throw new Error("Import limit is 100 expenses per upload.");
  }

  const descIdx = hasHeader
    ? Math.max(
        firstCells.findIndex((h) => h.includes("desc") || h.includes("title") || h.includes("item")),
        0,
      )
    : 1;
  const amountIdx = hasHeader
    ? firstCells.findIndex((h) => h.includes("amount") || h.includes("price") || h.includes("total"))
    : 2;
  const catIdx = hasHeader
    ? firstCells.findIndex((h) => h.includes("cat"))
    : 3;
  const dateIdx = hasHeader
    ? firstCells.findIndex((h) => h.includes("date") || h.includes("time"))
    : 0;
  const payerIdx = hasHeader
    ? firstCells.findIndex((h) => h.includes("paid") || h.includes("payer") || h.includes("member"))
    : 4;

  const resolvedAmountIdx = amountIdx >= 0 ? amountIdx : Math.min(2, (hasHeader ? firstCells.length : 3) - 1);

  const rows: ParsedCsvExpenseRow[] = [];
  for (let i = 0; i < dataLines.length; i++) {
    const cells = splitCsvLine(dataLines[i]);
    const description = (cells[descIdx] ?? "").trim();
    const rawAmount = (cells[resolvedAmountIdx] ?? "").trim();

    if (!description) {
      throw new Error(`Row ${i + 1}: missing expense description.`);
    }
    try {
      parsePositiveCurrencyToCents(rawAmount);
    } catch {
      throw new Error(`Row ${i + 1}: invalid amount "${rawAmount}".`);
    }

    rows.push({
      description: description.slice(0, 140),
      amount: rawAmount.replace(/,/g, "").replace(/^(?:₹|\$|€|£|INR\s*|Rs\.?\s*)/i, ""),
      category: normalizeCategory(catIdx >= 0 ? cells[catIdx] : undefined),
      incurredAt: normalizeIsoDate(dateIdx >= 0 ? cells[dateIdx] : undefined),
      paidByName: payerIdx >= 0 && cells[payerIdx] ? cells[payerIdx] : undefined,
    });
  }

  return rows;
}
