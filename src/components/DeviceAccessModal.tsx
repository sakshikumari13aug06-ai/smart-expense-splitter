"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  Download,
  Laptop,
  MonitorSmartphone,
  QrCode,
  Share2,
  Smartphone,
  X,
} from "lucide-react";
import { copyTextCrossPlatform } from "@/lib/clipboard";
import { QrCanvas } from "./QrCanvas";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaServiceWorker() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => undefined);
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  return null;
}

export function DeviceAccessButton() {
  const [open, setOpen] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [originUrl, setOriginUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  async function handleOpen() {
    setOpen(true);
    setOriginUrl(window.location.origin);
    try {
      const res = await fetch("/api/network-url");
      if (res.ok) {
        const json = await res.json();
        setLanUrls(Array.isArray(json.urls) ? json.urls : []);
      }
    } catch {
      setLanUrls([]);
    }
  }

  async function handleInstallApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstalled(true);
      setInstallPrompt(null);
    }
  }

  const targetUrl = lanUrls[0] || originUrl || "http://localhost:3000";

  async function handleCopy() {
    const ok = await copyTextCrossPlatform(targetUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        title="Open on Android, iOS, Windows & Linux"
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
      >
        <MonitorSmartphone className="h-4 w-4 text-emerald-600" />
        <span className="hidden md:inline">
          {installPrompt ? "Install / Mobile" : "Devices"}
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2 }}
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <QrCode className="h-5 w-5 text-emerald-600" />
                  <h2 className="text-lg font-bold text-slate-900">
                    Open on Any Device
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 flex flex-col items-center text-center">
                <QrCanvas value={targetUrl} size={184} />
                <p className="mt-3 text-xs font-medium text-slate-500">
                  Scan with Android Camera or iPhone Camera on the same network
                </p>

                <div className="mt-2.5 flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <code className="flex-1 truncate text-left font-mono text-xs font-semibold text-slate-800">
                    {targetUrl}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs border border-slate-200 hover:bg-slate-100"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>

                {originUrl.includes("localhost") && (
                  <p className="mt-2 text-[11px] text-slate-500">
                    For phones on the same Wi-Fi, run{" "}
                    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-700">
                      npm run dev:lan
                    </code>{" "}
                    and allow port 3000 in your firewall.
                  </p>
                )}

                {installPrompt && !installed && (
                  <button
                    type="button"
                    onClick={handleInstallApp}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    <Download className="h-4 w-4" />
                    Install SettleFlow App on This Device
                  </button>
                )}
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Smartphone className="h-4 w-4 text-emerald-600" />
                    iOS (Safari)
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Open in Safari, tap{" "}
                    <span className="inline-flex items-center gap-0.5 font-semibold text-slate-800">
                      <Share2 className="h-3 w-3" /> Share
                    </span>{" "}
                    → <strong>Add to Home Screen</strong> for standalone app mode.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Smartphone className="h-4 w-4 text-emerald-600" />
                    Android (Chrome)
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Tap menu (⋮) → <strong>Install app</strong> or{" "}
                    <strong>Add to Home screen</strong> for native launch icon.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:col-span-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Laptop className="h-4 w-4 text-indigo-600" />
                    Windows &amp; Linux Desktop
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    In Chrome, Edge, or Brave, click the{" "}
                    <strong>Install SettleFlow</strong> icon in the address bar to
                    pin it as a desktop window app.
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
