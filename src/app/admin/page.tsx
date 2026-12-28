import { Suspense } from "react";
import { AdminLoginCard } from "@/components/AdminLoginCard";
import { AdminPanelClient } from "@/components/AdminPanelClient";
import { Navbar } from "@/components/Navbar";
import {
  buildAdminActivityTrend,
  listRecentLoginAuditsForAdmin,
  listUsersForAdmin,
} from "@/lib/admin";
import { getSessionUser } from "@/lib/auth";
import { listRecentDispatchesForAdmin } from "@/lib/notifications";
import { getOtpGatewayDiagnostics } from "@/lib/otp-delivery";

async function AdminContent() {
  const user = await getSessionUser();

  if (!user) {
    return (
      <>
        <Navbar user={null} />
        <main className="bg-fintech-mesh flex flex-1 flex-col items-center px-4 py-8 sm:py-12">
          <div className="my-auto flex w-full justify-center">
            <AdminLoginCard />
          </div>
        </main>
      </>
    );
  }

  if (!user.isAdmin) {
    return (
      <>
        <Navbar user={user} />
        <main className="bg-fintech-mesh flex flex-1 flex-col items-center px-4 py-8 sm:py-12">
          <div className="my-auto flex w-full justify-center">
            <AdminLoginCard signedInNonAdminEmail={user.email} />
          </div>
        </main>
      </>
    );
  }

  const [overview, gatewayDiagnostics, recentDispatches, recentAudits] =
    await Promise.all([
      listUsersForAdmin(),
      Promise.resolve(getOtpGatewayDiagnostics()),
      listRecentDispatchesForAdmin(15),
      listRecentLoginAuditsForAdmin(25),
    ]);
  const initialTrend = buildAdminActivityTrend(overview.users, recentAudits);

  return (
    <>
      <Navbar user={user} />
      <main className="flex-1">
        <AdminPanelClient
          initialOverview={overview}
          currentAdminId={user.id}
          currentAdminEmail={user.email}
          initialGateway={gatewayDiagnostics}
          initialDispatches={recentDispatches}
          initialAudits={recentAudits}
          initialTrend={initialTrend}
        />
      </main>
    </>
  );
}

function AdminSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="h-16 border-b border-slate-200 bg-white" />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-slate-200" />
        <div className="mt-8 grid gap-4 sm:grid-cols-4">
          <div className="h-24 animate-pulse rounded-2xl bg-white" />
          <div className="h-24 animate-pulse rounded-2xl bg-white" />
          <div className="h-24 animate-pulse rounded-2xl bg-white" />
          <div className="h-24 animate-pulse rounded-2xl bg-white" />
        </div>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Suspense fallback={<AdminSkeleton />}>
        <AdminContent />
      </Suspense>
    </div>
  );
}
