import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SUPABASE_PROJECT_REF,
  DEFAULT_SUPABASE_PROJECT_URL,
  normalizeSupabaseProjectUrl,
  extractSupabaseProjectRef,
  isValidSupabaseAnonKey,
  describeSupabaseKeyIssue,
} from './stoicSupabaseConfig.ts';

test('normalizeSupabaseProjectUrl converts bare project ref IDs and strips trailing slashes', () => {
  assert.equal(normalizeSupabaseProjectUrl(DEFAULT_SUPABASE_PROJECT_REF), DEFAULT_SUPABASE_PROJECT_URL);
  assert.equal(
    normalizeSupabaseProjectUrl('https://huhzxxftqnuxjzskxkff.supabase.co/'),
    'https://huhzxxftqnuxjzskxkff.supabase.co'
  );
  assert.equal(normalizeSupabaseProjectUrl('http://insecure.supabase.co'), '');
  assert.equal(normalizeSupabaseProjectUrl('YOUR_SUPABASE_URL'), '');
  assert.equal(normalizeSupabaseProjectUrl(''), '');
});

test('extractSupabaseProjectRef reads ref ID from normalized Supabase HTTPS URL', () => {
  assert.equal(
    extractSupabaseProjectRef('https://huhzxxftqnuxjzskxkff.supabase.co'),
    'huhzxxftqnuxjzskxkff'
  );
  assert.equal(extractSupabaseProjectRef('https://custom.domain.com'), '');
});

test('isValidSupabaseAnonKey accepts real publishable/JWT keys and rejects project refs or secret keys', () => {
  const url = 'https://huhzxxftqnuxjzskxkff.supabase.co';
  assert.equal(isValidSupabaseAnonKey('sb_publishable_1234567890abcdef123456', url), true);
  assert.equal(isValidSupabaseAnonKey('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.sig1234', url), true);

  assert.equal(isValidSupabaseAnonKey('huhzxxftqnuxjzskxkff', url), false);
  assert.match(describeSupabaseKeyIssue('huhzxxftqnuxjzskxkff', url) || '', /project ref ID/i);

  assert.equal(isValidSupabaseAnonKey('sb_secret_super_sensitive_key', url), false);
  assert.match(describeSupabaseKeyIssue('sb_secret_super_sensitive_key', url) || '', /secret/i);

  assert.equal(isValidSupabaseAnonKey('', url), false);
  assert.equal(isValidSupabaseAnonKey('YOUR_SUPABASE_ANON_KEY', url), false);
});

import {
  SUPABASE_SCHEMA_MISSING_MESSAGE,
  isMissingSupabaseSchemaError,
  formatSupabaseError,
} from './stoicSupabaseConfig.ts';

test('isMissingSupabaseSchemaError detects missing tables and RPC functions accurately', () => {
  assert.equal(
    isMissingSupabaseSchemaError({
      code: 'PGRST205',
      message: "Could not find the table 'public.profiles' in the schema cache",
    }),
    true
  );
  assert.equal(
    isMissingSupabaseSchemaError({
      code: 'PGRST202',
      message: 'Could not find the function public.record_question_attempt in the schema cache',
    }),
    true
  );
  assert.equal(
    isMissingSupabaseSchemaError({
      code: '42P01',
      message: 'relation "public.study_notes" does not exist',
    }),
    true
  );
  assert.equal(
    isMissingSupabaseSchemaError({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid login credentials',
    }),
    false
  );
  assert.equal(
    formatSupabaseError({ code: 'PGRST205', message: 'table missing' }),
    SUPABASE_SCHEMA_MISSING_MESSAGE
  );
  assert.equal(
    formatSupabaseError({ code: '400', message: 'Invalid login credentials' }),
    'Invalid login credentials'
  );
});
