import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { computeEqualShares, computePercentShares } from "./accounting";
import { hashPassword } from "./password";

export const DEMO_USER_EMAIL = "alex@splitwise-demo.dev";
export const DEMO_USER_PASSWORD = "DemoPass123!";

export async function createSampleGroupForUser(
  prisma: PrismaClient,
  owner: { id: string; name: string; email: string },
  inviteToken?: string,
) {
  const tripGroup = await prisma.group.create({
    data: {
      name: "Goa Weekend Villa Trip",
      description: "5-person villa stay, beach dinners, self-drive SUV & watersports",
      currency: "INR",
      inviteToken: inviteToken ?? crypto.randomBytes(6).toString("base64url"),
      createdById: owner.id,
    },
  });

  const [mOwner, mPriya, mRohan, mAnanya, mKabir] = await Promise.all([
    prisma.groupMember.create({
      data: {
        groupId: tripGroup.id,
        userId: owner.id,
        displayName: owner.name,
        email: owner.email.toLowerCase(),
        role: "OWNER",
      },
    }),
    prisma.groupMember.create({
      data: {
        groupId: tripGroup.id,
        displayName: "Priya Nair",
        email: "priya.nair@gmail.com",
        role: "MEMBER",
      },
    }),
    prisma.groupMember.create({
      data: {
        groupId: tripGroup.id,
        displayName: "Rohan Mehta",
        email: "rohan.mehta@gmail.com",
        role: "MEMBER",
      },
    }),
    prisma.groupMember.create({
      data: {
        groupId: tripGroup.id,
        displayName: "Ananya Iyer",
        email: "ananya.iyer@gmail.com",
        role: "MEMBER",
      },
    }),
    prisma.groupMember.create({
      data: {
        groupId: tripGroup.id,
        displayName: "Kabir Verma",
        role: "MEMBER",
      },
    }),
  ]);

  const allTripIds = [mOwner.id, mPriya.id, mRohan.id, mAnanya.id, mKabir.id];

  const tripExpenses: {
    paidByMemberId: string;
    description: string;
    category: string;
    amountCents: number;
    splitType: string;
    incurredAt: Date;
    shares: { memberId: string; owedCents: number; basisPoints?: number }[];
  }[] = [
    {
      paidByMemberId: mOwner.id,
      description: "Candolim Beach Villa (2 nights)",
      category: "LODGING",
      amountCents: 2850000, // ₹28,500.00
      splitType: "EQUAL",
      incurredAt: new Date("2026-11-20T16:00:00Z"),
      shares: computeEqualShares(2850000, allTripIds),
    },
    {
      paidByMemberId: mPriya.id,
      description: "Villa Groceries, Snacks & Breakfast",
      category: "GROCERIES",
      amountCents: 486503, // ₹4,865.03 (tests odd paise remainder!)
      splitType: "EQUAL",
      incurredAt: new Date("2026-11-21T10:30:00Z"),
      shares: computeEqualShares(486503, allTripIds),
    },
    {
      paidByMemberId: mRohan.id,
      description: "Self-Drive SUV Rental + Petrol",
      category: "TRANSPORT",
      amountCents: 724000, // ₹7,240.00
      splitType: "EQUAL",
      incurredAt: new Date("2026-11-21T14:15:00Z"),
      shares: computeEqualShares(724000, allTripIds),
    },
    {
      paidByMemberId: mAnanya.id,
      description: "Baga Beach Shack Seafood & Drinks",
      category: "FOOD",
      amountCents: 545000, // ₹5,450.00
      splitType: "EQUAL",
      incurredAt: new Date("2026-11-21T20:45:00Z"),
      shares: computeEqualShares(545000, allTripIds),
    },
    {
      paidByMemberId: mOwner.id,
      description: "Parasailing & Jet Ski Group Pass",
      category: "ENTERTAINMENT",
      amountCents: 800000, // ₹8,000.00
      splitType: "PERCENT",
      incurredAt: new Date("2026-11-22T11:00:00Z"),
      shares: computePercentShares(800000, [
        { memberId: mOwner.id, basisPoints: 2500 },
        { memberId: mPriya.id, basisPoints: 2500 },
        { memberId: mRohan.id, basisPoints: 2000 },
        { memberId: mAnanya.id, basisPoints: 1500 },
        { memberId: mKabir.id, basisPoints: 1500 },
      ]),
    },
    {
      paidByMemberId: mPriya.id,
      description: "Dabolim Airport Cab & Late Checkout",
      category: "UTILITIES",
      amountCents: 260000, // ₹2,600.00
      splitType: "EXACT",
      incurredAt: new Date("2026-11-23T09:15:00Z"),
      shares: [
        { memberId: mOwner.id, owedCents: 60000 },
        { memberId: mPriya.id, owedCents: 50000 },
        { memberId: mRohan.id, owedCents: 60000 },
        { memberId: mAnanya.id, owedCents: 45000 },
        { memberId: mKabir.id, owedCents: 45000 },
      ],
    },
  ];

  for (const exp of tripExpenses) {
    await prisma.expense.create({
      data: {
        groupId: tripGroup.id,
        paidByMemberId: exp.paidByMemberId,
        createdByUserId: owner.id,
        description: exp.description,
        category: exp.category,
        amountCents: exp.amountCents,
        splitType: exp.splitType,
        incurredAt: exp.incurredAt,
        shares: {
          create: exp.shares.map((s) => ({
            memberId: s.memberId,
            owedCents: s.owedCents,
            basisPoints: s.basisPoints ?? null,
          })),
        },
      },
    });
  }

  await prisma.settlement.create({
    data: {
      groupId: tripGroup.id,
      fromMemberId: mKabir.id,
      toMemberId: mOwner.id,
      amountCents: 350000, // ₹3,500.00
      note: "UPI transfer for villa advance",
      settledAt: new Date("2026-11-24T18:00:00Z"),
      createdByUserId: owner.id,
    },
  });

  return tripGroup;
}

