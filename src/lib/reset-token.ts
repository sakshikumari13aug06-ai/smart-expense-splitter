import "server-only";
import crypto from "node:crypto";

export const RESET_TOKEN_TTL_MINUTES = 10;

function getResetSigningSecret(): string {
  const secret = (
    process.env.AUTH_SECRET ||
    process.env.SESSION_SECRET ||
    ""
  ).trim();
  if (secret.length < 16) {
    throw new Error(
      "Server configuration error: AUTH_SECRET (min 16 characters) is required for password reset verification.",
    );
  }
  return secret;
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
    throw new Error("Invalid OTP challenge identifier for reset token.");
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
