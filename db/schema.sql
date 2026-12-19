-- Production PostgreSQL Schema (optional horizontal-scale deployment blueprint)
-- Supports multi-instance traffic alongside shared Redis rate limiting / caching
-- and S3/R2 object storage for generated PDFs and study assets.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  display_name TEXT,
  plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'first_year', 'all_access')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS study_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  system_name TEXT NOT NULL DEFAULT 'Human Anatomy',
  content TEXT NOT NULL,
  source_object_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_study_notes_user_updated ON study_notes (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS tutor_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note_id UUID REFERENCES study_notes(id) ON DELETE SET NULL,
  mode TEXT NOT NULL CHECK (mode IN ('first_principles', 'simple', 'podcast', 'faqs', 'qa')),
  prompt_hash CHAR(64) NOT NULL,
  prompt_text TEXT NOT NULL,
  response_text TEXT NOT NULL,
  model_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tutor_history_user_created ON tutor_history (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tutor_history_prompt_hash ON tutor_history (prompt_hash);

CREATE TABLE IF NOT EXISTS mcq_pool (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  system_name TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'clinical',
  question_text TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_index SMALLINT NOT NULL CHECK (correct_index >= 0 AND correct_index <= 5),
  rationale TEXT NOT NULL,
  evidence TEXT,
  pearl TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mcq_pool_system_level ON mcq_pool (system_name, level);

CREATE TABLE IF NOT EXISTS mcq_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mcq_id UUID NOT NULL REFERENCES mcq_pool(id) ON DELETE CASCADE,
  selected_index SMALLINT NOT NULL,
  is_correct BOOLEAN NOT NULL,
  time_spent_ms INTEGER,
  answered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mcq_attempts_user_answered ON mcq_attempts (user_id, answered_at DESC);

CREATE TABLE IF NOT EXISTS workspace_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  environment_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  object_storage_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (environment_id, filename)
);
CREATE INDEX IF NOT EXISTS idx_workspace_files_expires ON workspace_files (expires_at);
