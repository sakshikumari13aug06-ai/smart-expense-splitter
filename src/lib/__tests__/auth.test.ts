import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { computePasswordStrength, detectEmailTypo } from "../auth-helpers";
import { hashPassword, verifyPassword } from "../password";

describe("bcryptjs password hashing and verification", () => {
  it("hashes with bcryptjs and verifies exact password without altering input", async () => {
    const raw = "  MySecret!99 ";
    const hashed = await hashPassword(raw);
    expect(hashed.startsWith("$2")).toBe(true);
    expect(await verifyPassword(raw, hashed)).toBe(true);
    expect(await verifyPassword(raw.trim(), hashed)).toBe(false);
    expect(await verifyPassword("WrongPassword", hashed)).toBe(false);
  });

  it("supports legacy scrypt hashes for backwards compatibility", async () => {
    const salt = "0123456789abcdef0123456789abcdef";
    const derived = crypto.scryptSync("LegacyPass123", salt, 64).toString("hex");
    const legacyHash = `${salt}:${derived}`;
    expect(await verifyPassword("LegacyPass123", legacyHash)).toBe(true);
    expect(await verifyPassword("WrongPass", legacyHash)).toBe(false);
  });
});

describe("Email typo detection and password strength", () => {
  it("suggests corrections for common domain typos", () => {
    expect(detectEmailTypo("sakshi@gmmail.com")).toBe("sakshi@gmail.com");
    expect(detectEmailTypo("alex@gamil.com")).toBe("alex@gmail.com");
    expect(detectEmailTypo("priya@yaho.com")).toBe("priya@yahoo.com");
    expect(detectEmailTypo("rohan@outlok.com")).toBe("rohan@outlook.com");
    expect(detectEmailTypo("sakshi@gmail.com")).toBeNull();
  });

  it("scores password strength accurately", () => {
    expect(computePasswordStrength("abc").score).toBe(1);
    expect(computePasswordStrength("Abcdef1!").score).toBe(4);
  });
});
