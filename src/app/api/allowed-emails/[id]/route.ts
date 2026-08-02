import { listAllowedEmails, removeAllowedEmail } from "@/lib/allowedEmails";
import { getAdminUser, jsonError } from "@/lib/auth";
import { deleteUserByEmail } from "@/lib/authUsers";
import { isAdminEmail } from "@/lib/env";

export const runtime = "nodejs";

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

    await removeAllowedEmail(id);

    // Revoking the invite also revokes the account it created, otherwise the
    // removed address could still sign in.
    const deletedAccount = await deleteUserByEmail(target.email);

    return Response.json({ success: true, deletedAccount });
  } catch (error) {
    return jsonError(error);
  }
}
