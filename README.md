# Synk — Life, Date Commitment & Availability System

A modern, delightful, and engaging life management system designed to protect couple date commitments, balance solo focus routines, sync supermarket restocks in real-time, plan weekly dinners, and curb impulse buys with cooldown timers.

Built mobile-first as an installable Progressive Web App (PWA) for iOS and Android.

---

## Key Features

1. **Anti-Double-Booking Commitment Shield**:
   - Dates and priorities are protected with commitment badges (`LOCKED IN`, `SOFT PLAN`).
   - If you or anyone else attempts to schedule a plan over a locked date night or focus routine, the clash shield intercepts with an immediate warning.
   - Includes **Date Deck Roulette** to spontaneously pick date and activity ideas when decision paralysis hits.
   - Streak counter tracks consecutive dates honored without rescheduling.

2. **Public Availability & Privacy Shield (`/book/[username]`)**:
   - Shareable booking link where outside parties (friends, colleagues, dates) can check your open slots.
   - Any time you are committed to anything (a date night with your partner, workout, doctor visit), outside viewers see only:
     ```
     [BUSY · COMMITTED SLOT]
     Details confidential · Slot unavailable
     ```
   - Outside parties cannot see your private notes, location, or partner plans.
   - Visitors can propose a plan in an open window, sending a pending invite directly to your dashboard.

3. **Multi-Space Architecture (Solo, Couple & Circles)**:
   - **Solo Space**: Private personal routines, gym sessions, solo meal prep, and personal wishlists.
   - **Couple Space**: Shared date nights, household restocks, joint meal planning, and couple trip savings pots.
   - **Circles & Groups**: Roommates, friend groups, camping trips, and board game nights.
   - **Unified Life Radar**: View all commitments across all spaces on a single timeline.

4. **Supermarket & Restock Sync**:
   - High-contrast **Supermarket Mode** designed for walking the grocery aisles.
   - Instant low-stock indicators and categorized pantry lists (Produce, Dairy, Pantry, Household, Snacks, Personal).
   - Real-time updates so your partner at home can add an item while you are already at the store.

5. **Meal Prep Board & Direct Restock Push**:
   - 7-day visual meal planner for dinners and meal prep batches.
   - One-click button to push missing ingredients directly into your grocery restock checklist.

6. **Wishlist & Impulse-Buy Cooling Timers**:
   - Shared savings buckets with progress bars and quick-contribute buttons.
   - 24h, 48h, and 72h cooldown timers on items to prevent buyer's remorse and curb impulse spending.

---

## Getting Started

### 1. Fill in Supabase Credentials
Open [.env.local](file:///.env.local) and replace the placeholders with your Supabase credentials:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key-here
```

### 2. Run Database Migration
Navigate to your Supabase project's **SQL Editor** at [supabase.com/dashboard](https://supabase.com/dashboard) and paste the SQL script located in:
[`supabase/schema.sql`](file:///supabase/schema.sql)

This script automatically creates:
- `profiles`, `spaces`, `space_members`, `commitments`, `restock_items`, `meal_plans`, `wishlist_items`
- Row Level Security (RLS) policies
- Real-time WebSocket replication for instant live syncing
- The `get_public_busy_slots` PostgreSQL RPC function

### 3. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Install on Mobile (PWA)
- **iOS (Safari)**: Open the URL -> Tap the **Share** button -> Tap **Add to Home Screen**.
- **Android (Chrome)**: Open the URL -> Tap the **Three Dots** menu -> Tap **Install App / Add to Home screen**.
