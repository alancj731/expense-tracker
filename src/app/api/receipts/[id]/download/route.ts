import path from "node:path";
import { getSessionUser, jsonError } from "@/lib/auth";
import { getReceiptBucketName } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { z } from "zod";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = getSessionUser(request);
    const { id } = await context.params;

    if (!z.string().uuid().safeParse(id).success) {
      return Response.json({ success: false, error: "Receipt not found." }, { status: 404 });
    }

    const { data: receipt, error: selectError } = await supabaseAdmin
      .from("receipts")
      .select("image_path")
      .eq("id", id)
      .eq("uid", user.userId)
      .maybeSingle();

    if (selectError) {
      throw selectError;
    }

    if (!receipt) {
      return Response.json({ success: false, error: "Receipt not found." }, { status: 404 });
    }

    const { data: file, error: downloadError } = await supabaseAdmin.storage
      .from(getReceiptBucketName())
      .download(receipt.image_path);

    if (downloadError) {
      throw downloadError;
    }

    const extension = path.extname(receipt.image_path).toLowerCase();
    const filename = `receipt-${id}${extension}`;

    return new Response(file, {
      headers: {
        "cache-control": "private, no-store",
        "content-disposition": `attachment; filename="${filename}"`,
        "content-type": file.type || "application/octet-stream",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
