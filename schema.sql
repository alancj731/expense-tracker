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

-- Accounts live in Supabase Auth. A nullable owner preserves legacy rows, but
-- the app only creates and reads receipts with an authenticated owner.
create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  uid uuid,
  image_path text not null,
  merchant_name text,
  receipt_date date,
  total_amount numeric(12, 2),
  created_at timestamptz not null default now()
);

alter table public.receipts
  add column if not exists uid uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.receipts'::regclass
      and contype = 'f'
      and pg_get_constraintdef(oid) like 'FOREIGN KEY (uid) REFERENCES auth.users(id)%'
  ) then
    alter table public.receipts
      add constraint receipts_uid_fkey foreign key (uid) references auth.users(id);
  end if;
end
$$;

create index if not exists receipts_uid_created_at_idx
  on public.receipts (uid, created_at desc);

alter table public.receipts enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'receipts'
      and policyname = 'Users can manage their own receipts'
  ) then
    create policy "Users can manage their own receipts"
      on public.receipts
      for all
      to authenticated
      using (uid = auth.uid())
      with check (uid = auth.uid());
  end if;
end
$$;
