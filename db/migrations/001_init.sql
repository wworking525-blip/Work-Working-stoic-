-- =============================================================================
-- STOIC / MedStudy-Interactive-Anatomy — Initial Supabase Schema & RLS (001)
-- =============================================================================
-- Notes:
--   - User IDs are stored as TEXT so they accommodate both Firebase Auth UIDs
--     (via Supabase Third-Party Auth JWT `sub`) and Supabase Auth UUIDs
--     (`auth.uid()::text`).
--   - `public.subscriptions` is strictly read-only for clients; all writes must
--     be executed server-side using the `service_role` key after verified
--     Stripe/Razorpay webhook confirmation.
-- =============================================================================

-- 1. Parent Users Table (FK target for all user-owned records)
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY CHECK (char_length(id) > 0 AND char_length(id) <= 128),
  email TEXT UNIQUE NOT NULL CHECK (char_length(email) > 0 AND char_length(email) <= 150),
  display_name TEXT NOT NULL DEFAULT 'Medical Scholar' CHECK (char_length(display_name) <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Study Notes
CREATE TABLE IF NOT EXISTS public.study_notes (
  id TEXT PRIMARY KEY CHECK (char_length(id) > 0 AND char_length(id) <= 128),
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) > 0 AND char_length(title) <= 200),
  content TEXT NOT NULL DEFAULT '' CHECK (char_length(content) <= 50000),
  category TEXT NOT NULL DEFAULT 'Anatomy' CHECK (char_length(category) <= 50),
  system TEXT NOT NULL DEFAULT 'general' CHECK (char_length(system) <= 50),
  tags TEXT[] NOT NULL DEFAULT '{}',
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  color TEXT NOT NULL DEFAULT '#e0e7ff' CHECK (char_length(color) <= 32),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Quiz Attempts
CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id TEXT PRIMARY KEY CHECK (char_length(id) > 0 AND char_length(id) <= 128),
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  topic TEXT NOT NULL DEFAULT 'General Anatomy' CHECK (char_length(topic) <= 150),
  system TEXT NOT NULL DEFAULT 'general' CHECK (char_length(system) <= 50),
  score INTEGER NOT NULL CHECK (score >= 0),
  total_questions INTEGER NOT NULL CHECK (total_questions > 0 AND total_questions <= 1000),
  percentage NUMERIC(5,2) NOT NULL CHECK (percentage >= 0 AND percentage <= 100),
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_quiz_score_le_total CHECK (score <= total_questions)
);

-- 4. Anatomical Bookmarks
CREATE TABLE IF NOT EXISTS public.bookmarks (
  id TEXT PRIMARY KEY CHECK (char_length(id) > 0 AND char_length(id) <= 128),
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  part_id TEXT NOT NULL CHECK (char_length(part_id) > 0 AND char_length(part_id) <= 100),
  part_name TEXT NOT NULL CHECK (char_length(part_name) > 0 AND char_length(part_name) <= 100),
  system TEXT NOT NULL DEFAULT 'general' CHECK (char_length(system) <= 50),
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_bookmarks_user_part UNIQUE (user_id, part_id)
);

