-- ============================================================================
-- STOIC — Step 2 Additive Migration: Safe Auth, Profiles & Reinstall-Proof Sync
-- Project: jcobmmvwuaxzggzlobbc (https://jcobmmvwuaxzggzlobbc.supabase.co)
-- Safe to run multiple times (idempotent). Does NOT delete existing data.
-- Run once in: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES (1:1 with auth.users; supports optional Instagram handle & streaks)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text,
  full_name text,
  display_name text,
  instagram_handle text,
  year_of_study text not null default '1st Year',
  onboarding_answers jsonb not null default '{}'::jsonb,
  streak_days integer not null default 0 check (streak_days >= 0),
  longest_streak integer not null default 0 check (longest_streak >= 0),
  last_study_date date,
  points integer not null default 0 check (points >= 0),
  subscription_tier text not null default 'free'
    check (subscription_tier in ('free', '1st_year_pro', 'all_access')),
  subscription_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safely add Step 2 columns if profiles table already existed from 001 / supabase_schema.sql
alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists instagram_handle text;
alter table public.profiles add column if not exists onboarding_answers jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists streak_days integer not null default 0;
alter table public.profiles add column if not exists longest_streak integer not null default 0;
alter table public.profiles add column if not exists last_study_date date;
alter table public.profiles add column if not exists points integer not null default 0;

-- Guard optional Instagram handle length & format (allow null/empty or valid handle <= 30 chars)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_instagram_handle_format'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_instagram_handle_format
      check (
        instagram_handle is null
        or instagram_handle = ''
        or (char_length(instagram_handle) <= 30 and instagram_handle ~ '^[A-Za-z0-9._]+$')
      );
  end if;
end $$;

-- Ensure signup trigger always creates/updates profile safely
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (
    id,
    email,
    full_name,
    display_name,
    instagram_handle,
    year_of_study
  )
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'instagram_handle', ''), '^@+', ''), ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'year_of_study', ''), '1st Year')
  )
  on conflict (id) do update
    set email = excluded.email,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Protect subscription fields from browser edits & keep streak/points non-decreasing on conflicts
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
as $$
begin
  if current_setting('request.jwt.claim.role', true) in ('authenticated', 'anon') then
    new.subscription_tier := old.subscription_tier;
    new.subscription_expires_at := old.subscription_expires_at;
    -- Non-overwriting protection: flaky mobile sync can never decrease total points or longest streak
    new.points := greatest(coalesce(old.points, 0), coalesce(new.points, 0));
    new.longest_streak := greatest(coalesce(old.longest_streak, 0), coalesce(new.longest_streak, 0));
    new.streak_days := greatest(coalesce(old.streak_days, 0), coalesce(new.streak_days, 0));
    -- Keep existing onboarding keys unless explicitly updated
    new.onboarding_answers := coalesce(old.onboarding_answers, '{}'::jsonb) || coalesce(new.onboarding_answers, '{}'::jsonb);
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_subscription on public.profiles;
drop trigger if exists trg_protect_profile_fields on public.profiles;
create trigger trg_protect_profile_fields
  before update on public.profiles
  for each row execute procedure public.protect_profile_fields();

-- ----------------------------------------------------------------------------
-- 2. STUDY CHECK-INS (append-only, idempotent via unique client_event_id UUID)
-- ----------------------------------------------------------------------------
create table if not exists public.study_checkins (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  client_event_id uuid not null unique,
  study_date date not null,
  source text not null default 'app'
    check (source in ('app', 'anatomy_3d', 'quiz', 'study_card', 'tutor', 'papers')),
  points_awarded integer not null default 0 check (points_awarded >= 0 and points_awarded <= 500),
  created_at timestamptz not null default now()
);

create index if not exists idx_study_checkins_user_date
  on public.study_checkins (user_id, study_date desc);

-- ----------------------------------------------------------------------------
-- 3. QUIZ ATTEMPTS (append-only, idempotent via unique attempt_id)
-- ----------------------------------------------------------------------------
create table if not exists public.quiz_attempts (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  attempt_id text not null unique check (char_length(attempt_id) between 4 and 120),
  topic text not null check (char_length(topic) <= 200),
  system_tag text not null default 'general' check (char_length(system_tag) <= 80),
  score integer not null check (score >= 0),
  total_questions integer not null check (total_questions > 0),
  percentage integer not null check (percentage >= 0 and percentage <= 100),
  details jsonb not null default '{}'::jsonb,
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_quiz_attempts_user_completed
  on public.quiz_attempts (user_id, completed_at desc);

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) — Private per student, append-only progress
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.study_checkins enable row level security;
alter table public.quiz_attempts enable row level security;

-- profiles: owner-only SELECT, INSERT, UPDATE
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check (
    auth.uid() = id
    and subscription_tier = 'free'
    and subscription_expires_at is null
  );

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- study_checkins: owner-only SELECT & INSERT (no UPDATE/DELETE = append-only)
drop policy if exists "Users can view own study checkins" on public.study_checkins;
create policy "Users can view own study checkins"
  on public.study_checkins for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own study checkins" on public.study_checkins;
create policy "Users can insert own study checkins"
  on public.study_checkins for insert
  to authenticated
  with check (auth.uid() = user_id);

-- quiz_attempts: owner-only SELECT & INSERT (no UPDATE/DELETE = append-only)
drop policy if exists "Users can view own quiz attempts" on public.quiz_attempts;
create policy "Users can view own quiz attempts"
  on public.quiz_attempts for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own quiz attempts" on public.quiz_attempts;
create policy "Users can insert own quiz attempts"
  on public.quiz_attempts for insert
  to authenticated
  with check (auth.uid() = user_id);

-- Refresh PostgREST schema cache so new tables & columns are live immediately
notify pgrst, 'reload schema';
