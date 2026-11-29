import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Mail } from "lucide-react";
import { DemoQuickLaunchButton } from "@/components/DemoQuickLaunchButton";
import {
  FeaturedHeroCopy,
  FeaturedShowcaseSections,
} from "@/components/FeaturedLanding";
import { LandingAlgorithmDemo } from "@/components/LandingAlgorithmDemo";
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
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
        >
          Open Your Dashboard
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-7 flex flex-wrap items-center gap-3">
      <Link
        href="/register"
        className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition hover:bg-slate-800 active:scale-[0.99]"
      >
        <Mail className="h-4 w-4 text-emerald-400" />
        Sign up with Gmail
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

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <FeaturedHeroCopy>
          <Suspense
            fallback={
              <div className="mt-7 h-12 w-72 animate-pulse rounded-xl bg-slate-200" />
            }
          >
            <HeroActions />
          </Suspense>
        </FeaturedHeroCopy>

        <div className="mt-10">
          <LandingAlgorithmDemo />
        </div>

        <FeaturedShowcaseSections />
      </main>
    </div>
  );
}