-- 5. Subscriptions (server-managed; clients can only read their own record)
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id TEXT PRIMARY KEY CHECK (char_length(id) > 0 AND char_length(id) <= 128),
  user_id TEXT NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE CHECK (char_length(email) > 0 AND char_length(email) <= 150),
  is_pro BOOLEAN NOT NULL DEFAULT FALSE,
  tier TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'pro', 'institutional')),
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  expiry TIMESTAMPTZ,
  tx_id TEXT CHECK (tx_id IS NULL OR char_length(tx_id) <= 128),
  amount TEXT CHECK (amount IS NULL OR char_length(amount) <= 64),
  status TEXT NOT NULL DEFAULT 'inactive' CHECK (status IN ('active', 'cancelled', 'expired', 'inactive')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- Secondary Indexes
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_study_notes_user_created
  ON public.study_notes (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_study_notes_user_system
  ON public.study_notes (user_id, system);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_created
  ON public.quiz_attempts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_system
  ON public.quiz_attempts (user_id, system);

CREATE INDEX IF NOT EXISTS idx_bookmarks_user_part
  ON public.bookmarks (user_id, part_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user_created
  ON public.bookmarks (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_subscriptions_email
  ON public.subscriptions (email);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id
  ON public.subscriptions (user_id);

-- =============================================================================
-- Row Level Security (RLS)
-- =============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- users policies
DROP POLICY IF EXISTS users_select_own ON public.users;
CREATE POLICY users_select_own ON public.users
  FOR SELECT USING (auth.uid()::text = id);

DROP POLICY IF EXISTS users_insert_own ON public.users;
CREATE POLICY users_insert_own ON public.users
  FOR INSERT WITH CHECK (auth.uid()::text = id);

DROP POLICY IF EXISTS users_update_own ON public.users;
CREATE POLICY users_update_own ON public.users
  FOR UPDATE USING (auth.uid()::text = id)
  WITH CHECK (auth.uid()::text = id);

-- study_notes policies
DROP POLICY IF EXISTS study_notes_select_own ON public.study_notes;
CREATE POLICY study_notes_select_own ON public.study_notes
  FOR SELECT USING (auth.uid()::text = user_id);

DROP POLICY IF EXISTS study_notes_insert_own ON public.study_notes;
CREATE POLICY study_notes_insert_own ON public.study_notes
  FOR INSERT WITH CHECK (auth.uid()::text = user_id);

DROP POLICY IF EXISTS study_notes_update_own ON public.study_notes;
CREATE POLICY study_notes_update_own ON public.study_notes
  FOR UPDATE USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

DROP POLICY IF EXISTS study_notes_delete_own ON public.study_notes;
CREATE POLICY study_notes_delete_own ON public.study_notes
  FOR DELETE USING (auth.uid()::text = user_id);

-- quiz_attempts policies
DROP POLICY IF EXISTS quiz_attempts_select_own ON public.quiz_attempts;
CREATE POLICY quiz_attempts_select_own ON public.quiz_attempts
  FOR SELECT USING (auth.uid()::text = user_id);

DROP POLICY IF EXISTS quiz_attempts_insert_own ON public.quiz_attempts;
CREATE POLICY quiz_attempts_insert_own ON public.quiz_attempts
  FOR INSERT WITH CHECK (auth.uid()::text = user_id);

DROP POLICY IF EXISTS quiz_attempts_delete_own ON public.quiz_attempts;
CREATE POLICY quiz_attempts_delete_own ON public.quiz_attempts
  FOR DELETE USING (auth.uid()::text = user_id);

-- bookmarks policies
DROP POLICY IF EXISTS bookmarks_select_own ON public.bookmarks;
CREATE POLICY bookmarks_select_own ON public.bookmarks
  FOR SELECT USING (auth.uid()::text = user_id);

DROP POLICY IF EXISTS bookmarks_insert_own ON public.bookmarks;
CREATE POLICY bookmarks_insert_own ON public.bookmarks
  FOR INSERT WITH CHECK (auth.uid()::text = user_id);

DROP POLICY IF EXISTS bookmarks_update_own ON public.bookmarks;
CREATE POLICY bookmarks_update_own ON public.bookmarks
  FOR UPDATE USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

DROP POLICY IF EXISTS bookmarks_delete_own ON public.bookmarks;
CREATE POLICY bookmarks_delete_own ON public.bookmarks
  FOR DELETE USING (auth.uid()::text = user_id);

-- subscriptions policies (read-only for authenticated owner; writes require service_role)
DROP POLICY IF EXISTS subscriptions_select_own ON public.subscriptions;
CREATE POLICY subscriptions_select_own ON public.subscriptions
  FOR SELECT USING (auth.uid()::text = user_id);
