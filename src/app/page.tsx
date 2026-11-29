import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Mail } from "lucide-react";
import { AppShowcaseAnimation } from "@/components/AppShowcaseAnimation";
import { DemoQuickLaunchButton } from "@/components/DemoQuickLaunchButton";
import { FeaturedHeroCopy } from "@/components/FeaturedLanding";
import { Navbar } from "@/components/Navbar";
import { getSessionUser } from "@/lib/auth";

async function DynamicNavbar() {
  const user = await getSessionUser();
  return <Navbar user={user} />;
}

async function HeroActions() {
  const user = await getSessionUser();
  if (user) {
    return (
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
        >
          Open Dashboard
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-8 flex flex-wrap items-center gap-3">
      <Link
        href="/register"
        className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition hover:bg-slate-800 active:scale-[0.99]"
      >
        <Mail className="h-4 w-4 text-emerald-400" />
        Get Started with Gmail
        <ArrowRight className="h-4 w-4" />
      </Link>
      <DemoQuickLaunchButton />
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/90 px-4 py-3 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-white"
      >
        Sign in
      </Link>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="bg-fintech-mesh flex min-h-screen flex-col">
      <Suspense fallback={<div className="h-16 border-b border-slate-200 bg-white" />}>
        <DynamicNavbar />
      </Suspense>

      <main className="mx-auto flex w-full max-w-7xl flex-1 items-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid w-full items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-6">
            <FeaturedHeroCopy>
              <Suspense
                fallback={
                  <div className="mt-8 h-12 w-72 animate-pulse rounded-xl bg-slate-200" />
                }
              >
                <HeroActions />
              </Suspense>
            </FeaturedHeroCopy>
          </div>

          <div className="lg:col-span-6">
            <AppShowcaseAnimation />
          </div>
        </div>
      </main>
    </div>
  );
}
