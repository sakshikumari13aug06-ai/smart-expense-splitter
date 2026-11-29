import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { escapeCsvCell, generateGroupCsv, generateGroupPdf, sanitizePdfText } from "../export";

describe("Formula-safe CSV export", () => {
  it("neutralizes spreadsheet formula injection prefixes (CWE-1236)", () => {
    expect(escapeCsvCell("=cmd|' /C calc'!A0")).toBe(`"'=cmd|' /C calc'!A0"`);
    expect(escapeCsvCell("+1+1")).toBe(`"'+1+1"`);
    expect(escapeCsvCell("-2+3")).toBe(`"'-2+3"`);
    expect(escapeCsvCell("@SUM(A1:A5)")).toBe(`"'@SUM(A1:A5)"`);
    expect(escapeCsvCell("  =HYPERLINK(\"http://evil.test\")")).toBe(
      `"'  =HYPERLINK(""http://evil.test"")"`,
    );
    expect(escapeCsvCell("\t=1+1")).toBe(`"'\t=1+1"`);
    expect(escapeCsvCell("Normal Dinner")).toBe("Normal Dinner");
    expect(escapeCsvCell('Dinner, "Downtown"')).toBe('"Dinner, ""Downtown"""');
  });

  it("produces complete structured CSV sections", () => {
    const csv = generateGroupCsv({
      groupName: "=TestGroup",
      currency: "USD",
      generatedAt: new Date("2026-11-29T12:00:00Z"),
      members: [
        { id: "m1", displayName: "Alex" },
        { id: "m2", displayName: "+EvilName" },
      ],
      expenses: [
        {
          id: "e1",
          paidByMemberId: "m1",
          paidByName: "Alex",
          description: "Cabin groceries",
          category: "GROCERIES",
          amountCents: 5000,
          splitType: "EQUAL",
          incurredAt: new Date("2026-11-28T00:00:00Z"),
          shares: [
            { memberId: "m1", owedCents: 2500 },
            { memberId: "m2", owedCents: 2500 },
          ],
          shareSummary: "Alex: 25.00, +EvilName: 25.00",
        },
      ],
      settlements: [],
    });

    expect(csv).toContain(`Group,"'=TestGroup"`);
    expect(csv).toContain(`"'+EvilName"`);
    expect(csv).toContain("Optimal Settlement Plan");
    expect(csv).toContain("Itemized Expenses");
  });
});

describe("PDF summary export", () => {
  it("sanitizes non-WinAnsi glyphs safely", () => {
    expect(sanitizePdfText("₹1,500 — Dinner 🎉")).toBe("INR 1,500 - Dinner");
  });

  it("generates a valid multi-page PDF document even with long expense lists and INR currency", async () => {
    const expenses = Array.from({ length: 45 }, (_, idx) => ({
      id: `e-${idx}`,
      paidByMemberId: idx % 2 === 0 ? "m1" : "m2",
      paidByName: idx % 2 === 0 ? "Alex" : "Priya",
      description: `Trip expense #${idx + 1} — Café & Snacks 🍕`,
      category: idx % 2 === 0 ? "FOOD" : "TRANSPORT",
      amountCents: 1500 + idx * 100,
      splitType: "EQUAL",
      incurredAt: new Date("2026-11-28T00:00:00Z"),
      shares: [
        { memberId: "m1", owedCents: Math.floor((1500 + idx * 100) / 2) + ((1500 + idx * 100) % 2) },
        { memberId: "m2", owedCents: Math.floor((1500 + idx * 100) / 2) },
      ],
      shareSummary: "Equal split",
    }));

    const pdfBytes = await generateGroupPdf({
      groupName: "Goa Weekend Trip 🌴",
      currency: "INR",
      generatedAt: new Date("2026-11-29T12:00:00Z"),
      members: [
        { id: "m1", displayName: "Alex" },
        { id: "m2", displayName: "Priya" },
      ],
      expenses,
      settlements: [],
    });

    expect(pdfBytes.byteLength).toBeGreaterThan(1000);
    const parsed = await PDFDocument.load(pdfBytes);
    expect(parsed.getPageCount()).toBeGreaterThan(1);
  });
});
