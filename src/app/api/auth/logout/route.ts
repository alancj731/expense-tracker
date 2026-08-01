import { clearedSessionCookie } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return Response.json(
    { success: true },
    { headers: { "set-cookie": clearedSessionCookie(request) } },
  );
}
