import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { GroupWorkspaceClient } from "@/components/GroupWorkspaceClient";
import { Navbar } from "@/components/Navbar";
import { getSessionUser } from "@/lib/auth";
import { DomainError, getGroupWorkspaceData } from "@/lib/groups";

async function GroupWorkspaceContent({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;
  const user = await getSessionUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/groups/${groupId}`)}`);
  }

  let workspace;
  try {
    workspace = await getGroupWorkspaceData(groupId, user.id);
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return (
    <>
      <Navbar user={user} />
      <main className="flex-1">
        <GroupWorkspaceClient workspace={workspace} />
      </main>
    </>
  );
}

function GroupSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="h-16 border-b border-slate-200 bg-white" />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-10 w-72 animate-pulse rounded-lg bg-slate-200" />
        <div className="mt-6 grid gap-4 sm:grid-cols-4">
          <div className="h-28 animate-pulse rounded-2xl bg-white" />
          <div className="h-28 animate-pulse rounded-2xl bg-white" />
          <div className="h-28 animate-pulse rounded-2xl bg-white" />
          <div className="h-28 animate-pulse rounded-2xl bg-white" />
        </div>
      </div>
    </div>
  );
}

export default function GroupPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Suspense fallback={<GroupSkeleton />}>
        <GroupWorkspaceContent params={params} />
      </Suspense>
    </div>
  );
}
