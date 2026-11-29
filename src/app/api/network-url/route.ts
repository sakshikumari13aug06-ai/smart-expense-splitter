import os from "node:os";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const hostHeader = request.headers.get("host") ?? "";
  const [hostname, port] = hostHeader.split(":");

  // Only expose local LAN interface IPs when accessed from localhost/loopback
  const isLocal =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]";

  if (!isLocal) {
    return NextResponse.json({ urls: [] });
  }

  const interfaces = os.networkInterfaces();
  const portSuffix = port ? `:${port}` : "";
  const urls: string[] = [];

  for (const netList of Object.values(interfaces)) {
    if (!netList) continue;
    for (const iface of netList) {
      if (iface.family === "IPv4" && !iface.internal) {
        urls.push(`http://${iface.address}${portSuffix}`);
      }
    }
  }

  return NextResponse.json({ urls: Array.from(new Set(urls)) });
}
