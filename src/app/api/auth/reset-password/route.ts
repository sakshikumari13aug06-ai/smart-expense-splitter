import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { resetPasswordSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = resetPasswordSchema.parse(body);

    const tokenHash = crypto
      .createHash("sha256")
      .update(data.token)
      .digest("hex");

    return await withPostgresAuthSchemaSync(async () => {
      const record = await prisma.passwordResetToken.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, expiresAt: true, usedAt: true },
      });

      if (!record) {
        return NextResponse.json(
          { error: "Invalid reset token. Please request a new password reset." },
          { status: 400 },
        );
      }
      if (record.usedAt !== null) {
        return NextResponse.json(
          {
            error:
              "This reset link has already been used. Please request a new password reset.",
          },
          { status: 400 },
        );
      }
      if (record.expiresAt <= new Date()) {
        return NextResponse.json(
          { error: "This reset token has expired. Please request a new one." },
          { status: 400 },
        );
      }

      const passwordHash = await hashPassword(data.password);

      await prisma.$transaction([
        prisma.user.update({
          where: { id: record.userId },
          data: { passwordHash },
        }),
        prisma.passwordResetToken.update({
          where: { id: record.id },
          data: { usedAt: new Date() },
        }),
        prisma.passwordResetToken.deleteMany({
          where: {
            userId: record.userId,
            id: { not: record.id },
            usedAt: null,
          },
        }),
        prisma.userSession.deleteMany({
          where: { userId: record.userId },
        }),
      ]);

      return NextResponse.json({ ok: true });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