export async function ensureDemoData(prisma: PrismaClient) {
  const existingAlex = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    include: {
      memberships: { select: { id: true } },
    },
  });

  if (existingAlex && existingAlex.memberships.length > 0) {
    return existingAlex;
  }

  const demoPasswordHash = await hashPassword(DEMO_USER_PASSWORD);

  const alex = existingAlex
    ? existingAlex
    : await prisma.user.create({
        data: {
          email: DEMO_USER_EMAIL,
          name: "Alex Rivera",
          passwordHash: demoPasswordHash,
        },
      });

  const priyaUser = await prisma.user.upsert({
    where: { email: "priya@splitwise-demo.dev" },
    update: {},
    create: {
      email: "priya@splitwise-demo.dev",
      name: "Priya Nair",
      passwordHash: demoPasswordHash,
    },
  });

  const tripGroup = await createSampleGroupForUser(prisma, alex, "goa-villa-2026");

  // Link Priya's demo user record to Priya Nair member in the trip group
  const priyaMember = await prisma.groupMember.findFirst({
    where: { groupId: tripGroup.id, displayName: "Priya Nair" },
  });
  if (priyaMember) {
    await prisma.groupMember.update({
      where: { id: priyaMember.id },
      data: { userId: priyaUser.id, email: priyaUser.email },
    });
  }

  // Group 2: Indiranagar Flat 4B Bills (Roommates in INR)
  const aptGroup = await prisma.group.create({
    data: {
      name: "Indiranagar Flat 4B Bills",
      description: "Monthly apartment utilities, ACT Fibernet & household supplies",
      currency: "INR",
      inviteToken: "flat-4b-bills",
      createdById: alex.id,
    },
  });

  const [rAlex, rRohan, rTaylor] = await Promise.all([
    prisma.groupMember.create({
      data: {
        groupId: aptGroup.id,
        userId: alex.id,
        displayName: "Alex Rivera",
        email: alex.email,
        role: "OWNER",
      },
    }),
    prisma.groupMember.create({
      data: {
        groupId: aptGroup.id,
        displayName: "Rohan Mehta",
        email: "rohan.mehta@gmail.com",
        role: "MEMBER",
      },
    }),
    prisma.groupMember.create({
      data: {
        groupId: aptGroup.id,
        displayName: "Sidharth Nair",
        email: "sid.nair@gmail.com",
        role: "MEMBER",
      },
    }),
  ]);

  const aptMembers = [rAlex.id, rRohan.id, rTaylor.id];

  const aptExpenses = [
    {
      paidByMemberId: rAlex.id,
      description: "ACT Fibernet 1 Gbps Broadband",
      category: "UTILITIES",
      amountCents: 149900, // ₹1,499.00
      splitType: "EQUAL",
      incurredAt: new Date("2026-11-05T12:00:00Z"),
      shares: computeEqualShares(149900, aptMembers),
    },
    {
      paidByMemberId: rRohan.id,
      description: "BESCOM Electricity & Water Bill",
      category: "UTILITIES",
      amountCents: 342000, // ₹3,420.00
      splitType: "EQUAL",
      incurredAt: new Date("2026-11-14T12:00:00Z"),
      shares: computeEqualShares(342000, aptMembers),
    },
    {
      paidByMemberId: rTaylor.id,
      description: "BigBasket Household & Kitchen Essentials",
      category: "GROCERIES",
      amountCents: 285000, // ₹2,850.00
      splitType: "EQUAL",
      incurredAt: new Date("2026-11-18T12:00:00Z"),
      shares: computeEqualShares(285000, aptMembers),
    },
  ];

  for (const exp of aptExpenses) {
    await prisma.expense.create({
      data: {
        groupId: aptGroup.id,
        paidByMemberId: exp.paidByMemberId,
        createdByUserId: alex.id,
        description: exp.description,
        category: exp.category,
        amountCents: exp.amountCents,
        splitType: exp.splitType,
        incurredAt: exp.incurredAt,
        shares: {
          create: exp.shares.map((s) => ({
            memberId: s.memberId,
            owedCents: s.owedCents,
          })),
        },
      },
    });
  }

  return alex;
}
