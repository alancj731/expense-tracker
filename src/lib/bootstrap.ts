import { findUserByEmail } from "./authUsers";
import { assertServerEnv, getAdminEmail, getAdminPassword } from "./env";
import { supabaseAdmin } from "./supabaseAdmin";

// Keep in sync with schema.sql. It lives here as well so the app can apply it
// at startup without shipping the .sql file into the runtime image.
const SCHEMA_STATEMENTS = [
  `create extension if not exists pgcrypto`,
  `create table if not exists public.allowed_emails (
     id uuid primary key default gen_random_uuid(),
     email text not null unique,
     created_at timestamptz not null default now()
  )`,
  `create table if not exists public.receipts (
     id uuid primary key default gen_random_uuid(),
     uid uuid,
     image_path text not null,
     merchant_name text,
     receipt_date date,
     total_amount numeric(12, 2),
     created_at timestamptz not null default now()
   )`,
  `alter table public.receipts add column if not exists uid uuid`,
  `do $$
   begin
     if not exists (
       select 1 from pg_constraint
       where conrelid = 'public.receipts'::regclass
         and contype = 'f'
         and pg_get_constraintdef(oid) like 'FOREIGN KEY (uid) REFERENCES auth.users(id)%'
     ) then
       alter table public.receipts
         add constraint receipts_uid_fkey foreign key (uid) references auth.users(id);
     end if;
   end
   $$`,
  `create index if not exists receipts_uid_created_at_idx
     on public.receipts (uid, created_at desc)`,
  `alter table public.receipts enable row level security`,
  `do $$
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
   $$`,
  // PostgREST caches the schema, so a freshly created table is invisible to the
  // REST API until it reloads.
  `notify pgrst, 'reload schema'`,
];

const REQUIRED_TABLES = [
  { name: "allowed_emails", columns: "id" },
  { name: "receipts", columns: "id,uid" },
] as const;

let bootstrapPromise: Promise<void> | null = null;

export function ensureBootstrapped(): Promise<void> {
  bootstrapPromise ??= bootstrap();

  return bootstrapPromise;
}

async function bootstrap(): Promise<void> {
  assertServerEnv();
  await ensureTables();
  await ensureAdminAccount();
}

async function missingTables(): Promise<string[]> {
  const missing: string[] = [];

  for (const table of REQUIRED_TABLES) {
    const { error } = await supabaseAdmin
      .from(table.name)
      .select(table.columns)
      .limit(1);

    if (error && isMissingSchemaError(error)) {
      missing.push(table.name);
      continue;
    }

    if (error) {
      throw error;
    }
  }

  return missing;
}

// PostgREST reports an unknown column as PGRST204, an unknown table as
// PGRST205, and Postgres itself reports an unknown relation as 42P01.
function isMissingSchemaError(error: { code?: string; message?: string }): boolean {
  return (
    error.code === "PGRST204" ||
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    /does not exist|could not find the table/i.test(error.message ?? "")
  );
}

async function ensureTables(): Promise<void> {
  const missing = await missingTables();
  const databaseUrl = process.env.SUPABASE_DB_URL;

  if (missing.length === 0) {
    return;
  }

  if (!databaseUrl) {
    throw new Error(
      `Missing table(s) in Supabase: ${missing.join(", ")}. Set SUPABASE_DB_URL so ` +
        `they can be created automatically at startup, or run schema.sql in the ` +
        `Supabase SQL editor.`,
    );
  }

  if (missing.length > 0) {
    console.log(`[bootstrap] creating missing table(s): ${missing.join(", ")}`);
  }

  // Imported lazily so the driver only loads when DDL actually has to run.
  const { default: postgres } = await import("postgres");
  const sql = postgres(databaseUrl, {
    max: 1,
    prepare: false,
    // The schema is idempotent, so "already exists" notices are expected noise.
    onnotice: () => {},
  });

  try {
    for (const statement of SCHEMA_STATEMENTS) {
      await sql.unsafe(statement);
    }
  } finally {
    await sql.end({ timeout: 5 });
  }

  // The reload notification is asynchronous, so give PostgREST a moment before
  // the first REST query hits a stale cache.
  await new Promise((resolve) => setTimeout(resolve, 1000));

  const stillMissing = await missingTables();

  if (stillMissing.length > 0) {
    throw new Error(
      `Could not create table(s): ${stillMissing.join(", ")}. Run schema.sql manually.`,
    );
  }
}

async function ensureAdminAccount(): Promise<void> {
  const email = getAdminEmail();
  const password = getAdminPassword();

  // The admin must always be able to sign in and reach the allow list.
  const { error: allowError } = await supabaseAdmin
    .from("allowed_emails")
    .upsert({ email }, { onConflict: "email" });

  if (allowError) {
    throw allowError;
  }

  const existing = await findUserByEmail(email);

  if (!existing) {
    const { error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error) {
      throw error;
    }

    console.log(`[bootstrap] created admin account for ${email}`);
    return;
  }

  // .env stays authoritative for the admin password, so a restart always
  // restores access even if the stored password drifted.
  const { error } = await supabaseAdmin.auth.admin.updateUserById(existing.id, {
    password,
    email_confirm: true,
  });

  if (error) {
    throw error;
  }
}
