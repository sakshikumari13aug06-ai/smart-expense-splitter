"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Loader2, Users } from "lucide-react";

interface JoinGroupClientProps {
  inviteToken: string;
  preview: {
    groupId: string;
    name: string;
    description: string | null;
    currency: string;
    memberCount: number;
    expenseCount: number;
    unclaimedMembers: { id: string; displayName: string }[];
  };
  isAuthenticated: boolean;
}

export function JoinGroupClient({
  inviteToken,
  preview,
  isAuthenticated,
}: JoinGroupClientProps) {
  const router = useRouter();
  const [claimMemberId, setClaimMemberId] = useState<string>("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setJoining(true);
    try {
      const res = await fetch("/api/groups/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteToken,
          claimMemberId: claimMemberId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Unable to join group.");
        return;
      }
      router.push(`/groups/${json.groupId}`);
      router.refresh();
    } catch {
      setError("Network error joining group.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
        <Users className="h-6 w-6" />
      </div>

      <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
        Join &ldquo;{preview.name}&rdquo;
      </h1>
      {preview.description && (
        <p className="mt-1 text-sm text-slate-600">{preview.description}</p>
      )}

      <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-slate-600">
        <span className="rounded-lg bg-slate-100 px-2.5 py-1">
          Currency: {preview.currency}
        </span>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1">
          {preview.memberCount} members
        </span>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1">
          {preview.expenseCount} expenses
        </span>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      {!isAuthenticated ? (
        <div className="mt-6 space-y-3">
          <p className="text-sm text-slate-600">
            Sign in or create an account to join this expense group and view
            balances.
          </p>
          <Link
            href={`/login?next=${encodeURIComponent(`/join/${inviteToken}`)}`}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Sign in to Join
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href={`/register?next=${encodeURIComponent(`/join/${inviteToken}`)}`}
            className="flex w-full items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Create Account
          </Link>
        </div>
      ) : (
        <form onSubmit={handleJoin} className="mt-6 space-y-4">
          {preview.unclaimedMembers.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Are you already listed on a split?
              </label>
              <select
                value={claimMemberId}
                onChange={(e) => setClaimMemberId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
              >
                <option value="">Join as a new member</option>
                {preview.unclaimedMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    Claim &ldquo;{m.displayName}&rdquo;
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="submit"
            disabled={joining}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
          >
            {joining ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                Join Group
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
