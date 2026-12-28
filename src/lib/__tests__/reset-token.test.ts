import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  issueSignedResetToken,
  parseAndVerifySignedResetToken,
} from "../reset-token";

const origSecret = process.env.AUTH_SECRET;
const origDb = process.env.DATABASE_URL;

afterEach(() => {
  if (origSecret === undefined) delete process.env.AUTH_SECRET;
  else process.env.AUTH_SECRET = origSecret;
  if (origDb === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = origDb;
});

describe("signed password reset tokens", () => {
  it("issues an HMAC-signed token bound to challengeId and verifies it cleanly", () => {
    process.env.AUTH_SECRET = "unit-test-auth-secret-minimum-32-chars!!";
    const issued = issueSignedResetToken("chk_123456");

    expect(issued.token.split(".")).toHaveLength(3);
    expect(issued.expiresAt.getTime()).toBeGreaterThan(Date.now());

    const parsed = parseAndVerifySignedResetToken(issued.token);
    expect(parsed).toEqual({
      challengeId: "chk_123456",
      tokenHash: issued.tokenHash,
    });
  });

  it("rejects unsigned, forged, or tampered reset tokens", () => {
    process.env.AUTH_SECRET = "unit-test-auth-secret-minimum-32-chars!!";
    const issued = issueSignedResetToken("chk_real");
    const [cid, nonce, sig] = issued.token.split(".");

    expect(parseAndVerifySignedResetToken("plain-unsigned-token-123456")).toBeNull();
    expect(parseAndVerifySignedResetToken(`chk_other.${nonce}.${sig}`)).toBeNull();
    expect(parseAndVerifySignedResetToken(`${cid}.${nonce}.tamperedsig123`)).toBeNull();
    expect(parseAndVerifySignedResetToken("")).toBeNull();
  });

  it("derives deterministic signing key from server database URL when AUTH_SECRET is missing or short", () => {
    process.env.AUTH_SECRET = "short";
    process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/db";

    const issued = issueSignedResetToken("chk_fallback");
    const parsed = parseAndVerifySignedResetToken(issued.token);
    expect(parsed).toEqual({
      challengeId: "chk_fallback",
      tokenHash: issued.tokenHash,
    });
  });
});
