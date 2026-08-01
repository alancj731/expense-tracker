import { readSessionCookie, verifyWebhookSecret } from "./session";

export type SessionUser = {
  username: string;
};

export function getSessionUser(request: Request): SessionUser {
  const session = readSessionCookie(request);

  if (session) {
    return { username: session.username };
  }

  // Machine callers (scripts, automations) authenticate with the webhook secret
  // instead of a browser session cookie.
  if (verifyWebhookSecret(request)) {
    return { username: "webhook" };
  }

  throw new Response(JSON.stringify({ error: "Not signed in." }), {
    status: 401,
    headers: { "content-type": "application/json" },
  });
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
