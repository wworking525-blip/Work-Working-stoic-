# Stoic — Backend Setup & Zero-Cost Deployment Guide

This document contains the complete Supabase PostgreSQL schema, Row Level Security (RLS) policies, Razorpay webhook Edge Function, and zero-cost deployment steps for **Stoic**.

---

## 1. Environment Variables (Frontend Client)

Configure these public client environment variables in `.env` (or your Vercel project settings):

```env
VITE_SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
VITE_SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"
VITE_RAZORPAY_1ST_YEAR_URL="https://rzp.io/l/YOUR_1ST_YEAR_PRO_LINK"
VITE_RAZORPAY_ALL_ACCESS_URL="https://rzp.io/l/YOUR_ALL_ACCESS_LINK"
```

---

## 2. Supabase SQL Schema & Row Level Security

Run this in **Supabase Dashboard -> SQL Editor**:

```sql
-- Run this in Supabase Dashboard -> SQL Editor:
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text,
  year_of_study text default '1st Year',
  subscription_tier text default 'free', -- 'free', '1st_year_pro', 'all_access'
  subscription_expires_at timestamptz,
  created_at timestamptz default now()
);

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create table public.question_bank (
  id uuid default gen_random_uuid() primary key,
  year_tag text not null,
  subject text not null,
  question_text text not null,
  options jsonb not null,
  correct_index int not null,
  explanation text,
  times_attempted int default 0,
  times_wrong int default 0,
  created_at timestamptz default now()
);

alter table public.profiles enable row level security;
alter table public.question_bank enable row level security;

create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);

create policy "Anyone logged in can read questions" on public.question_bank
  for select using (auth.role() = 'authenticated');

create policy "Users can contribute new parsed questions" on public.question_bank
  for insert with check (auth.role() = 'authenticated');
```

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
