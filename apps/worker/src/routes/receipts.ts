import { Hono } from "hono";
import type { AppEnv } from "../types.js";
import { getProfileAccess, requireAuth, writeAuditLog } from "../lib/auth.js";
import { checkRateLimit, recordRateLimitHit } from "../lib/rateLimit.js";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5MB hard cap (client compresses images <500KB)
const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const VALID_FUNDS = new Set(["ASB", "ASB2", "ASB3_DIDIK", "ASM", "ASM2_WAWASAN", "ASM3"]);
const VALID_TXN_TYPES = new Set(["DEPOSIT", "WITHDRAWAL"]);
const UPLOAD_MAX_PER_WINDOW = 30;

/** Detect the real file type from magic bytes instead of trusting the client MIME type. */
function detectMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= png.length && png.every((byte, index) => bytes[index] === byte)) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  const pdf = [0x25, 0x50, 0x44, 0x46, 0x2d];
  if (bytes.length >= pdf.length && pdf.every((byte, index) => bytes[index] === byte)) {
    return "application/pdf";
  }
  return null;
}

const RECEIPT_OCR_PROMPT = `Extract investment receipt data from this image and respond with STRICT JSON ONLY (no markdown, no explanation).
Schema:
{
  "fund_code": "ASB | ASB2 | ASB3_DIDIK | ASM | ASM2_WAWASAN | ASM3 | null",
  "txn_type": "DEPOSIT | WITHDRAWAL | null",
  "amount_rm": number | null,
  "txn_date": "YYYY-MM-DD" | null,
  "reference_no": string | null,
  "confidence": number between 0 and 1
}
If a field is unreadable or uncertain, return null for that field.`;

interface ExtractedDraft {
  fund_code: string | null;
  txn_type: string | null;
  amount_rm: number | null;
  txn_date: string | null;
  reference_no: string | null;
  confidence: number;
}

function parseAiJson(raw: unknown): ExtractedDraft | null {
  try {
    const text =
      typeof raw === "string"
        ? raw
        : typeof raw === "object" && raw !== null && "response" in raw
          ? String((raw as { response: unknown }).response)
          : JSON.stringify(raw);

    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    const obj = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;

    const fundCode =
      typeof obj.fund_code === "string" && VALID_FUNDS.has(obj.fund_code)
        ? obj.fund_code
        : null;
    const txnType =
      typeof obj.txn_type === "string" && VALID_TXN_TYPES.has(obj.txn_type)
        ? obj.txn_type
        : null;
    const amountRm =
      typeof obj.amount_rm === "number" && Number.isFinite(obj.amount_rm) && obj.amount_rm > 0
        ? Math.round(obj.amount_rm * 100) / 100
        : null;
    const txnDate =
      typeof obj.txn_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(obj.txn_date)
        ? obj.txn_date
        : null;
    const referenceNo =
      typeof obj.reference_no === "string" && obj.reference_no.trim().length > 0
        ? obj.reference_no.trim().slice(0, 80)
        : null;
    const confidence =
      typeof obj.confidence === "number" && Number.isFinite(obj.confidence)
        ? Math.max(0, Math.min(1, obj.confidence))
        : 0;

    return {
      fund_code: fundCode,
      txn_type: txnType,
      amount_rm: amountRm,
      txn_date: txnDate,
      reference_no: referenceNo,
      confidence,
    };
  } catch {
    return null;
  }
}

export const receiptRoutes = new Hono<AppEnv>();

receiptRoutes.use("*", requireAuth);

receiptRoutes.post("/extract", async (c) => {
  const user = c.get("user")!;
  const uploadKey = `ratelimit:receipt-upload:${user.id}`;
  const limit = await checkRateLimit(c.env.KV, uploadKey, UPLOAD_MAX_PER_WINDOW);
  if (!limit.allowed) {
    return c.json({ error: "Terlalu banyak muat naik resit. Sila cuba lagi kemudian." }, 429);
  }
  const formData = await c.req.formData().catch(() => null);
  const rawFile = formData?.get("file") as unknown;

  if (!rawFile || typeof rawFile !== "object" || !("arrayBuffer" in rawFile)) {
    return c.json({ error: "Fail resit diperlukan." }, 400);
  }
  const file = rawFile as {
    type: string;
    size: number;
    arrayBuffer: () => Promise<ArrayBuffer>;
  };

  const ext = ALLOWED_MIME_TYPES[file.type];
  if (!ext) {
    return c.json(
      { error: "Format fail tidak disokong. Gunakan JPEG, PNG, WebP, atau PDF." },
      400,
    );
  }
  if (file.size > MAX_FILE_BYTES) {
    return c.json({ error: "Saiz fail melebihi had maksimum 5MB." }, 400);
  }

  const receiptId = crypto.randomUUID();
  const r2Key = `receipts/${user.id}/${receiptId}.${ext}`;
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_FILE_BYTES) {
    return c.json({ error: "Saiz fail tidak sah atau melebihi had maksimum 5MB." }, 400);
  }
  const detectedType = detectMime(new Uint8Array(bytes.slice(0, 16)));
  if (detectedType !== file.type) {
    return c.json({ error: "Kandungan fail tidak sepadan dengan format yang dinyatakan." }, 400);
  }
  await recordRateLimitHit(c.env.KV, uploadKey);

  // 1. Always persist receipt in R2 first.
  await c.env.RECEIPTS_BUCKET.put(r2Key, bytes, {
    httpMetadata: { contentType: detectedType },
  });

  await c.env.DB.prepare(
    `INSERT INTO receipts (id, uploaded_by_user_id, r2_object_key, mime_type, file_size_bytes, ai_status)
     VALUES (?, ?, ?, ?, ?, 'PENDING')`,
  )
    .bind(receiptId, user.id, r2Key, detectedType, bytes.byteLength)
    .run();

  // 2. Run Workers AI vision OCR (images only; PDF gracefully falls back to manual form).
  let aiStatus: "SUCCESS" | "FAILED" = "FAILED";
  let extracted: ExtractedDraft | null = null;

  if (file.type.startsWith("image/") && c.env.AI) {
    try {
      const imageArray = Array.from(new Uint8Array(bytes));
      const aiResult = await c.env.AI.run(
        "@cf/meta/llama-3.2-11b-vision-instruct" as Parameters<Ai["run"]>[0],
        {
          prompt: RECEIPT_OCR_PROMPT,
          image: imageArray,
          max_tokens: 300,
        } as Parameters<Ai["run"]>[1],
      );
      extracted = parseAiJson(aiResult);
      if (extracted) {
        aiStatus = "SUCCESS";
      }
    } catch {
      // Graceful fallback: keep file in R2, let user fill form manually.
      aiStatus = "FAILED";
    }
  }

  await c.env.DB.prepare(
    "UPDATE receipts SET ai_status = ?, ai_extracted_json = ? WHERE id = ?",
  )
    .bind(aiStatus, extracted ? JSON.stringify(extracted) : null, receiptId)
    .run();

  await writeAuditLog(c.env.DB, user.id, "UPLOAD_RECEIPT", receiptId, {
    mimeType: file.type,
    sizeBytes: file.size,
    aiStatus,
  });

  return c.json({
    receiptId,
    aiStatus,
    extracted,
    fileUrl: `/api/receipts/${receiptId}/file`,
  });
});

