import "server-only";
import { prisma } from "./prisma";

let postgresSyncPromise: Promise<void> | null = null;

function isPostgresRuntime(): boolean {
  const url =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL ||
    "";
  return url.startsWith("postgresql://") || url.startsWith("postgres://");
}

function isMissingSchemaError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return code === "P2021" || code === "P2022";
}

async function runIdempotentPostgresAuthDdl(): Promise<void> {
  const statements = [
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "mobileNumber" TEXT`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3)`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "mobileVerifiedAt" TIMESTAMP(3)`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "upiId" TEXT`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "notifyOnExpense" BOOLEAN NOT NULL DEFAULT true`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "notifyOnEmail" BOOLEAN NOT NULL DEFAULT true`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMP(3)`,
    `ALTER TABLE "Group" ADD COLUMN IF NOT EXISTS "budgetCents" INTEGER`,
    `ALTER TABLE "GroupMember" ADD COLUMN IF NOT EXISTS "upiId" TEXT`,
    `ALTER TABLE "Expense" ADD COLUMN IF NOT EXISTS "originalCurrency" TEXT`,
    `ALTER TABLE "Expense" ADD COLUMN IF NOT EXISTS "originalAmountCents" INTEGER`,
    `ALTER TABLE "Expense" ADD COLUMN IF NOT EXISTS "fxRateScale" INTEGER`,
    `ALTER TABLE "Expense" ADD COLUMN IF NOT EXISTS "receiptDataUrl" TEXT`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "User_mobileNumber_key" ON "User"("mobileNumber")`,
    `CREATE TABLE IF NOT EXISTS "UserSession" (
      "id" TEXT NOT NULL,
      "userId" TEXT NOT NULL,
      "tokenHash" TEXT NOT NULL,
      "expiresAt" TIMESTAMP(3) NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "UserSession_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "UserSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "UserSession_tokenHash_key" ON "UserSession"("tokenHash")`,
    `CREATE INDEX IF NOT EXISTS "UserSession_userId_idx" ON "UserSession"("userId")`,
    `CREATE INDEX IF NOT EXISTS "UserSession_expiresAt_idx" ON "UserSession"("expiresAt")`,
    `CREATE TABLE IF NOT EXISTS "PasswordResetToken" (
      "id" TEXT NOT NULL,
      "userId" TEXT NOT NULL,
      "tokenHash" TEXT NOT NULL,
      "expiresAt" TIMESTAMP(3) NOT NULL,
      "usedAt" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash")`,
    `CREATE INDEX IF NOT EXISTS "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId")`,
    `CREATE TABLE IF NOT EXISTS "OtpChallenge" (
      "id" TEXT NOT NULL,
      "purpose" TEXT NOT NULL,
      "channel" TEXT NOT NULL,
      "target" TEXT NOT NULL,
      "userId" TEXT,
      "otpHash" TEXT NOT NULL,
      "pendingPayloadJson" TEXT,
      "attempts" INTEGER NOT NULL DEFAULT 0,
      "maxAttempts" INTEGER NOT NULL DEFAULT 5,
      "expiresAt" TIMESTAMP(3) NOT NULL,
      "consumedAt" TIMESTAMP(3),
      "lastSentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "OtpChallenge_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "OtpChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS "OtpChallenge_target_purpose_createdAt_idx" ON "OtpChallenge"("target", "purpose", "createdAt")`,
    `CREATE INDEX IF NOT EXISTS "OtpChallenge_expiresAt_idx" ON "OtpChallenge"("expiresAt")`,
    `CREATE TABLE IF NOT EXISTS "OtpRateLimit" (
      "id" TEXT NOT NULL,
      "key" TEXT NOT NULL,
      "count" INTEGER NOT NULL DEFAULT 0,
      "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "OtpRateLimit_pkey" PRIMARY KEY ("id")
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "OtpRateLimit_key_key" ON "OtpRateLimit"("key")`,
    `CREATE TABLE IF NOT EXISTS "UserNotification" (
      "id" TEXT NOT NULL,
      "userId" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "message" TEXT NOT NULL,
      "category" TEXT NOT NULL DEFAULT 'SYSTEM',
      "channel" TEXT NOT NULL DEFAULT 'IN_APP',
      "dispatchedByEmail" TEXT,
      "emailDelivered" BOOLEAN NOT NULL DEFAULT false,
      "readAt" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "UserNotification_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "UserNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS "UserNotification_userId_createdAt_idx" ON "UserNotification"("userId", "createdAt")`,
    `CREATE INDEX IF NOT EXISTS "UserNotification_userId_readAt_idx" ON "UserNotification"("userId", "readAt")`,
    `CREATE TABLE IF NOT EXISTS "LoginAuditEvent" (
      "id" TEXT NOT NULL,
      "userId" TEXT NOT NULL,
      "method" TEXT NOT NULL,
      "ipAddress" TEXT,
      "userAgent" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "LoginAuditEvent_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "LoginAuditEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS "LoginAuditEvent_userId_createdAt_idx" ON "LoginAuditEvent"("userId", "createdAt")`,
    `CREATE INDEX IF NOT EXISTS "LoginAuditEvent_createdAt_idx" ON "LoginAuditEvent"("createdAt")`,
    `CREATE TABLE IF NOT EXISTS "RecurringExpenseRule" (
      "id" TEXT NOT NULL,
      "groupId" TEXT NOT NULL,
      "paidByMemberId" TEXT NOT NULL,
      "createdByUserId" TEXT NOT NULL,
      "description" TEXT NOT NULL,
      "category" TEXT NOT NULL DEFAULT 'UTILITIES',
      "amountCents" INTEGER NOT NULL,
      "frequency" TEXT NOT NULL DEFAULT 'MONTHLY',
      "nextDueAt" TIMESTAMP(3) NOT NULL,
      "isActive" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "RecurringExpenseRule_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "RecurringExpenseRule_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS "RecurringExpenseRule_groupId_nextDueAt_idx" ON "RecurringExpenseRule"("groupId", "nextDueAt")`,
    `CREATE TABLE IF NOT EXISTS "GroupActivityComment" (
      "id" TEXT NOT NULL,
      "groupId" TEXT NOT NULL,
      "expenseId" TEXT,
      "userId" TEXT NOT NULL,
      "authorName" TEXT NOT NULL,
      "kind" TEXT NOT NULL DEFAULT 'COMMENT',
      "body" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "GroupActivityComment_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "GroupActivityComment_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "GroupActivityComment_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT "GroupActivityComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS "GroupActivityComment_groupId_createdAt_idx" ON "GroupActivityComment"("groupId", "createdAt")`,
    `CREATE INDEX IF NOT EXISTS "GroupActivityComment_expenseId_idx" ON "GroupActivityComment"("expenseId")`,
  ];

  for (const sql of statements) {
    await prisma.$executeRawUnsafe(sql);
  }
}

export async function ensurePostgresAuthSchema(): Promise<void> {
  if (!isPostgresRuntime()) return;
  if (!postgresSyncPromise) {
    postgresSyncPromise = runIdempotentPostgresAuthDdl().catch((err) => {
      postgresSyncPromise = null;
      throw err;
    });
  }
  await postgresSyncPromise;
}

/**
 * Automatically adds newly introduced auth/OTP columns & tables on PostgreSQL if a pooled
 * production deploy skipped `prisma db push`, then retries the query once transparently.
 */
export async function withPostgresAuthSchemaSync<T>(
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isPostgresRuntime() && isMissingSchemaError(error)) {
      await ensurePostgresAuthSchema();
      return await operation();
    }
    throw error;
  }
}
