import { getSessionUser, jsonError } from "@/lib/auth";
import { processReceiptUpload } from "@/lib/receiptProcessor";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const maxDuration = 90;

export async function GET(request: Request) {
  try {
    const user = getSessionUser(request);
    const { data, error } = await supabaseAdmin
      .from("receipts")
      .select("id,image_path,merchant_name,receipt_date,total_amount,created_at")
      .eq("uid", user.userId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      throw error;
    }

    return Response.json({
      success: true,
      receipts: data,
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = getSessionUser(request);
    const formData = await request.formData();
    const receipt = formData.get("receipt");

    if (!(receipt instanceof File)) {
      return Response.json(
        { success: false, error: 'Missing file. Use multipart field name "receipt".' },
        { status: 400 },
      );
    }

    const result = await processReceiptUpload(receipt, user.userId);

    return Response.json(result, { status: result.success ? 201 : 500 });
  } catch (error) {
    return jsonError(error);
  }
}
