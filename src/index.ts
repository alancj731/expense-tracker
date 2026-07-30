import { Elysia, t } from "elysia";
import { createClient } from "@supabase/supabase-js";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";

const PORT = Number(process.env.PORT ?? 3000);
const BUCKET =
  process.env.SUPABASE_RECEIPT_BUCKET ??
  process.env.SUPABASE_RECEIPTS_BUCKET ??
  "receipt-images";
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;
const CLAUDE_EXECUTABLE = process.env.CLAUDE_EXECUTABLE ?? "claude";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

if (
  !process.env.SUPABASE_URL ||
  !process.env.SUPABASE_SERVICE_ROLE_KEY ||
  !WEBHOOK_SECRET
) {
  throw new Error("Required environment variables are missing.");
}

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  },
);

const receiptSchema = z.object({
  merchant_name: z.string().nullable(),
  receipt_date: z.string().nullable(),
  total_amount: z.number().nullable(),
});

type ReceiptExtraction = z.infer<typeof receiptSchema>;

function getExtension(mimeType: string, filename?: string): string {
  const extensionMap: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "application/pdf": ".pdf",
  };

  return extensionMap[mimeType] ?? path.extname(filename ?? "") ?? "";
}

function isValidDate(value: string | null): boolean {
  if (!value) return false;

  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime());
}

function removeMarkdownFence(value: string): string {
  return value
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
}

function parseJsonFromText(value: string): unknown {
  const trimmed = removeMarkdownFence(value);

  try {
    return JSON.parse(trimmed);
  } catch {
    const fencedJson = value.match(/```(?:json)?\s*({[\s\S]*?})\s*```/i);

    if (fencedJson) {
      return JSON.parse(fencedJson[1]);
    }

    const firstBrace = value.indexOf("{");
    const lastBrace = value.lastIndexOf("}");

    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(value.slice(firstBrace, lastBrace + 1));
    }

    throw new Error("Claude did not return valid JSON.");
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;

    if (typeof record.message === "string") {
      return record.message;
    }

    return JSON.stringify(record);
  }

  return String(error);
}

async function createTemporaryReceipt(
  buffer: Buffer,
  mimeType: string,
  filename?: string,
): Promise<string> {
  const extension = getExtension(mimeType, filename) || ".jpg";
  const tempPath = path.join(
    os.tmpdir(),
    `receipt-${crypto.randomUUID()}${extension}`,
  );

  await fs.writeFile(tempPath, buffer);
  return tempPath;
}

function parseClaudeJson(stdout: string): unknown {
  const cliResponse: unknown = JSON.parse(stdout);

  if (
    cliResponse &&
    typeof cliResponse === "object" &&
    ("result" in cliResponse || "output" in cliResponse || "response" in cliResponse)
  ) {
    const record = cliResponse as Record<string, unknown>;
    const responseText = record.result ?? record.output ?? record.response;

    if (typeof responseText !== "string") {
      throw new Error("Claude did not return a text result.");
    }

    return parseJsonFromText(responseText);
  }

  return cliResponse;
}

