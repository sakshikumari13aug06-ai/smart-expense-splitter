import { z } from "zod";
import { EXPENSE_CATEGORIES, SUPPORTED_CURRENCIES } from "./accounting";

const currencyCodes = Object.keys(SUPPORTED_CURRENCIES) as [string, ...string[]];
const categoryKeys = Object.keys(EXPENSE_CATEGORIES) as [string, ...string[]];

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(60),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required").max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, "Invalid or missing reset token."),
    password: z
      .string()
      .min(6, "Password must be at least 6 characters")
      .max(128),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const createGroupSchema = z.object({
  name: z.string().trim().min(2, "Group name must be at least 2 characters").max(80),
  description: z.string().trim().max(240).optional().nullable(),
  currency: z.enum(currencyCodes).default("INR"),
  initialMembers: z
    .array(
      z.object({
        displayName: z.string().trim().min(1).max(60),
        email: z
          .string()
          .trim()
          .toLowerCase()
          .email()
          .optional()
          .or(z.literal("")),
      }),
    )
    .max(25)
    .optional(),
});

export const updateGroupSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(240).optional().nullable(),
  currency: z.enum(currencyCodes).optional(),
  regenerateInvite: z.boolean().optional(),
});

export const addMemberSchema = z.object({
  displayName: z.string().trim().min(1, "Display name is required").max(60),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email")
    .optional()
    .or(z.literal("")),
});

export const expenseInputSchema = z.object({
  description: z.string().trim().min(1, "Description is required").max(140),
  category: z.enum(categoryKeys),
  amount: z.string().trim().min(1, "Amount is required"),
  paidByMemberId: z.string().min(1, "Payer is required"),
  splitType: z.enum(["EQUAL", "EXACT", "PERCENT"]),
  incurredAt: z.string().optional(),
  participantIds: z.array(z.string().min(1)).optional(),
  exactShares: z
    .array(
      z.object({
        memberId: z.string().min(1),
        amount: z.string().trim(),
      }),
    )
    .optional(),
  percentShares: z
    .array(
      z.object({
        memberId: z.string().min(1),
        percent: z.number().min(0).max(100),
      }),
    )
    .optional(),
});

export const settlementInputSchema = z.object({
  fromMemberId: z.string().min(1, "Payer is required"),
  toMemberId: z.string().min(1, "Recipient is required"),
  amount: z.string().trim().min(1, "Amount is required"),
  note: z.string().trim().max(180).optional().nullable(),
  settledAt: z.string().optional(),
});

export const joinGroupSchema = z.object({
  inviteToken: z.string().trim().min(4, "Invite token is required").max(64),
  claimMemberId: z.string().optional(),
});
