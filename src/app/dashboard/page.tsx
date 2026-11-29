import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DashboardClient } from "@/components/DashboardClient";
import { Navbar } from "@/components/Navbar";
import { getSessionUser } from "@/lib/auth";
import { getUserGroupsOverview } from "@/lib/groups";

async function DashboardContent() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/dashboard");
  }

  const overview = await getUserGroupsOverview(user.id);

  return (
    <>
      <Navbar user={user} />
      <main className="flex-1">
        <DashboardClient
          userName={user.name}
          initialGroups={overview.groups}
          owedToMeByCurrency={overview.totalOwedToMeCentsByCurrency}
          iOweByCurrency={overview.totalIOweCentsByCurrency}
        />
      </main>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="h-16 border-b border-slate-200 bg-white" />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-slate-200" />
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="h-28 animate-pulse rounded-2xl bg-white" />
          <div className="h-28 animate-pulse rounded-2xl bg-white" />
          <div className="h-28 animate-pulse rounded-2xl bg-white" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}
