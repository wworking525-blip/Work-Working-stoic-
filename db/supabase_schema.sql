-- ============================================================================
-- STOIC — Complete Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Project: jcobmmvwuaxzggzlobbc (https://jcobmmvwuaxzggzlobbc.supabase.co)
-- Run this entire script once in: Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES (synced 1:1 with auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text,
  full_name text,
  year_of_study text not null default '1st Year',
  subscription_tier text not null default 'free'
    check (subscription_tier in ('free', '1st_year_pro', 'all_access')),
  subscription_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Automatically create a profile row when a user signs up via Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, year_of_study)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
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

-- Prevent authenticated browser clients from self-upgrading subscription_tier or expiry
create or replace function public.protect_profile_subscription_fields()
returns trigger
language plpgsql
as $$
begin
  if current_setting('request.jwt.claim.role', true) in ('authenticated', 'anon') then
    new.subscription_tier := old.subscription_tier;
    new.subscription_expires_at := old.subscription_expires_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_subscription on public.profiles;
create trigger trg_protect_profile_subscription
  before update on public.profiles
  for each row execute procedure public.protect_profile_subscription_fields();

-- ----------------------------------------------------------------------------
-- 2. STUDY NOTES (per-user notes, synced from frontend & /api/supabase/notes)
-- ----------------------------------------------------------------------------
create table if not exists public.study_notes (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users on delete cascade,
  title text not null check (char_length(title) <= 200),
  content text not null check (char_length(content) <= 100000),
  system_tag text not null default 'general',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_study_notes_user_updated
  on public.study_notes (user_id, updated_at desc);

-- ----------------------------------------------------------------------------
-- 3. STUDY PROGRESS (quiz scores & topic progress, synced via /api/supabase/progress)
-- ----------------------------------------------------------------------------
create table if not exists public.study_progress (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users on delete cascade,
  topic text not null check (char_length(topic) <= 160),
  score integer not null check (score >= 0),
  total_questions integer not null default 10 check (total_questions > 0),
  recorded_at timestamptz not null default now()
);

create index if not exists idx_study_progress_user_recorded
  on public.study_progress (user_id, recorded_at desc);

-- ----------------------------------------------------------------------------
-- 4. QUESTION BANK (shared high-yield MCQs contributed by signed-in students)
-- ----------------------------------------------------------------------------
create table if not exists public.question_bank (
  id uuid default gen_random_uuid() primary key,
  created_by uuid references auth.users on delete set null default auth.uid(),
  year_tag text not null default '1st Year',
  subject text not null default 'General Medicine',
  question_text text not null check (char_length(question_text) <= 2000),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) >= 2),
  correct_index integer not null check (correct_index >= 0 and correct_index <= 5),
  explanation text not null default '',
  times_attempted integer not null default 0 check (times_attempted >= 0),
  times_wrong integer not null default 0 check (times_wrong >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_question_bank_subject_wrong
  on public.question_bank (subject, times_wrong desc);

-- Atomic RPC so signed-in users can record MCQ attempt counts without broad UPDATE access
create or replace function public.record_question_attempt(
  p_question_id uuid,
  p_was_wrong boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.question_bank
  set
    times_attempted = times_attempted + 1,
    times_wrong = times_wrong + case when p_was_wrong then 1 else 0 end
  where id = p_question_id;
end;
$$;

revoke all on function public.record_question_attempt(uuid, boolean) from public, anon;
grant execute on function public.record_question_attempt(uuid, boolean) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. TUTOR HISTORY (private per-user Q&A / study mode logs)
-- ----------------------------------------------------------------------------
create table if not exists public.tutor_history (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users on delete cascade,
  mode text not null default 'qa'
    check (mode in ('first_principles', 'simple', 'podcast', 'faqs', 'qa')),
  system_tag text not null default 'general',
  prompt_text text not null check (char_length(prompt_text) <= 10000),
  response_text text not null check (char_length(response_text) <= 50000),
  created_at timestamptz not null default now()
);

create index if not exists idx_tutor_history_user_created
  on public.tutor_history (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.study_notes enable row level security;
alter table public.study_progress enable row level security;
alter table public.question_bank enable row level security;
alter table public.tutor_history enable row level security;

-- profiles: users can view and update ONLY their own row (subscription fields protected by trigger)
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check (
    auth.uid() = id
    and subscription_tier = 'free'
    and subscription_expires_at is null
  );

-- study_notes: strict owner-only CRUD
drop policy if exists "Users can view own study notes" on public.study_notes;
create policy "Users can view own study notes"
  on public.study_notes for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own study notes" on public.study_notes;
create policy "Users can insert own study notes"
  on public.study_notes for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own study notes" on public.study_notes;
create policy "Users can update own study notes"
  on public.study_notes for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own study notes" on public.study_notes;
create policy "Users can delete own study notes"
  on public.study_notes for delete
  to authenticated
  using (auth.uid() = user_id);

-- study_progress: strict owner-only CRUD
drop policy if exists "Users can view own study progress" on public.study_progress;
create policy "Users can view own study progress"
  on public.study_progress for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own study progress" on public.study_progress;
create policy "Users can insert own study progress"
  on public.study_progress for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own study progress" on public.study_progress;
create policy "Users can delete own study progress"
  on public.study_progress for delete
  to authenticated
  using (auth.uid() = user_id);

-- question_bank: authenticated users can read shared MCQs and contribute their own;
-- only the author can edit/delete their question (attempt counts use record_question_attempt RPC)
drop policy if exists "Authenticated users can read question bank" on public.question_bank;
create policy "Authenticated users can read question bank"
  on public.question_bank for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can contribute questions" on public.question_bank;
create policy "Authenticated users can contribute questions"
  on public.question_bank for insert
  to authenticated
  with check (created_by = auth.uid());

drop policy if exists "Authors can update own questions" on public.question_bank;
create policy "Authors can update own questions"
  on public.question_bank for update
  to authenticated
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

drop policy if exists "Authors can delete own questions" on public.question_bank;
create policy "Authors can delete own questions"
  on public.question_bank for delete
  to authenticated
  using (created_by = auth.uid());

-- tutor_history: strict owner-only CRUD
drop policy if exists "Users can view own tutor history" on public.tutor_history;
create policy "Users can view own tutor history"
  on public.tutor_history for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own tutor history" on public.tutor_history;
create policy "Users can insert own tutor history"
  on public.tutor_history for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own tutor history" on public.tutor_history;
create policy "Users can delete own tutor history"
  on public.tutor_history for delete
  to authenticated
  using (auth.uid() = user_id);

-- Refresh PostgREST schema cache immediately so tables & RPCs are live right away
notify pgrst, 'reload schema';
