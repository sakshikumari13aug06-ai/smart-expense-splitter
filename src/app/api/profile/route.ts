import { NextResponse } from "next/server";
import {
  hashPassword,
  requireSessionUser,
  verifyPassword,
} from "@/lib/auth";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { DomainError } from "@/lib/groups";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { profileUpdateSchema } from "@/lib/validation";

export async function GET() {
  try {
    const sessionUser = await requireSessionUser();
    return await withPostgresAuthSchemaSync(async () => {
      const [user, recentLogins] = await Promise.all([
        prisma.user.findUnique({
          where: { id: sessionUser.id },
          select: {
            id: true,
            name: true,
            email: true,
            mobileNumber: true,
            upiId: true,
            notifyOnExpense: true,
            notifyOnEmail: true,
            emailVerifiedAt: true,
            mobileVerifiedAt: true,
            lastLoginAt: true,
            createdAt: true,
          },
        }),
        prisma.loginAuditEvent.findMany({
          where: { userId: sessionUser.id },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            method: true,
            ipAddress: true,
            userAgent: true,
            createdAt: true,
          },
        }),
      ]);

      if (!user) {
        throw new DomainError("User profile not found.", 404);
      }

      return NextResponse.json(
        {
          profile: {
            ...user,
            emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
            mobileVerifiedAt: user.mobileVerifiedAt?.toISOString() ?? null,
            lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
            createdAt: user.createdAt.toISOString(),
          },
          recentLogins: recentLogins.map((ev) => ({
            ...ev,
            createdAt: ev.createdAt.toISOString(),
          })),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const sessionUser = await requireSessionUser();
    const body = await parseJsonBody(request);
    const data = profileUpdateSchema.parse(body);

    return await withPostgresAuthSchemaSync(async () => {
      const current = await prisma.user.findUnique({
        where: { id: sessionUser.id },
        select: { id: true, passwordHash: true },
      });
      if (!current) {
        throw new DomainError("User account not found.", 404);
      }

      let nextPasswordHash: string | undefined;
      if (data.newPassword) {
        const matches = await verifyPassword(
          data.currentPassword ?? "",
          current.passwordHash,
        );
        if (!matches) {
          throw new DomainError("Current password is incorrect.", 400);
        }
        nextPasswordHash = await hashPassword(data.newPassword);
      }

      const updated = await prisma.user.update({
        where: { id: sessionUser.id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.upiId !== undefined ? { upiId: data.upiId } : {}),
          ...(data.notifyOnExpense !== undefined
            ? { notifyOnExpense: data.notifyOnExpense }
            : {}),
          ...(data.notifyOnEmail !== undefined
            ? { notifyOnEmail: data.notifyOnEmail }
            : {}),
          ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
          upiId: true,
          notifyOnExpense: true,
          notifyOnEmail: true,
        },
      });

      if (data.upiId !== undefined) {
        await prisma.groupMember.updateMany({
          where: { userId: sessionUser.id },
          data: { upiId: data.upiId },
        });
      }

      return NextResponse.json({
        profile: updated,
        passwordUpdated: Boolean(nextPasswordHash),
      });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
