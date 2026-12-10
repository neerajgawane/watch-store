# Chrono Atelier — Minimalist Luxury Watch Store

A clean, Louis Vuitton–inspired minimalist watch store built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **Prisma + PostgreSQL**, and **Razorpay** (with server-side signature verification, webhooks, and atomic stock locking).

## Features
- **Minimalist Luxury Storefront (`/` & `/watches/[slug]`):** Warm neutral studio product grid, hover secondary views, movement filters, and INR (`₹`) pricing.
- **Zero-Loophole Razorpay Checkout (`/checkout`):**
  - Prices are always fetched from PostgreSQL on the server (never trusted from the browser).
  - Atomic stock decrement inside a `prisma.$transaction`.
  - Dual verification: HMAC-SHA256 Checkout Callback + Razorpay Webhook (`/api/webhooks/razorpay`).
- **Full Customer & Payment History (`/orders`):** Tracks every user's registration method, login events, order snapshots, and every payment attempt (including failed/retried attempts).
- **Admin Console (`/admin`):** Add/edit watches, upload photos (Supabase Storage or direct URLs), update prices/stock, manage order statuses, and inspect customer/payment ledgers.

## Quick Setup

1. **Configure Environment:**
   ```bash
   cp .env.example .env
   ```
   Fill in `DATABASE_URL` (Supabase or Railway PostgreSQL), `AUTH_SECRET`, and your Razorpay keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_WEBHOOK_SECRET`).

2. **Push Schema & Seed Sample Watches + Admin User:**
   ```bash
   npx prisma db push
   SEED_ADMIN_PASSWORD="YourStrongPassword123!" npx tsx prisma/seed.ts
   ```
   *(Default seeded admin email: `admin@chronoatelier.in` — change password after first login!)*

3. **Run Locally:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).
