import { z } from "zod";
import { EXPENSE_CATEGORIES, SUPPORTED_CURRENCIES } from "./accounting";
import { normalizeMobileNumber } from "./auth-helpers";
import { normalizeUpiId } from "./upi";

const currencyCodes = Object.keys(SUPPORTED_CURRENCIES) as [string, ...string[]];
const categoryKeys = Object.keys(EXPENSE_CATEGORIES) as [string, ...string[]];

const optionalUpiFieldSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .or(z.literal(""))
  .transform((val, ctx) => {
    try {
      return normalizeUpiId(val);
    } catch (err) {
      ctx.addIssue({
        code: "custom",
        message: (err as Error).message,
      });
      return z.NEVER;
    }
  });

const optionalReceiptDataUrlSchema = z
  .string()
  .trim()
  .max(550_000, "Receipt image is too large (max ~400KB after compression).")
  .refine(
    (val) => /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(val),
    "Receipt attachment must be a valid PNG, JPEG, or WebP image.",
  )
  .optional()
  .nullable()
  .or(z.literal(""))
  .transform((val) => (val && val.length > 0 ? val : null));

const optionalMobileFieldSchema = z
  .string()
  .trim()
  .optional()
  .or(z.literal(""))
  .transform((val, ctx) => {
    const cleaned = (val ?? "").trim();
    if (!cleaned) return null;
    try {
      return normalizeMobileNumber(cleaned);
    } catch (err) {
      ctx.addIssue({
        code: "custom",
        message: (err as Error).message,
      });
      return z.NEVER;
    }
  });

export const registerRequestOtpSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(60),
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    mobileNumber: optionalMobileFieldSchema,
    password: z
      .string()
      .min(6, "Password must be at least 6 characters")
      .max(128),
    confirmPassword: z.string().optional(),
    verifyWithOtp: z.boolean().optional(),
    channel: z.enum(["EMAIL", "SMS"]).optional().default("EMAIL"),
  })
  .superRefine((data, ctx) => {
    if (
      data.confirmPassword !== undefined &&
      data.password !== data.confirmPassword
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Passwords do not match.",
        path: ["confirmPassword"],
      });
    }
    if (data.verifyWithOtp && data.channel === "SMS" && !data.mobileNumber) {
      ctx.addIssue({
        code: "custom",
        message: "Enter a mobile number to receive SMS OTP verification.",
        path: ["mobileNumber"],
      });
    }
  });

export const registerSchema = registerRequestOtpSchema;

export const otpVerifyChallengeSchema = z.object({
  challengeId: z.string().trim().min(1, "Verification session is missing."),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});

export const resendOtpSchema = z.object({
  challengeId: z.string().trim().min(1, "Verification session is missing."),
});

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(3, "Enter your email or mobile number").optional(),
    email: z.string().trim().optional(),
    password: z.string().min(1, "Password is required").max(128),
  })
  .transform((data, ctx) => {
    const id = (data.identifier || data.email || "").trim();
    if (!id) {
      ctx.addIssue({
        code: "custom",
        message: "Enter your email address or mobile number.",
        path: ["identifier"],
      });
      return z.NEVER;
    }
    return { identifier: id, password: data.password };
  });

export const loginOtpRequestSchema = z.object({
  identifier: z.string().trim().min(3, "Enter your email or mobile number"),
  channel: z.enum(["EMAIL", "SMS"]).optional(),
});

export const forgotPasswordOtpRequestSchema = z
  .object({
    identifier: z.string().trim().min(3).optional(),
    email: z.string().trim().optional(),
    channel: z.enum(["EMAIL", "SMS"]).optional(),
    useOtp: z.boolean().optional(),
  })
  .transform((data, ctx) => {
    const id = (data.identifier || data.email || "").trim();
    if (!id) {
      ctx.addIssue({
        code: "custom",
        message: "Enter your registered email address or mobile number.",
        path: ["identifier"],
      });
      return z.NEVER;
    }
    return {
      identifier: id,
      channel: data.channel,
      useOtp: data.useOtp,
    };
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
  budget: z.string().trim().optional().nullable().or(z.literal("")),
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
  budget: z.string().trim().optional().nullable().or(z.literal("")),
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
  upiId: optionalUpiFieldSchema,
});

export const updateMemberUpiSchema = z.object({
  upiId: optionalUpiFieldSchema,
});

export const expenseInputSchema = z.object({
  description: z.string().trim().min(1, "Description is required").max(140),
  category: z.enum(categoryKeys),
  amount: z.string().trim().min(1, "Amount is required"),
  paidByMemberId: z.string().min(1, "Payer is required"),
  splitType: z.enum(["EQUAL", "EXACT", "PERCENT"]),
  incurredAt: z.string().optional(),
  originalCurrency: z.enum(currencyCodes).optional().nullable(),
  originalAmount: z.string().trim().optional().nullable(),
  fxRate: z.string().trim().optional().nullable(),
  receiptDataUrl: optionalReceiptDataUrlSchema,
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

export const recurringRuleInputSchema = z.object({
  description: z.string().trim().min(2, "Description is required").max(140),
  category: z.enum(categoryKeys).default("UTILITIES"),
  amount: z.string().trim().min(1, "Amount is required"),
  paidByMemberId: z.string().min(1, "Payer is required"),
  frequency: z.enum(["WEEKLY", "MONTHLY"]).default("MONTHLY"),
  nextDueAt: z.string().optional(),
});

export const adminUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export const bulkAdminActionSchema = z.object({
  action: z.enum(["SUSPEND", "REACTIVATE", "DELETE"]),
  userIds: z.array(z.string().trim().min(1)).min(1, "Select at least one user.").max(100),
});

export const activityCommentSchema = z.object({
  body: z.string().trim().min(1, "Comment cannot be empty.").max(600),
  expenseId: z.string().trim().optional().nullable(),
});

export const csvImportSchema = z.object({
  csvText: z.string().trim().min(3, "CSV data is required.").max(150_000),
  defaultPaidByMemberId: z.string().trim().min(1, "Default payer is required."),
});

export const profileUpdateSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters.").max(60).optional(),
    upiId: optionalUpiFieldSchema,
    notifyOnExpense: z.boolean().optional(),
    notifyOnEmail: z.boolean().optional(),
    currentPassword: z.string().optional(),
    newPassword: z.string().min(6, "New password must be at least 6 characters.").max(128).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword && !data.currentPassword) {
      ctx.addIssue({
        code: "custom",
        message: "Enter your current password to set a new password.",
        path: ["currentPassword"],
      });
    }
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
