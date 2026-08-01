const requiredServerEnv = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "WEBHOOK_SECRET",
  "APP_USERNAME",
  "APP_PASSWORD",
] as const;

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
