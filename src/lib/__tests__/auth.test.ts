import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  computePasswordStrength,
  detectEmailTypo,
  maskTarget,
  normalizeMobileNumber,
  parseAuthIdentifier,
} from "../auth-helpers";
import { hashPassword, verifyPassword } from "../password";
import { registerSchema } from "../validation";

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

  it("normalizes mobile numbers, identifiers, and masks OTP targets cleanly", () => {
    expect(normalizeMobileNumber("98765 43210")).toBe("+919876543210");
    expect(normalizeMobileNumber("+1 415 555 2671")).toBe("+14155552671");
    expect(() => normalizeMobileNumber("123")).toThrow();

    expect(parseAuthIdentifier("  Sakshi@Gmail.com ")).toEqual({
      type: "EMAIL",
      normalized: "sakshi@gmail.com",
    });
    expect(parseAuthIdentifier("9876543210")).toEqual({
      type: "MOBILE",
      normalized: "+919876543210",
    });
    expect(() => parseAuthIdentifier("notanemail")).toThrow(
      "Enter a valid email address",
    );

    const parsedReg = registerSchema.parse({
      name: "  Aarav Sharma ",
      email: "  AARAV@GMAIL.COM  ",
      mobileNumber: "",
      password: "Password123!",
      confirmPassword: "Password123!",
    });
    expect(parsedReg.email).toBe("aarav@gmail.com");
    expect(parsedReg.mobileNumber).toBeNull();
    expect(parsedReg.verifyWithOtp).toBe(false);

    expect(maskTarget("EMAIL", "sakshi@gmail.com")).toBe("sa***@gmail.com");
    expect(maskTarget("SMS", "+919876543210")).toBe("+91******3210");
  });
});
