import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SettleFlow — Smart Expense & Bill Splitter",
    short_name: "SettleFlow",
    description:
      "Multi-tenant group expense splitter with INR & multi-currency accounting, category analytics, and PDF/CSV exports.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f5f6f4",
    theme_color: "#0B1411",
    categories: ["finance", "productivity", "utilities"],
    shortcuts: [
      {
        name: "My Groups",
        short_name: "Groups",
        url: "/dashboard",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Account Settings",
        short_name: "Settings",
        url: "/settings",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
