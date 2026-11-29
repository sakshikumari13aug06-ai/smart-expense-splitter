import { describe, expect, it } from "vitest";
import {
  analyzeGroupLedger,
  computeEqualShares,
  computeExactShares,
  computePercentShares,
  formatCents,
  formatCentsPlain,
  parseCurrencyToCents,
  parsePositiveCurrencyToCents,
  simplifyNetBalances,
} from "../accounting";

describe("Currency parsing and formatting", () => {
  it("parses exact integer cents without IEEE-754 float drift", () => {
    expect(parseCurrencyToCents("19.99")).toBe(1999);
    expect(parseCurrencyToCents("0.10")).toBe(10);
    expect(parseCurrencyToCents("0.20")).toBe(20);
    expect(parseCurrencyToCents("1,250.5")).toBe(125050);
    expect(parseCurrencyToCents("$42")).toBe(4200);
    expect(parseCurrencyToCents("₹1,25,000.50")).toBe(12500050);
    expect(formatCents(12500000, "INR")).toBe("₹1,25,000.00");
    expect(formatCentsPlain(1999)).toBe("19.99");
    expect(formatCentsPlain(-450)).toBe("-4.50");
  });

  it("rejects malformed or non-positive amounts", () => {
    expect(() => parseCurrencyToCents("-10.00")).toThrow();
    expect(() => parseCurrencyToCents("10.999")).toThrow();
    expect(() => parseCurrencyToCents("abc")).toThrow();
    expect(() => parsePositiveCurrencyToCents("0.00")).toThrow();
  });
});

describe("Split allocation strategies", () => {
  it("allocates odd pennies deterministically in equal splits", () => {
    const shares = computeEqualShares(1000, ["m3", "m1", "m2"]);
    expect(shares).toEqual([
      { memberId: "m1", owedCents: 334 },
      { memberId: "m2", owedCents: 333 },
      { memberId: "m3", owedCents: 333 },
    ]);
    const total = shares.reduce((acc, s) => acc + s.owedCents, 0);
    expect(total).toBe(1000);
  });

  it("validates exact splits sum strictly to total", () => {
    const valid = computeExactShares(2500, [
      { memberId: "a", owedCents: 1500 },
      { memberId: "b", owedCents: 1000 },
    ]);
    expect(valid).toHaveLength(2);

    expect(() =>
      computeExactShares(2500, [
        { memberId: "a", owedCents: 1500 },
        { memberId: "b", owedCents: 999 },
      ]),
    ).toThrow();
  });

  it("uses Hamilton largest-remainder method for percentage splits", () => {
    const shares = computePercentShares(1001, [
      { memberId: "a", basisPoints: 3334 },
      { memberId: "b", basisPoints: 3333 },
      { memberId: "c", basisPoints: 3333 },
    ]);
    const total = shares.reduce((acc, s) => acc + s.owedCents, 0);
    expect(total).toBe(1001);
    expect(shares.find((s) => s.memberId === "a")?.owedCents).toBe(334);
  });
});

describe("Greedy net-balance debt simplification", () => {
  it("cancels circular debts completely to zero transfers", () => {
    // A pays 20 for B, B pays 20 for C, C pays 20 for A => net = 0 for all
    const members = [
      { id: "A", displayName: "Alice" },
      { id: "B", displayName: "Bob" },
      { id: "C", displayName: "Charlie" },
    ];
    const expenses = [
      {
        id: "e1",
        paidByMemberId: "A",
        amountCents: 2000,
        category: "FOOD",
        incurredAt: "2026-11-01",
        shares: [{ memberId: "B", owedCents: 2000 }],
      },
      {
        id: "e2",
        paidByMemberId: "B",
        amountCents: 2000,
        category: "FOOD",
        incurredAt: "2026-11-02",
        shares: [{ memberId: "C", owedCents: 2000 }],
      },
      {
        id: "e3",
        paidByMemberId: "C",
        amountCents: 2000,
        category: "FOOD",
        incurredAt: "2026-11-03",
        shares: [{ memberId: "A", owedCents: 2000 }],
      },
    ];

    const analysis = analyzeGroupLedger(members, expenses, []);
    expect(analysis.naiveTransactionCount).toBe(3);
    expect(analysis.simplifiedTransactionCount).toBe(0);
    expect(analysis.transactionsSaved).toBe(3);
    expect(analysis.simplifiedTransfers).toEqual([]);
  });

  it("reduces dense N-person expenses to <= N - 1 transfers and updates after settlement", () => {
    const members = [
      { id: "m1", displayName: "Alex" },
      { id: "m2", displayName: "Bella" },
      { id: "m3", displayName: "Chris" },
      { id: "m4", displayName: "Dana" },
    ];

    // Dense pairwise matrix (all 4 members pay different things)
    const expenses = [
      {
        id: "e1",
        paidByMemberId: "m1",
        amountCents: 12000,
        category: "LODGING",
        incurredAt: "2026-11-10",
        shares: computeEqualShares(12000, ["m1", "m2", "m3", "m4"]),
      },
      {
        id: "e2",
        paidByMemberId: "m2",
        amountCents: 8000,
        category: "GROCERIES",
        incurredAt: "2026-11-11",
        shares: computeEqualShares(8000, ["m1", "m2", "m3", "m4"]),
      },
      {
        id: "e3",
        paidByMemberId: "m3",
        amountCents: 4000,
        category: "FOOD",
        incurredAt: "2026-11-11",
        shares: computeEqualShares(4000, ["m1", "m2", "m3", "m4"]),
      },
    ];

    const analysis = analyzeGroupLedger(members, expenses, []);
    // Fair share is (12000 + 8000 + 4000) / 4 = 6000 each
    // Nets: m1=+6000, m2=+2000, m3=-2000, m4=-6000
    expect(analysis.simplifiedTransactionCount).toBeLessThanOrEqual(members.length - 1);
    expect(analysis.naiveTransactionCount).toBe(6);
    expect(analysis.simplifiedTransactionCount).toBe(2);
    expect(analysis.transactionsSaved).toBe(4);
    expect(analysis.totalOutstandingCents).toBe(8000);

    // Record one settlement from m4 -> m1 for 6000
    const afterSettlement = analyzeGroupLedger(members, expenses, [
      {
        id: "s1",
        fromMemberId: "m4",
        toMemberId: "m1",
        amountCents: 6000,
        settledAt: "2026-11-12",
      },
    ]);
    expect(afterSettlement.simplifiedTransfers).toEqual([
      {
        fromMemberId: "m3",
        fromName: "Chris",
        toMemberId: "m2",
        toName: "Bella",
        amountCents: 2000,
      },
    ]);
    expect(afterSettlement.totalOutstandingCents).toBe(2000);
  });

  it("rejects non-zero-sum net balances", () => {
    expect(() =>
      simplifyNetBalances([
        { memberId: "a", displayName: "A", netCents: 100 },
        { memberId: "b", displayName: "B", netCents: -50 },
      ]),
    ).toThrow(/invariant/i);
  });
});
