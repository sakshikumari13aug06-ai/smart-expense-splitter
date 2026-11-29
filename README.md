# SettleFlow — Smart Expense & Bill Splitter

A multi-tenant group expense platform built with **Next.js 16 (App Router, TypeScript)**, **Tailwind CSS**, **Prisma ORM**, and **SQLite / PostgreSQL**.

Designed for trips, roommates, and shared households, SettleFlow uses **integer-cent accounting** and **greedy net-balance matching** to reduce $O(N^2)$ pairwise debts down to $\le N - 1$ optimal transfers, paired with visual spending analytics and formula-safe CSV/PDF exports.

## Key Engineering Highlights

- **Zero Floating-Point Drift**: All amounts are parsed and persisted in integer minor units (`amountCents`), with deterministic remainder allocation for Equal splits and Hamilton largest-remainder allocation for Percentage splits.
- **Minimum-Transaction Settlement Engine**: Computes zero-sum net balances per member (`paid - fairShare + settlementsSent - settlementsReceived`) and applies greedy max-creditor / max-debtor matching ($O(N \log N)$) to bound transfers to $\le N - 1$ while comparing against bilateral pairwise edges.
- **Multi-Tenant Auth & Invite Claiming**: Password hashing via Node `crypto.scrypt` + `timingSafeEqual`, HMAC-SHA256 JWT sessions (`jose`) in `HttpOnly` cookies, Next.js 16 `proxy.ts` route protection, and strict server-side membership/role authorization on every API route and DAL query. Placeholder members added before sign-up can be claimed via invite links (`/join/[inviteToken]`).
- **Visual Spending Breakdowns**: Interactive Recharts donut chart by category, grouped bar chart comparing out-of-pocket spend vs. fair share, and daily expense timeline.
- **Formula-Safe CSV & PDF Exports**:
  - **CSV** neutralizes spreadsheet formula injection (CWE-1236) on cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r`.
  - **PDF** renders multi-page vector reports via `pdf-lib` with WinAnsi glyph sanitization, category bars, member balances, and the optimal settlement plan.

## Tech Stack

- **Framework**: Next.js 16 (App Router, Cache Components, `proxy.ts`), React 19, TypeScript
- **Styling & Charts**: Tailwind CSS v4, Lucide Icons, Recharts 3
- **Database & Validation**: Prisma 6 (SQLite locally; PostgreSQL-ready), Zod
- **Auth & Exports**: `jose`, Node `crypto.scrypt`, `pdf-lib`
- **Testing**: Vitest (`src/lib/__tests__/`)

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment**

   ```bash
   cp .env.example .env
   ```

3. **Initialize database & seed demo workspace**

   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```

4. **Start the development server**

   ```bash
   npm run dev
   ```

   Visit `http://localhost:3000` and click **Launch Live Demo Workspace** (or sign in as `alex@splitwise-demo.dev` / `DemoPass123!`).

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Build production bundle
- `npm run start` — Start production server
- `npm test` — Run unit tests (accounting invariants, debt simplification, CSV injection protection, PDF generation)
- `npm run lint` — Run ESLint
- `npm run db:seed` — Populate sample trip & roommate groups idempotently

## Switching from SQLite to PostgreSQL

1. Update `provider = "postgresql"` in `prisma/schema.prisma`.
2. Point `DATABASE_URL` in `.env` to your PostgreSQL instance.
3. Run `npx prisma db push` (or `npx prisma migrate deploy`).
