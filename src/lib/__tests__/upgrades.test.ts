import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { computeNextRecurringDueDate } from "../recurring";
import { buildUpiPaymentUri, normalizeUpiId } from "../upi";
import { expenseInputSchema, updateMemberUpiSchema } from "../validation";

describe("UPI links & normalization", () => {
  it("normalizes valid VPAs and clears blank/null UPI IDs", () => {
    expect(normalizeUpiId("  Sakshi.Pay@OKAxis  ")).toBe("sakshi.pay@okaxis");
    expect(normalizeUpiId("")).toBeNull();
    expect(() => normalizeUpiId("invalid-upi-handle")).toThrow("valid UPI ID");
    expect(updateMemberUpiSchema.parse({ upiId: null })).toEqual({ upiId: null });
    expect(updateMemberUpiSchema.parse({ upiId: "   " })).toEqual({ upiId: null });
    expect(updateMemberUpiSchema.parse({ upiId: "Rohan@YBL" })).toEqual({
      upiId: "rohan@ybl",
    });
  });

  it("builds a properly formatted NPCI upi://pay deep link", () => {
    const uri = buildUpiPaymentUri({
      upiId: "rohan@ybl",
      payeeName: "Rohan Verma",
      amountCents: 12550,
      note: "Goa Trip",
    });
    expect(uri.startsWith("upi://pay?")).toBe(true);
    const params = new URLSearchParams(uri.split("?")[1]);
    expect(params.get("pa")).toBe("rohan@ybl");
    expect(params.get("am")).toBe("125.50");
    expect(params.get("cu")).toBe("INR");
    expect(params.get("pn")).toBe("Rohan Verma");
  });
});

describe("Recurring schedule computation", () => {
  it("advances weekly and monthly due dates including month-end clamping", () => {
    const jan31 = new Date("2026-01-31T10:00:00.000Z");
    const feb = computeNextRecurringDueDate(jan31, "MONTHLY");
    expect(feb.toISOString().slice(0, 10)).toBe("2026-02-28");

    const weekly = computeNextRecurringDueDate(
      new Date("2026-03-01T10:00:00.000Z"),
      "WEEKLY",
    );
    expect(weekly.toISOString().slice(0, 10)).toBe("2026-03-08");
  });
});

describe("Expense receipt attachment validation", () => {
  it("accepts valid compressed image data URLs and blocks invalid schemes", () => {
    const ok = expenseInputSchema.parse({
      description: "Electricity bill",
      category: "UTILITIES",
      amount: "1450.00",
      paidByMemberId: "mem_1",
      splitType: "EQUAL",
      receiptDataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==",
    });
    expect(ok.receiptDataUrl).toContain("data:image/jpeg;base64,");

    expect(() =>
      expenseInputSchema.parse({
        description: "Test",
        category: "OTHER",
        amount: "100",
        paidByMemberId: "mem_1",
        splitType: "EQUAL",
        receiptDataUrl: "javascript:alert(1)",
      }),
    ).toThrow();
  });
});
