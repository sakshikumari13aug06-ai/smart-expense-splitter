import Link from "next/link";
import { Suspense } from "react";
import { JoinGroupClient } from "@/components/JoinGroupClient";
import { Navbar } from "@/components/Navbar";
import { getSessionUser } from "@/lib/auth";
import { getInvitePreview } from "@/lib/groups";

async function JoinContent({
  params,
}: {
  params: Promise<{ inviteToken: string }>;
}) {
  const { inviteToken } = await params;
  const [user, preview] = await Promise.all([
    getSessionUser(),
    getInvitePreview(inviteToken),
  ]);

  return (
    <>
      <Navbar user={user} />
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        {!preview ? (
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-bold text-slate-900">
              Invalid or Expired Invite
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              This invite link does not match an active group. Ask a group owner
              for the updated invite link.
            </p>
            <Link
              href={user ? "/dashboard" : "/"}
              className="mt-6 inline-flex rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Return Home
            </Link>
          </div>
        ) : (
          <JoinGroupClient
            inviteToken={inviteToken}
            preview={preview}
            isAuthenticated={user !== null}
          />
        )}
      </main>
    </>
  );
}

export default function JoinPage({
  params,
}: {
  params: Promise<{ inviteToken: string }>;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
        <JoinContent params={params} />
      </Suspense>
    </div>
  );
}
