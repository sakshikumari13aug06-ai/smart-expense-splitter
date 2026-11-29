"use client";

import { useEffect, useRef } from "react";
import QRCode from "qrcode";

export function QrCanvas({
  value,
  size = 200,
}: {
  value: string;
  size?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvasRef.current || !value) return;
    QRCode.toCanvas(canvasRef.current, value, {
      width: size,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    }).catch(() => undefined);
  }, [value, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-label={`QR code for ${value}`}
      className="mx-auto rounded-xl border border-slate-200 bg-white p-2 shadow-2xs"
    />
  );
}
