import { processReceiptUpload } from "@/lib/receiptProcessor";
import { verifyWebhookSecret } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const maxDuration = 90;

export async function POST(request: Request) {
  if (!verifyWebhookSecret(request)) {
    return Response.json({ error: "Invalid webhook secret." }, { status: 401 });
  }

  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();

  if (!token) {
    return Response.json(
      { error: "Missing user token. Use Authorization: Bearer <token>." },
      { status: 401 },
    );
  }

  const { data: owner, error: ownerError } = await supabaseAdmin.auth.getUser(token);

  if (ownerError || !owner.user?.id) {
    return Response.json(
      { error: "Invalid user token or no user ID was found." },
      { status: 401 },
    );
  }

  const formData = await request.formData();
  const receipt = formData.get("receipt");

  if (!(receipt instanceof File)) {
    return Response.json(
      { error: 'Missing file. Use multipart field name "receipt".' },
      { status: 400 },
    );
  }

  const result = await processReceiptUpload(receipt, owner.user.id);

  return Response.json(result, { status: result.success ? 201 : 500 });
}
