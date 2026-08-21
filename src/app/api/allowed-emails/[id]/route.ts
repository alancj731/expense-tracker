import { listAllowedEmails, removeAllowedEmail } from "@/lib/allowedEmails";
import { getAdminUser, jsonError } from "@/lib/auth";
import { deleteUserById, findUserByEmail } from "@/lib/authUsers";
import { getReceiptBucketName, isAdminEmail } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

const CLEANUP_BATCH_SIZE = 100;

async function deleteOwnedReceipts(userId: string): Promise<number> {
  let deletedCount = 0;

  while (true) {
    const { data: receipts, error: selectError } = await supabaseAdmin
      .from("receipts")
      .select("id,image_path")
      .eq("uid", userId)
      .order("created_at", { ascending: true })
      .limit(CLEANUP_BATCH_SIZE);

    if (selectError) {
      throw selectError;
    }

    if (!receipts || receipts.length === 0) {
      return deletedCount;
    }

    const imagePaths = receipts.map((receipt) => receipt.image_path);
    const { error: storageError } = await supabaseAdmin.storage
      .from(getReceiptBucketName())
      .remove(imagePaths);

    if (storageError) {
      throw storageError;
    }

    const receiptIds = receipts.map((receipt) => receipt.id);
    const { error: deleteError } = await supabaseAdmin
      .from("receipts")
      .delete()
      .eq("uid", userId)
      .in("id", receiptIds);

    if (deleteError) {
      throw deleteError;
    }

    deletedCount += receipts.length;
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    getAdminUser(request);

    const { id } = await context.params;
    const target = (await listAllowedEmails()).find((entry) => entry.id === id);

    if (!target) {
      return Response.json({ success: false, error: "Email not found." }, { status: 404 });
    }

    // Removing ADMIN_EMAIL would be undone on the next restart anyway.
    if (isAdminEmail(target.email)) {
      return Response.json(
        { success: false, error: "The admin email cannot be removed." },
        { status: 400 },
      );
    }

    const account = await findUserByEmail(target.email);
    let deletedReceipts = 0;

    if (account) {
      deletedReceipts = await deleteOwnedReceipts(account.id);
      await deleteUserById(account.id);
    }

    // Keep the invite until cleanup succeeds. If any earlier operation fails,
    // the admin can retry without recreating the allow-list entry first.
    await removeAllowedEmail(id);

    return Response.json({
      success: true,
      deletedAccount: account !== null,
      deletedReceipts,
    });
  } catch (error) {
    return jsonError(error);
  }
}