async function runClaude(prompt: string): Promise<string> {
  return await new Promise((resolve, reject) => {
    const startedAt = Date.now();
    console.log("Claude extraction started.");

    const child = spawn(
      CLAUDE_EXECUTABLE,
      [
        "-p",
        "--output-format",
        "json",
        "--max-turns",
        "6",
        "--add-dir",
        os.tmpdir(),
        "--tools",
        "Read",
        "--permission-mode",
        "dontAsk",
        prompt,
      ],
      {
        stdio: ["ignore", "pipe", "pipe"],
      },
    );

    let stdout = "";
    let stderr = "";
    const timeout = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("Claude timed out after 60 seconds."));
    }, 60_000);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      const durationMs = Date.now() - startedAt;

      console.log("Claude extraction finished.", {
        code,
        duration_ms: durationMs,
      });

      if (stderr.trim()) {
        console.warn("Claude stderr:", stderr.trim());
      }

      if (code === 0) {
        console.log("Claude raw stdout:", stdout.trim());
        resolve(stdout);
        return;
      }

      reject(
        new Error(
          [
            `Claude exited with code ${code}.`,
            stdout ? `stdout: ${stdout}` : "",
            stderr ? `stderr: ${stderr}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        ),
      );
    });
  });
}

async function extractReceiptWithClaude(
  imagePath: string,
): Promise<ReceiptExtraction> {
  const prompt = `
Read the receipt image at ${JSON.stringify(imagePath)}.

Extract:
- merchant_name
- receipt_date using YYYY-MM-DD
- total_amount

Rules:
- total_amount must be the final amount paid.
- Do not confuse subtotal, tax, tip, cash tendered, change, savings, or credit-card balance with the final total.
- Use null when a field cannot be determined.

Return only valid JSON:

{
  "merchant_name": null,
  "receipt_date": null,
  "total_amount": null
}
  `.trim();

  const stdout = await runClaude(prompt);
  const extracted = receiptSchema.parse(parseClaudeJson(stdout));

  console.log("Claude parsed extraction:", extracted);

  return extracted;
}

function assertValidUpload(file: File): void {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error("Only JPEG, PNG, WebP, and PDF files are supported.");
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("Receipt file must be 10 MB or smaller.");
  }
}

const app = new Elysia()
  .post(
    "/webhooks/receipt",
    async ({ body, headers, set }) => {
      let uploadedPath: string | null = null;
      let tempPath: string | undefined;

      try {
        const providedSecret = headers["x-webhook-secret"];

        if (providedSecret !== WEBHOOK_SECRET) {
          set.status = 401;
          return {
            error: "Invalid webhook secret.",
          };
        }

        const receipt = body.receipt;

        if (!(receipt instanceof File)) {
          set.status = 400;
          return {
            error: 'Missing file. Use multipart field name "receipt".',
          };
        }

        assertValidUpload(receipt);

        const id = crypto.randomUUID();
        const extension = getExtension(receipt.type, receipt.name);
        const currentDate = new Date();

        uploadedPath = [
          "receipts",
          currentDate.getUTCFullYear(),
          String(currentDate.getUTCMonth() + 1).padStart(2, "0"),
          `${id}${extension}`,
        ].join("/");

        const buffer = Buffer.from(await receipt.arrayBuffer());

        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(uploadedPath, buffer, {
            contentType: receipt.type,
            upsert: false,
          });

        if (uploadError) {
          throw uploadError;
        }

        tempPath = await createTemporaryReceipt(buffer, receipt.type, receipt.name);

        const extracted = await extractReceiptWithClaude(tempPath);

        if (extracted.total_amount !== null && extracted.total_amount < 0) {
          throw new Error("Extracted total amount cannot be negative.");
        }

        const receiptDate =
          extracted.receipt_date && isValidDate(extracted.receipt_date)
            ? extracted.receipt_date
            : null;

        const { data: savedReceipt, error: insertError } = await supabase
          .from("receipts")
          .insert({
            image_path: uploadedPath,
            merchant_name: extracted.merchant_name,
            receipt_date: receiptDate,
            total_amount: extracted.total_amount,
          })
          .select()
          .single();

        if (insertError) {
          throw insertError;
        }

        set.status = 201;
        return {
          success: true,
          receipt: savedReceipt,
        };
      } catch (error) {
        const message = getErrorMessage(error);

        console.error("Receipt processing failed:", error);

        set.status = 500;
        return {
          success: false,
          error: message,
          image_saved: uploadedPath !== null,
        };
      } finally {
        if (tempPath) {
          await fs.rm(tempPath, { force: true });
        }
      }
    },
    {
      body: t.Object({
        receipt: t.File(),
      }),
    },
  )
  .onError(({ error, set }) => {
    set.status = 400;
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  })
  .listen(PORT);

console.log(`Receipt webhook listening on port ${app.server?.port ?? PORT}`);
