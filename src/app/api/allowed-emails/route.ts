import { addAllowedEmail, isValidEmail, listAllowedEmails } from "@/lib/allowedEmails";
import { getAdminUser, jsonError } from "@/lib/auth";
import { normalizeEmail } from "@/lib/env";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    getAdminUser(request);

    return Response.json({ success: true, emails: await listAllowedEmails() });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    getAdminUser(request);

    const body = (await request.json()) as { email?: string };
    const email = normalizeEmail(body.email ?? "");

    if (!isValidEmail(email)) {
      return Response.json(
        { success: false, error: "Enter a valid email address." },
        { status: 400 },
      );
    }

    return Response.json({ success: true, email: await addAllowedEmail(email) }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
