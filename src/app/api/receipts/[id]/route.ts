import { getSessionUser, jsonError } from "@/lib/auth";
import { getReceiptBucketName } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { z } from "zod";

export const runtime = "nodejs";

const MAX_TOTAL_AMOUNT = 9_999_999_999.99;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function hasAtMostTwoDecimalPlaces(value: number): boolean {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-8;
}

const updateSchema = z
  .object({
    merchant_name: z.string().transform((value) => value.trim() || null).nullable().optional(),
    receipt_date: z
      .string()
      .refine(isValidDate, "Receipt date must use YYYY-MM-DD.")
      .nullable()
      .optional(),
    total_amount: z
      .number()
      .finite()
      .min(0, "Total amount cannot be negative.")
      .max(MAX_TOTAL_AMOUNT, "Total amount is too large.")
      .refine(hasAtMostTwoDecimalPlaces, "Total amount can have at most two decimal places.")
      .nullable()
      .optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = getSessionUser(request);
    const parsed = updateSchema.safeParse(await request.json());

    if (!parsed.success) {
      return Response.json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid receipt update." },
        { status: 400 },
      );
    }

    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      return Response.json({ success: false, error: "Receipt not found." }, { status: 404 });
    }

    const { data, error } = await supabaseAdmin
      .from("receipts")
      .update(parsed.data)
      .eq("id", id)
      .eq("uid", user.userId)
      .select("id,image_path,merchant_name,receipt_date,total_amount,created_at")
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return Response.json({ success: false, error: "Receipt not found." }, { status: 404 });
    }

    return Response.json({ success: true, receipt: data });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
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
      .select("id,image_path")
      .eq("id", id)
      .eq("uid", user.userId)
      .maybeSingle();

    if (selectError) {
      throw selectError;
    }

    if (!receipt) {
      return Response.json({ success: false, error: "Receipt not found." }, { status: 404 });
    }

    const { error: storageError } = await supabaseAdmin.storage
      .from(getReceiptBucketName())
      .remove([receipt.image_path]);

    if (storageError) {
      throw storageError;
    }

    const { error: deleteError } = await supabaseAdmin
      .from("receipts")
      .delete()
      .eq("id", receipt.id)
      .eq("uid", user.userId);

    if (deleteError) {
      throw deleteError;
    }

    return Response.json({ success: true });
  } catch (error) {
    return jsonError(error);
  }
}
