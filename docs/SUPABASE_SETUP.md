# Supabase Setup & Configuration Guide

This guide details setting up the Supabase backend for **Synk**, including PostgreSQL database schema, Row Level Security (RLS) policies, Realtime publications, and WhatsApp OTP verification.

---

## 1. Project Initialization

1. Create a new project at [supabase.com](https://supabase.com/dashboard).
2. Note your **Project URL** and **API Keys** under **Project Settings → API Keys**.

---

## 2. API Keys Configuration (Modern Standard)

Supabase has transitioned to modern Publishable and Secret keys:

| Key Type | Dashboard Name | Environment Variable | Usage |
| :--- | :--- | :--- | :--- |
| **Publishable Key** | `sb_publishable_...` | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public browser client (Safe with RLS) |
| **Secret Key** | `sb_secret_...` | `SUPABASE_SECRET_KEY` | Server-only admin routines (Never expose to browser) |

In your local `.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
```

---

## 3. Database Schema Migration

Navigate to **SQL Editor** in the Supabase Dashboard and run the entire SQL script from [`supabase/schema.sql`](file:///home/khim/Desktop/schedule-tracker/supabase/schema.sql):

### Core Tables Created:
1. **`public.profiles`**: Extends `auth.users` with `username`, `full_name`, `avatar_url`, and `tagline`.
2. **`public.spaces`**: Handles `personal`, `couple`, and `circle` spaces with unique invite codes.
3. **`public.space_members`**: Tracks membership and role (`owner` vs `member`).
4. **`public.commitments`**: Stores scheduled date nights and solo routines with statuses (`locked`, `soft`, `pending`) and visibility (`space`, `busy_only`, `private`).
5. **`public.restock_items`**: Pantry and grocery tracking with category, quantity, and `is_low` flag.
6. **`public.meal_plans`**: Meal calendar supporting customized meal types and recipes.
7. **`public.wishlist_items`**: Financial targets and impulse-buy cooldown timestamps.

### Functions & Triggers:
- **`public.handle_new_user()`**: Trigger on `auth.users` that automatically creates a profile and initializes a default personal space on signup.
- **`public.get_public_busy_slots()`**: High-performance PostgreSQL RPC function that returns only busy time slots (`BUSY`) for external booking links without exposing event titles or notes.

---

## 4. WhatsApp & Email Authentication Setup

### A. Email OTP (Passwordless 6-Digit Code)
1. In Supabase Dashboard, go to **Authentication → Providers → Email**.
2. Enable Email provider.
3. Toggle **Confirm email** ON.
4. Users receive a 6-digit verification code directly in their inbox.

### B. WhatsApp Phone Verification (via Twilio)
To enable real WhatsApp OTP verification:
1. Create a [Twilio Account](https://www.twilio.com) and enable the **WhatsApp Sandbox** or register a Twilio WhatsApp Sender.
2. In Supabase Dashboard, navigate to **Authentication → Providers → Phone**.
3. Toggle Phone provider **ON**.
4. Set SMS Provider to **Twilio**.
5. Enter your Twilio credentials:
   - **Twilio Account SID**
   - **Twilio Auth Token**
   - **Twilio Message Service SID** or WhatsApp Sender number
6. Under WhatsApp options, toggle **Enable WhatsApp**.
7. When users sign up via WhatsApp, Supabase sends the 6-digit verification code directly to their WhatsApp chat via the Twilio Messaging API.

---

## 5. Realtime Sync Configuration

Under **Database → Replication**:
Ensure the following tables have Realtime enabled:
- `commitments`
- `restock_items`
- `meal_plans`
- `wishlist_items`

This allows partner devices to update instantly without manual refreshing when an item is added or checked off.
