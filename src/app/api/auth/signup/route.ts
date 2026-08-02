import { isEmailAllowed, isValidEmail } from "@/lib/allowedEmails";
import { jsonError } from "@/lib/auth";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { isAdminEmail, normalizeEmail } from "@/lib/env";
import { createSessionToken, sessionCookie } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

const MIN_PASSWORD_LENGTH = 8;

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

    if (!isValidEmail(email)) {
      return Response.json(
        { success: false, error: "Enter a valid email address." },
        { status: 400 },
      );
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      return Response.json(
        {
          success: false,
          error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
        },
        { status: 400 },
      );
    }

    if (!(await isEmailAllowed(email))) {
      return Response.json(
        { success: false, error: "This email is not allowed to sign up." },
        { status: 403 },
      );
    }

    // Created as already-confirmed so the allow list is the only gate; there is
    // no confirmation email to bounce through.
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error) {
      const alreadyRegistered =
        error.status === 422 || /already (been )?registered|already exists/i.test(error.message);

      return Response.json(
        {
          success: false,
          error: alreadyRegistered
            ? "An account with this email already exists. Sign in instead."
            : error.message,
        },
        { status: alreadyRegistered ? 409 : 500 },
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
        status: 201,
        headers: {
          "set-cookie": sessionCookie(createSessionToken(user.userId, email), request),
        },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
