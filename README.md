# SettleFlow — Smart Expense & Bill Splitter

A cross-platform, multi-tenant group expense platform built with **Next.js 16 (App Router, TypeScript)**, **Tailwind CSS**, **Prisma ORM**, and **SQLite / PostgreSQL** — installable as a **Progressive Web App (PWA)** across **Android, iOS, Windows, Linux, and macOS**.

Designed for trips, roommates, and shared households, SettleFlow uses **integer-paise/cent accounting** and **greedy net-balance matching** to reduce $O(N^2)$ pairwise debts down to $\le N - 1$ optimal transfers, paired with visual spending analytics and formula-safe CSV/PDF exports.

## Key Engineering Highlights

- **Zero Floating-Point Drift (`INR` Default + Equal & Manual Distribution)**: All amounts are parsed and persisted in integer minor units (`amountCents`), with `en-IN` lakh formatting (`₹1,25,000.00`). Supports **Equal Distribution** (with deterministic fair paise remainder allocation and clear *"Each Member Pays"* display), **Manual Distribution** (individual per-member inputs, real-time remaining/excess indicator, strict validation blocking mismatched saves), and percentage splits.
- **Built-in Bill Calculator Inside Every Group**: Always-accessible calculator panel (`+`, `-`, `×`, `÷`, decimals, `C`, `⌫`, `=`, plus keyboard shortcuts) on the right side of every group dashboard with a one-click **Use Amount** action that pre-fills Add Expense.
- **Minimum-Transaction Settlement Engine**: Computes zero-sum net balances per member (`paid - fairShare + settlementsSent - settlementsReceived`) and applies greedy max-creditor / max-debtor matching ($O(N \log N)$) to bound transfers to $\le N - 1$.
- **Real Backend OTP Verification + Email/Mobile Auth**: Supports login via email or mobile number (with password or OTP), OTP-verified registration, and OTP-verified password resets using real **Resend** / **Nodemailer SMTP** (email) and **Twilio** (SMS) providers. Includes CSPRNG 6-digit OTPs, salted SHA-256 hash storage, 5-minute TTL, 60-second resend cooldown, attempt caps, and database-backed rate limiting.
- **Cross-Platform PWA & Mobile Polish**: Includes `manifest.ts`, service worker (`/sw.js`), `180/192/512px` PNG & maskable app icons, iOS `apple-mobile-web-app` & `viewport-fit=cover` safe-area support, `16px` touch input zoom prevention, native Web Share API, and responsive mobile member cards.
- **Visual Spending Breakdowns & Formula-Safe Exports**: Interactive Recharts donut/bar/area charts, CWE-1236 formula-safe CSV export, and multi-page binary PDF reports (`pdf-lib`).

## Configuring Email & SMS OTP Providers

Set either **Resend** or **SMTP** in `.env` for email OTP delivery, and **Twilio** for SMS OTP delivery (see `.env.example`):

- **Email (Option A — Resend):** `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
- **Email (Option B — Nodemailer SMTP):** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- **SMS (Twilio):** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (or `TWILIO_MESSAGING_SERVICE_SID`)

If a channel's credentials are missing, OTP endpoints respond with HTTP `503` and explicit configuration instructions — never issuing fake or hardcoded OTPs. You can still test workspaces immediately via **Continue with Demo Account**.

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

## Deploying on Firebase App Hosting (Cloud Server + Gmail OTP)

SettleFlow includes [`firebase.json`](firebase.json) and [`apphosting.yaml`](apphosting.yaml) so Next.js SSR, API routes, and Gmail SMTP OTP delivery run completely in the cloud without depending on `localhost` *(note: Firebase App Hosting and outbound Gmail SMTP require the Firebase **Blaze** plan)*:

1. **Sign in to Firebase CLI and select or create a project:**
   ```bash
   npx firebase-tools login
   npx firebase-tools use --add
   ```
2. **Create the App Hosting backend (`settleflow-web`):**
   ```bash
   npx firebase-tools apphosting:backends:create
   ```
3. **Store PostgreSQL & Gmail SMTP secrets in Cloud Secret Manager:**
   ```bash
   npx firebase-tools apphosting:secrets:set settleflow-database-url
   npx firebase-tools apphosting:secrets:set settleflow-auth-secret
   npx firebase-tools apphosting:secrets:set settleflow-smtp-user
   npx firebase-tools apphosting:secrets:set settleflow-smtp-pass
   npx firebase-tools apphosting:secrets:grantaccess settleflow-database-url,settleflow-auth-secret,settleflow-smtp-user,settleflow-smtp-pass --backend settleflow-web
   ```
4. **Push `main` to GitHub** — Firebase App Hosting builds Next.js, runs Prisma schema push (`AUTO_DB_PUSH=true`), and serves OTP emails to any Gmail user straight from the server.
