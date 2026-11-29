import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { forgotPasswordSchema } from "@/lib/validation";

const RESET_TTL_MINUTES = 15;

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = forgotPasswordSchema.parse(body);
    const normalizedEmail = data.email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true },
    });

    if (!user) {
      return NextResponse.json(
        {
          error:
            "No account found for this email address. Check for typos or create a new account.",
        },
        { status: 404 },
      );
    }

    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);

    await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({
        where: { userId: user.id, usedAt: null },
      }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      email: user.email,
      resetToken: rawToken,
      expiresInMinutes: RESET_TTL_MINUTES,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
