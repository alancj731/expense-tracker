import type { User } from "@supabase/supabase-js";
import { normalizeEmail } from "./env";
import { supabaseAdmin } from "./supabaseAdmin";

// Supabase Auth has no "get user by email" endpoint, so the list is paged
// through instead. The page cap keeps a bad response from looping forever.
export async function findUserByEmail(email: string): Promise<User | null> {
  const target = normalizeEmail(email);
  const perPage = 200;

  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });

    if (error) {
      throw error;
    }

    const match = data.users.find((user) => normalizeEmail(user.email ?? "") === target);

    if (match) {
      return match;
    }

    if (data.users.length < perPage) {
      return null;
    }
  }

  return null;
}

// Returns false when there was no account to delete.
export async function deleteUserByEmail(email: string): Promise<boolean> {
  const user = await findUserByEmail(email);

  if (!user) {
    return false;
  }

  const { error } = await supabaseAdmin.auth.admin.deleteUser(user.id);

  if (error) {
    throw error;
  }

  return true;
}
