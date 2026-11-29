# Deployment Guide (Vercel & PWA)

This document provides instructions for deploying **Synk** to production on Vercel and configuring mobile installation for iOS and Android.

---

## 1. Deploying to Vercel

### Step 1: Push Repository to GitHub
Ensure all code is committed to your repository:
```bash
git push origin main
```

### Step 2: Import Project on Vercel
1. Log in to [Vercel](https://vercel.com).
2. Click **Add New... → Project**.
3. Import your GitHub repository (`wanjikubrians-khim/synk-app`).
4. Framework Preset: **Next.js**.

### Step 3: Configure Environment Variables

> [!IMPORTANT]
> When adding variables that start with `NEXT_PUBLIC_` in Vercel, you **MUST select `Config`** instead of `Secret`.
> `NEXT_PUBLIC_` variables are bundled into the client-side JavaScript by design. Vercel blocks saving them as `Secret` to prevent accidental credential leakage.

Configure the following variables under **Settings → Environment Variables**:

| Variable Name | Value | Type | Environments |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://your-project.supabase.co` | **Config** | Production, Preview, Development |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | **Config** | Production, Preview, Development |

*(Optional backward-compatibility alias)*:
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `your-legacy-key` | **Config** | Production, Preview, Development |

Click **Deploy**.

---

## 2. Mobile PWA Installation

Synk is preconfigured as a Progressive Web App (PWA) with manifest icons, standalone display mode, and safe-area insets.

### iOS (iPhone & iPad):
1. Open the deployed website in **Safari**.
2. Tap the **Share** button (box with an arrow pointing up) at the bottom.
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add** in the top right corner.
5. Synk now launches as a standalone full-screen native mobile application.

### Android:
1. Open the deployed website in **Google Chrome**.
2. Tap the **Three Dots** menu in the top right.
3. Tap **Install App** or **Add to Home screen**.
4. Confirm installation.
5. Synk installs directly to your home screen with full offline caching.

---

## 3. Post-Deployment Verification Checklist

- [ ] Visit the deployed URL: Verify that unauthenticated visitors are greeted with the **Sign Up** screen.
- [ ] Test Email or WhatsApp OTP verification.
- [ ] Complete onboarding and verify profile and couple space creation.
- [ ] Visit `/book/[username]` from an incognito window: Confirm that locked commitments display as `[BUSY · COMMITTED SLOT]` with private notes hidden.
- [ ] Test adding items to Restock, Meals, and Wishlist.
- [ ] Test WhatsApp export links for grocery lists and date invitations.
