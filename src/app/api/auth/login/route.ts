import { jsonError } from "@/lib/auth";
import { createSessionToken, sessionCookie, verifyCredentials } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const username = body.username ?? "";
    const password = body.password ?? "";

    if (!username || !password) {
      return Response.json(
        { success: false, error: "Username and password are required." },
        { status: 400 },
      );
    }

    if (!verifyCredentials(username, password)) {
      return Response.json(
        { success: false, error: "Invalid username or password." },
        { status: 401 },
      );
    }

    return Response.json(
      { success: true, user: { username } },
      { headers: { "set-cookie": sessionCookie(createSessionToken(username), request) } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
