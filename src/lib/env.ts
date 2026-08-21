const requiredServerEnv = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "WEBHOOK_SECRET",
  "ADMIN_EMAIL",
] as const;

const DEFAULT_ADMIN_PASSWORD = "medical_track";

export function getRequiredEnv(name: (typeof requiredServerEnv)[number] | string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export function assertServerEnv(): void {
  for (const name of requiredServerEnv) {
    getRequiredEnv(name);
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function getAdminEmail(): string {
  return normalizeEmail(getRequiredEnv("ADMIN_EMAIL"));
}

// Unlike ADMIN_EMAIL, a missing admin password is not fatal: it falls back to a
// known default so a fresh deployment still has a way in.
export function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) {
    return false;
  }

  return normalizeEmail(email) === getAdminEmail();
}

export function getReceiptBucketName(): string {
  return (
    process.env.SUPABASE_RECEIPT_BUCKET ??
    process.env.SUPABASE_RECEIPTS_BUCKET ??
    "receipt-images"
  );
}
