import { isAdminEmail } from "./env";
import { readSessionCookie, verifyWebhookSecret } from "./session";

export type SessionUser = {
  userId: string;
  email: string;
  isAdmin: boolean;
};

export function getSessionUser(request: Request): SessionUser {
  const session = readSessionCookie(request);

  if (session) {
    return {
      userId: session.userId,
      email: session.email,
      isAdmin: isAdminEmail(session.email),
    };
  }

  // Machine callers (scripts, automations) authenticate with the webhook secret
  // instead of a browser session cookie.
  if (verifyWebhookSecret(request)) {
    return { userId: "webhook", email: "webhook", isAdmin: false };
  }

  throw new Response(JSON.stringify({ error: "Not signed in." }), {
    status: 401,
    headers: { "content-type": "application/json" },
  });
}

export function getAdminUser(request: Request): SessionUser {
  const user = getSessionUser(request);

  if (!user.isAdmin) {
    throw new Response(JSON.stringify({ error: "Admin access required." }), {
      status: 403,
      headers: { "content-type": "application/json" },
    });
  }

  return user;
}

export function jsonError(error: unknown, fallbackStatus = 500): Response {
  if (error instanceof Response) {
    return error;
  }

  // Supabase rejects with plain objects that carry a message but are not Errors.
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String((error as { message: unknown }).message)
        : String(error);

  return Response.json(
    {
      success: false,
      error: message,
    },
    { status: fallbackStatus },
  );
}
