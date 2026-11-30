# Synk: Life, Date Commitment & Availability System

A modern, serene, and engaging life management system designed to protect couple date commitments, balance solo focus routines, sync supermarket restocks in real-time, plan weekly dinners, and curb impulse buys with cooldown timers.

Built mobile-first as an installable Progressive Web App (PWA) for iOS and Android with an off-white porcelain aesthetic (`#F4F6F8`), pure white cards, and an obsidian floating dock navigation.

---

## Documentation Index

- [Architecture & Engineering Specifications](docs/ARCHITECTURE.md)
- [Supabase Backend & WhatsApp Setup Guide](docs/SUPABASE_SETUP.md)
- [Deployment Guide (Vercel & PWA)](docs/DEPLOYMENT.md)

---

## Key Features

### 1. Anti-Double-Booking Commitment Shield
- Date nights and personal priorities are protected with commitment badges (`LOCKED IN`, `SOFT PLAN`).
- If you or anyone else attempts to schedule a plan over a locked date or focus routine, the clash shield intercepts with an immediate warning.
- **Hero Next Date Card**: Highlights your immediate upcoming commitment with an emerald gradient date block.
- **Date Inspiration Roulette**: Spontaneously picks creative date ideas when decision paralysis hits.
- **Commitment Streaks**: Tracks consecutive dates honored without rescheduling.

### 2. Public Availability & Privacy Shield (`/book/[username]`)
- Shareable booking link where outside parties (friends, colleagues, dates) can check your open slots.
- Any time you are committed to anything (a partner date night, gym session, appointment), outside viewers see only:
  ```
  [BUSY · COMMITTED SLOT]
  Details confidential · Slot unavailable
  ```
- Private event titles, notes, and partner details remain completely confidential.
- Visitors can propose a plan in an open window through rate-limited `POST /api/book`, sending a pending request directly to your dashboard for one-click approval.

### 3. Authentication & Cookie-Backed Sessions
- **Email & WhatsApp Verification**: 6-digit OTP verification via Email or WhatsApp (using Supabase Phone Auth + Twilio WhatsApp).
- **Smart App Gating**:
  - Brand new visitors see the **Sign Up** screen by default.
  - Returning users who signed out or were inactive see the **Sign In** screen ("Welcome back").
- **Server & Proxy Session Refresh**: Authenticated sessions are securely stored in HTTP cookies via `@supabase/ssr` and refreshed transparently by Next.js 16 proxy routing (`src/proxy.ts`).
- **Onboarding Gate**: Enforces username and initial space setup before allowing access to main modules.

### 4. Multi-Space Architecture
- **Solo Space**: Private personal routines, gym sessions, solo meal prep, and personal wishlists.
- **Couple Space**: Shared date nights, household restocks, joint meal planning, and couple trip savings pots.
- **Circles & Groups**: Roommates, friend groups, camping trips, and board game nights.
- **Unified Life Radar**: View all commitments across all spaces on a single timeline.

### 5. Supermarket & Restock Sync
- High-contrast **Supermarket Mode** designed for walking the grocery aisles with oversized touch targets.
- Instant low-stock indicators and categorized pantry lists (Produce, Fridge, Pantry, Household, Snacks, Personal).
- One-click export to formatted WhatsApp grocery lists.

### 6. Meal Prep Journal
- Visual meal planner supporting custom meal types (Dinner, Brunch, Lunch, Prep, Custom) and flexible durations (This Week, Weekend Focus, 2 Weeks Rotation, Month Glance).
- Quick **+ To Restock** action to push missing ingredients directly into your grocery checklist.
- One-click export to formatted WhatsApp meal schedules.

### 7. Wishlist & Impulse-Buy Cooldown Timers
- Shared savings buckets with progress bars and quick-contribute buttons.
- 24h, 48h, and 72h cooldown timers on items to prevent buyer's remorse and curb impulse spending.

---

## Quick Start

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/wanjikubrians-khim/synk-app.git
cd synk-app
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and add your Supabase credentials:
```bash
cp .env.example .env.local
```

Edit `.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
```

### 3. Run Database Migrations
In your Supabase project's **SQL Editor**, execute the contents of [`supabase/schema.sql`](supabase/schema.sql).

### 4. Start Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Deploying to Vercel

> [!IMPORTANT]
> When adding `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_SUPABASE_URL` in Vercel:
> Select **Config** (not Secret) because variables with the `NEXT_PUBLIC_` prefix are bundled into client code for the browser.

For full deployment instructions, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Progressive Web App (PWA) Mobile Installation

- **iOS (Safari)**: Open the deployed website -> Tap **Share** -> Tap **Add to Home Screen**.
- **Android (Chrome)**: Open the deployed website -> Tap **Menu (Three Dots)** -> Tap **Install App / Add to Home screen**.
