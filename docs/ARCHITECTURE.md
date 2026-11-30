# Architecture & Engineering Specifications

This document outlines the architectural patterns, security controls, state management, and algorithmic foundations of **Synk**.

---

## 1. System Architecture Overview

Synk follows a mobile-first, decentralized state model designed for high responsiveness, offline resilience, and confidential multi-space planning:

```
[Browser / Client (PWA)]
   ├── Next.js 16 App Router (Turbopack, Server & Client Components)
   ├── src/proxy.ts (Session refresh proxy via @supabase/ssr)
   ├── SynkProvider (React Context + Local Storage cache + Supabase Realtime)
   │     ├── Clash Detector Engine (Anti-double-booking shield)
   │     ├── WhatsApp Deep-Link Formatter (wa.me payload generator)
   │     ├── Onboarding Gate (Profile and personal space validation)
   │     └── Dynamic Space Routing (Couple, Personal, Circle)
   │
[Supabase Backend]
   ├── PostgreSQL 16 + RLS (Row Level Security & hardened helper functions)
   ├── Supabase Auth (Email OTP + Phone/WhatsApp via Twilio)
   └── Realtime WebSocket Engine (State broadcast)
```

---

## 2. Anti-Double-Booking Clash Detection Engine

The core scheduling algorithm [`src/lib/clash-detector.ts`](file:///home/khim/Desktop/schedule-tracker/src/lib/clash-detector.ts) prevents accidental scheduling conflicts across disconnected spaces (for example, scheduling a friend game night during an already locked-in partner date night).

### Algorithm:
Given a proposed commitment window $[T_{\text{start}}, T_{\text{end}}]$:

1. Retrieve all existing commitments $C$ across **all** user spaces (including personal routines, gym sessions, and partner dates).
2. Filter for active commitments where:
   $$\text{status} \in \{\text{'locked'}, \text{'pending'}\}$$
3. Check for temporal overlap:
   $$\text{overlap} = (T_{\text{start}} < C_{\text{end}}) \land (T_{\text{end}} > C_{\text{start}})$$
4. If an overlap is intercepted:
   - Identify the conflicting space (for example, couple space or circle space).
   - Construct a user-facing clash alert detailing the conflict.
   - Halt addition unless the user explicitly triggers an override.

---

## 3. Public Availability Shield Architecture

External booking is handled via dynamic route [`src/app/book/[username]/page.tsx`](file:///home/khim/Desktop/schedule-tracker/src/app/book/[username]/page.tsx):

1. External parties load `/book/[username]` to check open windows.
2. The page invokes the PostgreSQL RPC function `get_public_busy_slots(target_username, start, end)`.
3. The server queries only timestamps of committed slots:
   - Event titles, descriptions, locations, and partner names are never queried or returned to the browser.
   - Every conflicting slot is masked with the uniform placeholder:
     ```
     [BUSY · COMMITTED SLOT]
     Details confidential · Slot unavailable
     ```
4. Outside parties propose tentative times in open slots through `POST /api/book`.
5. The API route extracts client IP addresses (handling `x-forwarded-for` and `x-real-ip`) and enforces rate limiting (sliding window with Upstash Redis or in-memory fallback) before delegating to the atomic PostgreSQL `request_booking` RPC.
6. Approved booking requests appear in the dashboard timeline with `status: 'pending'`, proposer attribution (`proposer_name`), and one-click Approve / Decline actions.

---

## 4. WhatsApp Deep-Link Protocol

To avoid requiring third-party messaging bot permissions or invasive integrations, Synk generates standard RFC 3986 compliant `https://wa.me` URL schemes in [`src/lib/whatsapp.ts`](file:///home/khim/Desktop/schedule-tracker/src/lib/whatsapp.ts):

- **Date Invitations**: Formats partner name, date, time, and location into a pre-composed WhatsApp message.
- **Nudge Reminders**: Generates a gentle check-in nudge for upcoming dates.
- **Grocery Restock**: Groups low-stock items into an organized checklist for supermarket trips.
- **Meal Journal**: Formats upcoming dinners and brunches for weekly review.

---

## 5. Authentication, Proxy Refresh & Onboarding Lifecycle

Synk uses `@supabase/ssr` with cookie-backed sessions. The Supabase auth token is stored in HTTP cookies and transparently refreshed on each request by Next.js 16 proxy routing (`src/proxy.ts`). Client state relies on Supabase Auth as the single source of truth; no local storage timer determines authentication status.

```
[Incoming Request]
    │
    ├── src/proxy.ts (Next.js 16 proxy refreshes Supabase session cookies)
    │
    ▼
[Client SynkProvider]
    │
    ├── Is Auth Ready? ── No ──► [Porcelain Splash Spinner]
    │        │ Yes
    ├── Is Authenticated? ── No ──► [AuthScreen Gate]
    │        │                           ├── No Prior Account ──► [Sign Up Flow]
    │        │                           └── Returning User ────► [Sign In Flow]
    │        │                                                      │
    │        │                                              (6-digit OTP Code)
    │        │                                                      │
    │        │                                                      ▼
    │        ├── Needs Onboarding? ── Yes ──────────────────► [Profile Setup]
    │        │        │ No
    ▼        ▼        ▼
[Dashboard Active (Realtime Subscriptions)]
```

### Session Lifecycle and Security Controls:
- **Cookie-Based Sessions**: Managed by `@supabase/ssr`. Cookies are updated and persisted seamlessly across navigation and app restarts.
- **Proxy Session Refresh (`src/proxy.ts`)**: Runs on incoming Next.js requests to refresh expired access tokens using the refresh token before route rendering.
- **Onboarding Gate (`needsOnboarding`)**: Verifies that a signed-in user has completed profile setup (username and default space) before unlocking main dashboard navigation.
- **Inactivity and Expiry**: Session lifetimes and refresh token revocation are enforced centrally by Supabase Auth backend configuration rather than client-side timer heuristics.
