import { normalizeEmail } from "./env";
import { supabaseAdmin } from "./supabaseAdmin";

export type AllowedEmail = {
  id: string;
  email: string;
  created_at: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email);
}

export async function listAllowedEmails(): Promise<AllowedEmail[]> {
  const { data, error } = await supabaseAdmin
    .from("allowed_emails")
    .select("id,email,created_at")
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return data ?? [];
}

export async function isEmailAllowed(email: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("allowed_emails")
    .select("id")
    .eq("email", normalizeEmail(email))
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data !== null;
}

export async function addAllowedEmail(email: string): Promise<AllowedEmail> {
  const { data, error } = await supabaseAdmin
    .from("allowed_emails")
    .upsert({ email: normalizeEmail(email) }, { onConflict: "email" })
    .select("id,email,created_at")
    .single();

  if (error) {
    throw error;
  }

  return data;
}

export async function removeAllowedEmail(id: string): Promise<void> {
  const { error } = await supabaseAdmin.from("allowed_emails").delete().eq("id", id);

  if (error) {
    throw error;
  }
}
