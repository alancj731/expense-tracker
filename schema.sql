create extension if not exists pgcrypto;

-- Single-user app: auth is the APP_USERNAME / APP_PASSWORD pair in .env, so
-- receipts are not scoped to a user id.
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

-- Migration from the previous Supabase Auth setup:
-- drop trigger if exists on_auth_user_created on auth.users;
-- drop function if exists public.handle_new_user();
-- drop table if exists public.user_profiles;
-- alter table public.receipts drop column if exists user_id;
