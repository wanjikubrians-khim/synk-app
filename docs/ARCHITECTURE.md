# Architecture & Engineering Specifications

This document outlines the architectural patterns, security controls, state management, and algorithmic foundations of **Synk**.

---

## 1. System Architecture Overview

Synk follows a mobile-first, decentralized state model designed for high responsiveness, offline resilience, and confidential multi-space planning:

```
[Browser / Client (PWA)]
   ├── Next.js 16 App Router (Turbopack, Server & Client Components)
   ├── SynkProvider (React Context + Local Storage + Supabase Realtime)
   │     ├── Clash Detector Engine (Anti-double-booking shield)
   │     ├── WhatsApp Deep-Link Formatter (wa.me payload generator)
   │     ├── Session Inactivity Watchdog (14-day timeout lifecycle)
   │     └── Dynamic Space Routing (Couple, Solo, Circle)
   │
[Supabase Backend]
   ├── PostgreSQL 15 + RLS (Row Level Security)
   ├── Supabase Auth (Email OTP + Phone/WhatsApp via Twilio)
   └── Realtime WebSocket Engine (State broadcast)
```

---

## 2. Anti-Double-Booking Clash Detection Engine

The core scheduling algorithm [`src/lib/clash-detector.ts`](file:///home/khim/Desktop/schedule-tracker/src/lib/clash-detector.ts) prevents accidental scheduling conflicts across disconnected spaces (e.g. scheduling a friend game night during an already locked-in partner date night).

### Algorithm:
Given a proposed commitment window $[T_{\text{start}}, T_{\text{end}}]$:

1. Retrieve all existing commitments $C$ across **all** user spaces (including personal routines, gym sessions, and partner dates).
2. Filter for active commitments where:
   $$\text{status} \in \{\text{'locked'}, \text{'pending'}\}$$
3. Check for temporal overlap:
   $$\text{overlap} = (T_{\text{start}} < C_{\text{end}}) \land (T_{\text{end}} > C_{\text{start}})$$
4. If an overlap is intercepted:
   - Identify the conflicting space (e.g. "Us (Couple Space)").
   - Construct a user-facing clash alert detailing the conflict.
   - Halt addition unless the user explicitly triggers an override.

---

## 3. Public Availability Shield Architecture

External booking is handled via dynamic route [`src/app/book/[username]/page.tsx`](file:///home/khim/Desktop/schedule-tracker/src/app/book/[username]/page.tsx):

1. External parties load `/book/[username]` to check open windows.
2. The page invokes the PostgreSQL RPC function `get_public_busy_slots(target_username, start, end)`.
3. The server queries only timestamps of committed slots:
   - Event titles, descriptions, locations, and partner names are **never** queried or returned to the browser.
   - Every conflicting slot is masked with the uniform placeholder:
     ```
     [BUSY · COMMITTED SLOT]
     Details confidential · Slot unavailable
     ```
4. Outside parties can propose tentative times in open slots, which appear on the dashboard as `status: 'pending'` for user approval.

---

## 4. WhatsApp Deep-Link Protocol

To avoid requiring third-party messaging bot permissions or invasive integrations, Synk generates standard RFC 3986 compliant `https://wa.me` URL schemes in [`src/lib/whatsapp.ts`](file:///home/khim/Desktop/schedule-tracker/src/lib/whatsapp.ts):

- **Date Invitations**: Formats partner name, date, time, and location into a pre-composed WhatsApp message.
- **Nudge Reminders**: Generates a gentle check-in nudge for upcoming dates.
- **Grocery Restock**: Groups low-stock items into an organized checklist for supermarket trips.
- **Meal Journal**: Formats upcoming dinners and brunches for weekly review.

---

## 5. Authentication & Inactivity Lifecycle

```
[Visit Page]
    │
    ├── Is Auth Ready? ── No ──► [Porcelain Splash Spinner]
    │        │ Yes
    ├── Is Authenticated? ── No ──► [AuthScreen Gate]
    │        │                           ├── No Account? ──► [Sign Up Flow]
    │        │                           └── Had Account? ─► [Sign In Flow]
    │        │                                     │
    │        │                              (6-digit OTP Code)
    │        │                                     │
    │        └─────────────────────────────────────┘
    ▼
[Dashboard Active]
    │
    ├── Updates synk_auth_session_v2 { lastActiveAt: Date.now() }
    └── If idle > 14 days ──► Session expires ──► [Sign In Screen]
```
