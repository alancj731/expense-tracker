import { jsonError } from "@/lib/auth";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { isAdminEmail, normalizeEmail } from "@/lib/env";
import { createSessionToken, sessionCookie } from "@/lib/session";
import { createAnonClient } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    await ensureBootstrapped();

    const body = (await request.json()) as { email?: string; password?: string };
    const email = normalizeEmail(body.email ?? "");
    const password = body.password ?? "";

    if (!email || !password) {
      return Response.json(
        { success: false, error: "Email and password are required." },
        { status: 400 },
      );
    }

    const { data, error } = await createAnonClient().auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      return Response.json(
        { success: false, error: "Invalid email or password." },
        { status: 401 },
      );
    }

    const user = {
      userId: data.user.id,
      email,
      isAdmin: isAdminEmail(email),
    };

    return Response.json(
      { success: true, user },
      {
        headers: {
          "set-cookie": sessionCookie(createSessionToken(user.userId, email), request),
        },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
