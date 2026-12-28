import "server-only";
import crypto from "node:crypto";
import { DomainError } from "./groups";

export const RESET_TOKEN_TTL_MINUTES = 10;

function cleanSecret(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function getResetSigningSecret(): string {
  for (const key of ["AUTH_SECRET", "SESSION_SECRET", "NEXTAUTH_SECRET"] as const) {
    const val = cleanSecret(process.env[key]);
    if (val.length >= 16) {
      return val;
    }
  }

  // Fallback: derive a deterministic runtime key from configured server secrets so
  // password reset verification never crashes if AUTH_SECRET wasn't explicitly set.
  const fallbackEntropy = [
    cleanSecret(process.env.DATABASE_URL),
    cleanSecret(process.env.POSTGRES_PRISMA_URL),
    cleanSecret(process.env.RESEND_API_KEY),
    cleanSecret(process.env.SMTP_PASS),
  ]
    .filter((v) => v.length > 0)
    .join("|");

  if (fallbackEntropy.length > 0) {
    return crypto
      .createHmac("sha256", "settleflow-reset-token-key-v1")
      .update(fallbackEntropy)
      .digest("hex");
  }

  throw new DomainError(
    "Server configuration error: AUTH_SECRET (min 16 characters) is required for password reset verification.",
    500,
  );
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function signPayload(payload: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
}

export function issueSignedResetToken(challengeId: string): {
  token: string;
  tokenHash: string;
  expiresAt: Date;
} {
  const cleanChallengeId = challengeId.trim();
  if (!cleanChallengeId || cleanChallengeId.includes(".")) {
    throw new DomainError("Invalid OTP challenge identifier for reset token.", 400);
  }

  const secret = getResetSigningSecret();
  const nonce = crypto.randomBytes(24).toString("base64url");
  const payload = `${cleanChallengeId}.${nonce}`;
  const signature = signPayload(payload, secret);
  const token = `${payload}.${signature}`;

  return {
    token,
    tokenHash: hashResetToken(token),
    expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000),
  };
}

export function parseAndVerifySignedResetToken(
  rawToken: string,
): { challengeId: string; tokenHash: string } | null {
  const token = rawToken.trim();
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [challengeId, nonce, providedSig] = parts;
  if (!challengeId || !nonce || !providedSig) return null;

  let secret: string;
  try {
    secret = getResetSigningSecret();
  } catch {
    return null;
  }

  const expectedSig = signPayload(`${challengeId}.${nonce}`, secret);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  return {
    challengeId,
    tokenHash: hashResetToken(token),
  };
}
