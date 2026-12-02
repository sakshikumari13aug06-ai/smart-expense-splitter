"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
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

const emptySubscribe = () => () => {};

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
  const headingId = useId();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [open, setOpen] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [originUrl, setOriginUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyFallbackNotice, setCopyFallbackNotice] = useState(false);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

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
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
      }
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function handleOpen() {
    setCopied(false);
    setCopyFallbackNotice(false);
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
      setCopyFallbackNotice(false);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
      return;
    }
    if (urlInputRef.current) {
      urlInputRef.current.focus();
      urlInputRef.current.select();
    }
    setCopyFallbackNotice(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopyFallbackNotice(false), 2500);
  }

  const modalContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setOpen(false)}
          data-testid="device-access-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/55 p-3 backdrop-blur-xs sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby={headingId}
            data-testid="device-access-modal"
            className="relative my-auto flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            {/* Pinned Header with clear Close (×) button */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2.5">
                <QrCode className="h-5 w-5 text-emerald-600" />
                <h2
                  id={headingId}
                  className="text-base font-bold text-slate-900 sm:text-lg"
                >
                  Open on Any Device
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close modal"
                title="Close (Esc)"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              <div className="flex flex-col items-center text-center">
                <QrCanvas value={targetUrl} size={184} />
                <p className="mt-3 text-xs font-medium text-slate-500">
                  Scan with Android Camera or iPhone Camera on the same network
                </p>

                <div className="mt-3 flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <input
                    ref={urlInputRef}
                    type="text"
                    readOnly
                    value={targetUrl}
                    aria-label="Local network URL"
                    onClick={(e) => e.currentTarget.select()}
                    data-testid="device-access-url"
                    className="flex-1 truncate bg-transparent text-left font-mono text-xs font-semibold text-slate-800 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold shadow-2xs transition ${
                      copied
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>

                {copyFallbackNotice && (
                  <p className="mt-1.5 text-[11px] font-medium text-amber-700">
                    URL selected above — press Ctrl+C (or Cmd+C) to copy.
                  </p>
                )}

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
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        title="Open on Android, iOS, Windows & Linux"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
      >
        <MonitorSmartphone className="h-4 w-4 text-emerald-600" />
        <span className="hidden sm:inline">Install / Mobile</span>
      </button>

      {isClient ? createPortal(modalContent, document.body) : null}
    </>
  );
}
