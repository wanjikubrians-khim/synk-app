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

## 3b. Hardening Migration (required)

After `schema.sql`, run [`supabase/migrations/20261130000000_auth_backend_hardening.sql`](../supabase/migrations/20261130000000_auth_backend_hardening.sql) in the SQL Editor. It is idempotent. It replaces all RLS policies, fixes the signup trigger, adds `space_invitations`, and adds the RPCs the app calls:

| RPC | Who | Purpose |
| :--- | :--- | :--- |
| `create_space` | signed in | Create couple/circle space + owner membership |
| `invite_to_space` / `list_my_invitations` / `respond_to_invitation` | signed in | Consent-based invites |
| `join_space_by_code` / `leave_space` | signed in | Pair codes, leaving |
| `search_profiles` | signed in | Invite search (never returns emails) |
| `get_public_profile` / `get_public_busy_slots` / `request_booking` | anyone | `/book/[username]` |

## 3c. Auth URL Configuration (required)

Authentication -> URL Configuration:
- **Site URL**: your production URL
- **Redirect URLs**: `http://localhost:3000/auth/callback`, `https://<your-domain>/auth/callback`

Authentication -> Email Templates:
- **Confirm signup**: include `{{ .Token }}` so users can type the 6-digit code in the app (the link also works via `/auth/callback`).
- **Magic Link**: include `{{ .Token }}` (used by "sign in with code").
- **Reset Password**: keep `{{ .ConfirmationURL }}`; it lands on `/auth/callback` then `/auth/reset-password`.

Authentication -> Sessions: set the inactivity timeout here (e.g. 14 days). The old client-side "14-day timer" in localStorage was removed because it was not real security.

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
