-- This file is the source of truth for the schema. The app also applies it at
-- startup (see src/lib/bootstrap.ts) when SUPABASE_DB_URL is set, so every
-- statement here must stay idempotent.

create extension if not exists pgcrypto;

-- Only the addresses listed here may create an account. The admin manages the
-- list from the dashboard; ADMIN_EMAIL is inserted automatically at startup.
create table if not exists public.allowed_emails (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);

-- Accounts live in Supabase Auth. Receipts are shared across the allowed
-- accounts rather than scoped per user.
create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  image_path text not null,
  merchant_name text,
  receipt_date date,
  total_amount numeric(12, 2),
  created_at timestamptz not null default now()
);

create index if not exists receipts_created_at_idx
  on public.receipts (created_at desc);
