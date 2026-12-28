import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { computeItemizedShares } from "../accounting";
import { buildAdminActivityTrend, type AdminUserRecord, type LoginAuditRecord } from "../admin";
import { parseExpenseImportCsv } from "../import-csv";

describe("computeItemizedShares", () => {
  it("allocates items per participant and apportions tax + tip via largest remainder", () => {
    const res = computeItemizedShares({
      items: [
        { name: "Pasta", amountCents: 1000, participantIds: ["m1", "m2"] },
        { name: "Coffee", amountCents: 333, participantIds: ["m1"] },
        { name: "Tiramisu", amountCents: 667, participantIds: ["m2", "m3"] },
      ],
      taxPercent: 18,
      tipCents: 101,
      memberIds: ["m1", "m2", "m3"],
    });

    expect(res.subtotalCents).toBe(2000);
    expect(res.taxCents).toBe(360);
    expect(res.tipCents).toBe(101);
    expect(res.totalCents).toBe(2461);

    const sumShares = res.shares.reduce((acc, s) => acc + s.owedCents, 0);
    expect(sumShares).toBe(res.totalCents);
    // m1 ordered items = 500 + 333 = 833 -> gets largest tax+tip slice
    const byId = Object.fromEntries(res.shares.map((s) => [s.memberId, s.owedCents]));
    expect(byId.m1).toBeGreaterThan(833);
    expect(byId.m2).toBeGreaterThan(500 + 334);
    expect(byId.m3).toBeGreaterThan(333);
  });

  it("handles zero tax/tip cleanly without rounding drift", () => {
    const res = computeItemizedShares({
      items: [{ name: "Room", amountCents: 1000, participantIds: ["m1", "m2", "m3"] }],
      taxPercent: 0,
      tipCents: 0,
      memberIds: ["m1", "m2", "m3"],
    });

    expect(res.totalCents).toBe(1000);
    expect(res.shares.reduce((a, b) => a + b.owedCents, 0)).toBe(1000);
  });

  it("throws if no positive line items exist", () => {
    expect(() =>
      computeItemizedShares({
        items: [{ name: "Free", amountCents: 0, participantIds: ["m1"] }],
        memberIds: ["m1"],
      }),
    ).toThrow(/positive price/i);
  });
});

describe("parseExpenseImportCsv", () => {
  it("parses headered CSV with quoted commas and currency symbols", () => {
    const csv = [
      "date,description,category,amount,paid_by",
      '2026-06-01,"Dinner, Drinks & Dessert",FOOD,"₹1,250.50",Aarav',
      "2026-06-02,Airport Uber,TRANSPORT,640,Meera",
    ].join("\n");

    const rows = parseExpenseImportCsv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      description: "Dinner, Drinks & Dessert",
      category: "FOOD",
      amount: "1250.50",
      paidByName: "Aarav",
    });
    expect(rows[1]).toMatchObject({
      description: "Airport Uber",
      category: "TRANSPORT",
      amount: "640",
      paidByName: "Meera",
    });
  });

  it("rejects empty CSV or rows with invalid amounts", () => {
    expect(() => parseExpenseImportCsv("   ")).toThrow(/empty/i);
    expect(() =>
      parseExpenseImportCsv("date,description,category,amount\n2026-06-01,Snacks,FOOD,abc"),
    ).toThrow(/invalid amount/i);
  });
});

describe("buildAdminActivityTrend", () => {
  it("aggregates signups and logins across the requested trailing window", () => {
    const today = new Date().toISOString().slice(0, 10);
    const users: AdminUserRecord[] = [
      {
        id: "u1",
        name: "One",
        email: "one@example.com",
        mobileNumber: null,
        isActive: true,
        isAdmin: false,
        isDemo: false,
        emailVerifiedAt: null,
        mobileVerifiedAt: null,
        lastLoginAt: null,
        createdAt: `${today}T02:00:00.000Z`,
        updatedAt: `${today}T02:00:00.000Z`,
        counts: {
          memberships: 1,
          createdGroups: 0,
          createdExpenses: 0,
          settlements: 0,
          sessions: 1,
        },
      },
    ];
    const audits: LoginAuditRecord[] = [
      {
        id: "a1",
        userId: "u1",
        userName: "One",
        userEmail: "one@example.com",
        method: "PASSWORD",
        ipAddress: "127.0.0.1",
        userAgent: "vitest",
        createdAt: `${today}T03:00:00.000Z`,
      },
      {
        id: "a2",
        userId: "u1",
        userName: "One",
        userEmail: "one@example.com",
        method: "EMAIL_OTP",
        ipAddress: "127.0.0.1",
        userAgent: "vitest",
        createdAt: "2020-01-01T00:00:00.000Z",
      },
    ];

    const trend = buildAdminActivityTrend(users, audits, 7);
    expect(trend).toHaveLength(7);
    const todayBucket = trend.find((b) => b.dateKey === today);
    expect(todayBucket).toBeDefined();
    expect(todayBucket?.signups).toBe(1);
    expect(todayBucket?.logins).toBe(1);
  });
});
