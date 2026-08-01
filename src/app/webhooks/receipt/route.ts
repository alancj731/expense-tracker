import { processReceiptUpload } from "@/lib/receiptProcessor";
import { verifyWebhookSecret } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 90;

export async function POST(request: Request) {
  if (!verifyWebhookSecret(request)) {
    return Response.json({ error: "Invalid webhook secret." }, { status: 401 });
  }

  const formData = await request.formData();
  const receipt = formData.get("receipt");

  if (!(receipt instanceof File)) {
    return Response.json(
      { error: 'Missing file. Use multipart field name "receipt".' },
      { status: 400 },
    );
  }

  const result = await processReceiptUpload(receipt);

  return Response.json(result, { status: result.success ? 201 : 500 });
}
