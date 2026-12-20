# Stoic — Backend Setup & Zero-Cost Deployment Guide

This document contains the complete Supabase PostgreSQL schema, Row Level Security (RLS) policies, Razorpay webhook Edge Function, and zero-cost deployment steps for **Stoic**.

---

## 1. Environment Variables (Frontend Client & Backend Server)

Configure these environment variables in `.env` (or your hosting provider's Secrets):

```env
VITE_SUPABASE_URL="https://huhzxxftqnuxjzskxkff.supabase.co"
VITE_SUPABASE_ANON_KEY="sb_publishable_YOUR_REAL_KEY_HERE"

# Server-side Express routes (/api/supabase/*)
SUPABASE_URL="https://huhzxxftqnuxjzskxkff.supabase.co"
SUPABASE_PUBLISHABLE_KEY="sb_publishable_YOUR_REAL_KEY_HERE"
SUPABASE_SECRET_KEY="sb_secret_YOUR_SECRET_KEY_HERE"
SUPABASE_JWKS_URL="https://huhzxxftqnuxjzskxkff.supabase.co/auth/v1/.well-known/jwks.json"

VITE_RAZORPAY_1ST_YEAR_URL="https://rzp.io/l/YOUR_1ST_YEAR_PRO_LINK"
VITE_RAZORPAY_ALL_ACCESS_URL="https://rzp.io/l/YOUR_ALL_ACCESS_LINK"
```

> Copy your real **Publishable/Anon Key** (`sb_publishable_...` or legacy `eyJ...` JWT) from **Supabase Dashboard -> Project Settings -> API** (do **not** paste the 20-character project ref ID `huhzxxftqnuxjzskxkff` into the key field).

---

## 2. Supabase SQL Schema & Row Level Security

Run the complete idempotent script in [`db/supabase_schema.sql`](db/supabase_schema.sql) inside **Supabase Dashboard -> SQL Editor -> New Query**.

It creates and secures all 5 tables with strict Row Level Security (RLS):
- `public.profiles` (1:1 with `auth.users`, auto-created via trigger; `subscription_tier` protected from client self-upgrades)
- `public.study_notes` (owner-only CRUD)
- `public.study_progress` (owner-only quiz score tracking)
- `public.question_bank` (shared read for signed-in users, author-only edit/delete, atomic `record_question_attempt` RPC)
- `public.tutor_history` (owner-only tutor logs)

---

## 3. Razorpay Webhook Edge Function

Deploy in **Supabase -> Edge Functions -> `razorpay-webhook`** and add the secret `RAZORPAY_WEBHOOK_SECRET`:

```ts
// Deploy in Supabase -> Edge Functions -> 'razorpay-webhook'
// Add Secret: RAZORPAY_WEBHOOK_SECRET
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { crypto } from "https://deno.land/std@0.168.0/crypto/mod.ts";

serve(async (req) => {
  const signature = req.headers.get("x-razorpay-signature");
  const body = await req.text();
  const secret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET")!;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  const expectedSignature = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, "0")).join("");

  if (signature !== expectedSignature) {
    return new Response("Invalid signature", { status: 401 });
  }

  const event = JSON.parse(body);
  if (event.event === "payment.captured" || event.event === "subscription.charged") {
    const email = event.payload.payment.entity.email;
    const planTier = event.payload.payment.entity.notes?.tier || "all_access";

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const expiry = new Date();
    expiry.setDate(expiry.getDate() + 30);

    await supabase
      .from("profiles")
      .update({
        subscription_tier: planTier,
        subscription_expires_at: expiry.toISOString(),
      })
      .eq("email", email);
  }

  return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
});
```

---

## 4. Zero-Cost Deployment Checklist

1. Create free project on `supabase.com` -> Run SQL Schema -> Copy Project URL & Anon Key into app.
2. Deploy `razorpay-webhook` Edge Function -> Paste function URL into Razorpay Dashboard Webhooks.
3. Push updated Stoic app code to GitHub -> Import to Vercel for free HTTPS hosting.
4. Paste Vercel URL into `PWABuilder.com` to generate Android (`.apk`/`.aab`) and iOS packages.
