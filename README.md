# SettleFlow — Smart Expense & Bill Splitter

A cross-platform, multi-tenant group expense platform built with **Next.js 16 (App Router, TypeScript)**, **Tailwind CSS**, **Prisma ORM**, and **SQLite / PostgreSQL** — installable as a **Progressive Web App (PWA)** across **Android, iOS, Windows, Linux, and macOS**.

Designed for trips, roommates, and shared households, SettleFlow uses **integer-paise/cent accounting** and **greedy net-balance matching** to reduce $O(N^2)$ pairwise debts down to $\le N - 1$ optimal transfers, paired with visual spending analytics and formula-safe CSV/PDF exports.

## Key Engineering Highlights

- **Zero Floating-Point Drift (`INR` Default + Multi-Currency)**: All amounts are parsed and persisted in integer minor units (`amountCents`), with `en-IN` lakh formatting (`₹1,25,000.00`), deterministic remainder allocation for Equal splits, and Hamilton largest-remainder allocation for Percentage splits.
- **Minimum-Transaction Settlement Engine**: Computes zero-sum net balances per member (`paid - fairShare + settlementsSent - settlementsReceived`) and applies greedy max-creditor / max-debtor matching ($O(N \log N)$) to bound transfers to $\le N - 1$.
- **Open Gmail & Password Auth + QR Invite Claiming**: Anyone can register and sign in with any valid Gmail or email address and password (`crypto.scrypt` + `timingSafeEqual`, HMAC-SHA256 JWT `HttpOnly` cookies), share invite links or scannable QR codes (`/join/[inviteToken]`), and enforce strict multi-tenant membership checks.
- **Cross-Platform PWA & Mobile Polish**: Includes `manifest.ts`, service worker (`/sw.js`), `180/192/512px` PNG & maskable app icons, iOS `apple-mobile-web-app` & `viewport-fit=cover` safe-area support, `16px` touch input zoom prevention, native Web Share API, and responsive mobile member cards.
- **Visual Spending Breakdowns & Formula-Safe Exports**: Interactive Recharts donut/bar/area charts, CWE-1236 formula-safe CSV export, and multi-page binary PDF reports (`pdf-lib`).

## Getting Started (Windows, Linux, macOS)

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment**

   ```bash
   cp .env.example .env
   ```

   *(On Windows PowerShell: `Copy-Item .env.example .env`)*

3. **Initialize database & seed INR demo workspace**

   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```

4. **Run locally (or on your LAN for Android & iOS devices)**

   - Desktop only:
     ```bash
     npm run dev
     ```
   - All devices on your Wi-Fi (Android, iOS, Windows, Linux):
     ```bash
     npm run dev:lan
     ```
     Then open `http://localhost:3000` on your computer and click **Devices** in the top navigation bar to scan the auto-detected LAN QR code from your Android or iOS phone! *(Ensure TCP port `3000` is allowed through your Windows Defender / Linux `ufw` / macOS firewall on private Wi-Fi.)*

## Install as a Standalone App (PWA)

- **Android (Chrome)**: Open the URL in Chrome → tap **⋮ → Install app** (or tap **Devices → Install SettleFlow App**).
- **iOS / iPadOS (Safari)**: Open the URL in Safari → tap **Share** → **Add to Home Screen**.
- **Windows (Edge / Chrome)** & **Linux (Chrome / Chromium / Brave)**: Click the **Install** icon in the browser address bar (or **Devices → Install SettleFlow App**) to launch SettleFlow in its own desktop window.

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run dev:lan` — Bind dev server to `0.0.0.0` for LAN access from Android/iOS/Windows/Linux
- `npm run build` — Build production bundle
- `npm run start` — Start production server
- `npm run start:lan` — Bind production server to `0.0.0.0` for LAN access
- `npm test` — Run unit tests (`vitest`)
- `npm run lint` — Run ESLint
- `npm run db:seed` — Populate sample INR trip & roommate groups idempotently

## Switching from SQLite to PostgreSQL

1. Update `provider = "postgresql"` in `prisma/schema.prisma`.
2. Point `DATABASE_URL` in `.env` to your PostgreSQL instance.
3. Run `npx prisma db push` (or `npx prisma migrate deploy`).
