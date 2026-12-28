import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Navbar } from "@/components/Navbar";
import { SettingsClient } from "@/components/SettingsClient";
import { getSessionUser } from "@/lib/auth";
import { withPostgresAuthSchemaSync } from "@/lib/db-compat";
import { prisma } from "@/lib/prisma";

async function SettingsContent() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    redirect("/login?next=/settings");
  }

  const data = await withPostgresAuthSchemaSync(async () => {
    const [profile, recentLogins] = await Promise.all([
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

    if (!profile) return null;

    return {
      profile: {
        ...profile,
        emailVerifiedAt: profile.emailVerifiedAt?.toISOString() ?? null,
        mobileVerifiedAt: profile.mobileVerifiedAt?.toISOString() ?? null,
        lastLoginAt: profile.lastLoginAt?.toISOString() ?? null,
        createdAt: profile.createdAt.toISOString(),
      },
      recentLogins: recentLogins.map((ev) => ({
        ...ev,
        createdAt: ev.createdAt.toISOString(),
      })),
    };
  });

  if (!data) {
    redirect("/login");
  }

  return (
    <>
      <Navbar user={sessionUser} />
      <main className="flex-1">
        <SettingsClient
          initialProfile={data.profile}
          recentLogins={data.recentLogins}
        />
      </main>
    </>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Suspense fallback={<div className="min-h-screen bg-[#f5f6f4]" />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}
