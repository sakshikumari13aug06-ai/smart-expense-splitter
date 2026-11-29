"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";

export function DemoQuickLaunchButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function launchDemo() {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      if (res.ok) {
        router.push("/dashboard");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={launchDemo}
      disabled={loading}
      className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-5 py-3 text-sm font-semibold text-emerald-800 shadow-2xs transition hover:bg-emerald-100 active:scale-[0.99] disabled:opacity-50"
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Sparkles className="h-4 w-4 text-emerald-600" />
      )}
      {loading ? "Launching Demo..." : "Try Live INR Demo"}
    </button>
  );
}
