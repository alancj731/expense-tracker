create extension if not exists pgcrypto;

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  image_path text not null,
  merchant_name text,
  receipt_date date,
  total_amount numeric(12, 2),
  created_at timestamptz not null default now()
);