receiptRoutes.get("/:id/file", async (c) => {
  const user = c.get("user")!;
  const receiptId = c.req.param("id");

  const receipt = await c.env.DB.prepare(
    `SELECT r.id, r.uploaded_by_user_id, r.r2_object_key, r.mime_type,
            l.profile_id
     FROM receipts r
     LEFT JOIN transactions t ON t.receipt_id = r.id
     LEFT JOIN ledgers l ON l.id = t.ledger_id
     WHERE r.id = ?
     LIMIT 1`,
  )
    .bind(receiptId)
    .first<{
      id: string;
      uploaded_by_user_id: string;
      r2_object_key: string;
      mime_type: string;
      profile_id: string | null;
    }>();

  if (!receipt) {
    return c.json({ error: "Resit tidak dijumpai." }, 404);
  }

  let authorized = false;
  if (receipt.profile_id) {
    // Once linked to a ledger, access follows the current profile owner/shares.
    // This revokes the old uploader after a profile transfer.
    const access = await getProfileAccess(c.env.DB, receipt.profile_id, user.id);
    authorized = access.access === "OWNER" || access.access === "VIEW_ONLY";
  } else {
    authorized = receipt.uploaded_by_user_id === user.id;
  }

  if (!authorized) {
    return c.json({ error: "Akses kepada fail resit ini tidak dibenarkan." }, 403);
  }

  const obj = await c.env.RECEIPTS_BUCKET.get(receipt.r2_object_key);
  if (!obj) {
    return c.json({ error: "Fail resit tidak wujud dalam storan R2." }, 404);
  }

  const headers = new Headers();
  headers.set("Content-Type", receipt.mime_type);
  headers.set("Cache-Control", "private, max-age=3600");
  const isImage = ["image/jpeg", "image/png", "image/webp"].includes(receipt.mime_type);
  if (!isImage) {
    // PDFs and any non-image receipt must download instead of rendering on the app origin.
    const fileExt =
      Object.entries(ALLOWED_MIME_TYPES).find(([mime]) => mime === receipt.mime_type)?.[1] ??
      "bin";
    headers.set("Content-Disposition", `attachment; filename="resit.${fileExt}"`);
    headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  }
  return new Response(obj.body, { headers });
});

receiptRoutes.delete("/:id", async (c) => {
  const user = c.get("user")!;
  const receiptId = c.req.param("id");

  const receipt = await c.env.DB.prepare(
    `SELECT r.id, r.uploaded_by_user_id, r.r2_object_key, l.profile_id
     FROM receipts r
     LEFT JOIN transactions t ON t.receipt_id = r.id
     LEFT JOIN ledgers l ON l.id = t.ledger_id
     WHERE r.id = ?
     LIMIT 1`,
  )
    .bind(receiptId)
    .first<{
      id: string;
      uploaded_by_user_id: string;
      r2_object_key: string;
      profile_id: string | null;
    }>();

  if (!receipt) {
    return c.json({ error: "Resit tidak dijumpai." }, 404);
  }

  let authorized = false;
  if (receipt.profile_id) {
    const access = await getProfileAccess(c.env.DB, receipt.profile_id, user.id);
    authorized = access.access === "OWNER";
  } else {
    authorized = receipt.uploaded_by_user_id === user.id;
  }

  if (!authorized) {
    return c.json({ error: "Akses untuk memadam resit ini tidak dibenarkan." }, 403);
  }

  const obj = await c.env.RECEIPTS_BUCKET.get(receipt.r2_object_key);
  if (obj) {
    await c.env.RECEIPTS_BUCKET.delete(receipt.r2_object_key);
  }
  await c.env.DB.prepare("DELETE FROM receipts WHERE id = ?").bind(receiptId).run();
  await writeAuditLog(c.env.DB, user.id, "DELETE_RECEIPT", receiptId);

  return c.json({ ok: true });
});
