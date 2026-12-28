"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LayoutDashboard, LogOut, Scale, Settings, ShieldCheck } from "lucide-react";
import { DeviceAccessButton } from "./DeviceAccessModal";
import { NotificationBell } from "./NotificationBell";

export interface NavbarUser {
  id: string;
  name: string;
  email: string;
  isAdmin?: boolean;
}

export function Navbar({ user }: { user: NavbarUser | null }) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-900/[0.08] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link
            href={user ? "/dashboard" : "/"}
            className="group flex items-center gap-2.5 text-[#0B1411] transition"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1411] text-emerald-400 shadow-2xs ring-1 ring-slate-900/10 transition duration-200 group-hover:scale-[1.03]">
              <Scale className="h-4.5 w-4.5" />
            </div>
            <div className="leading-tight">
              <span className="text-[15px] font-bold tracking-[-0.02em]">
                SettleFlow
              </span>
            </div>
          </Link>

          {user && (
            <nav className="hidden sm:flex items-center gap-1">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100/80 hover:text-slate-900"
              >
                <LayoutDashboard className="h-4 w-4" />
                Groups
              </Link>
              <Link
                href="/settings"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100/80 hover:text-slate-900"
              >
                <Settings className="h-4 w-4" />
                Settings
              </Link>
              {user.isAdmin && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
                >
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Admin
                </Link>
              )}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {user?.isAdmin && (
            <Link
              href="/admin"
              className="sm:hidden inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Admin
            </Link>
          )}
          <DeviceAccessButton />
          {user && <NotificationBell />}
          {user ? (
            <>
              <Link
                href="/settings"
                title="Profile & Settings"
                className="hidden sm:flex flex-col items-end text-right rounded-lg px-2 py-1 transition hover:bg-slate-100/70"
              >
                <span className="text-sm font-semibold text-slate-900">
                  {user.name}
                </span>
                <span className="text-xs text-slate-500">{user.email}</span>
              </Link>
              <Link
                href="/settings"
                aria-label="Account Settings"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white ring-2 ring-emerald-500/20"
              >
                {user.name
                  .split(" ")
                  .map((p) => p[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {loggingOut ? "Signing out..." : "Sign out"}
                </span>
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-xl bg-[#0B1411] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#13221D] hover:shadow"
              >
                Get Started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
