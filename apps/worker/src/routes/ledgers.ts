import { Hono } from "hono";
import { z } from "zod";
import {
  calculateBmbDividend,
  FUND_CATALOG,
  type FundCode,
  type FutureProjectionMode,
  type TxnType,
  type ZakatClass,
} from "@rimbun/finance-core";
import type { AppEnv } from "../types.js";
import { getProfileAccess, requireAuth, writeAuditLog } from "../lib/auth.js";
import { getCurrentFyEndYear, getTodayIsoMY } from "../lib/fiscal.js";

const fundCodes = ["ASB", "ASB2", "ASB3_DIDIK", "ASM", "ASM2_WAWASAN", "ASM3"] as const;
const txnTypes = [
  "DEPOSIT",
  "WITHDRAWAL",
  "ZAKAT_PAYMENT",
  "DIVIDEND_REINVEST",
  "OPENING_BALANCE",
] as const;

const createLedgerSchema = z.object({
  fundCode: z.enum(fundCodes),
  accountNumberMasked: z.string().max(32).optional().nullable(),
  zakatClass: z.enum(["A", "B"]).default("A"),
  customDividendRate: z.number().min(0).max(50).optional().nullable(),
  monthlyTargetRm: z.number().min(0).max(1_000_000).default(0),
});

const patchLedgerSchema = z.object({
  accountNumberMasked: z.string().max(32).optional().nullable(),
  zakatClass: z.enum(["A", "B"]).optional(),
  customDividendRate: z.number().min(0).max(50).optional().nullable(),
  monthlyTargetRm: z.number().min(0).max(1_000_000).optional(),
});

function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  );
}

const createTxnSchema = z.object({
  txnType: z.enum(txnTypes),
  amountRm: z.number().positive("Jumlah mesti melebihi RM0.00").max(100_000_000),
  txnDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tarikh wajib YYYY-MM-DD")
    .refine(isCalendarDate, "Tarikh tidak sah"),
  referenceNo: z.string().max(80).optional().nullable(),
  notes: z.string().max(300).optional().nullable(),
  receiptId: z.string().max(80).optional().nullable(),
});

// Editing reuses the create rules for every field that is supplied.
const patchTxnSchema = z.object({
  txnType: z.enum(txnTypes).optional(),
  amountRm: z.number().positive("Jumlah mesti melebihi RM0.00").max(100_000_000).optional(),
  txnDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tarikh wajib YYYY-MM-DD")
    .refine(isCalendarDate, "Tarikh tidak sah")
    .optional(),
  referenceNo: z.string().max(80).optional().nullable(),
  notes: z.string().max(300).optional().nullable(),
  receiptId: z.string().min(1, "Rujukan resit tidak sah.").max(80).optional().nullable(),
});

export const fundsRoutes = new Hono<AppEnv>();

fundsRoutes.get("/", async (c) => {
  try {
    const { results } = await c.env.DB.prepare(
      "SELECT code, name, fy_end_month, fy_end_day, credit_month, credit_day, max_limit_rm, default_dividend_rate FROM fund_catalog ORDER BY code ASC",
    ).all<{
      code: FundCode;
      name: string;
      fy_end_month: number;
      fy_end_day: number;
      credit_month: number;
      credit_day: number;
      max_limit_rm: number | null;
      default_dividend_rate: number;
    }>();
    if (results && results.length > 0) {
      return c.json({
        funds: results.map((f) => ({
          code: f.code,
          name: f.name,
          fyEndMonth: f.fy_end_month,
          fyEndDay: f.fy_end_day,
          creditMonth: f.credit_month,
          creditDay: f.credit_day,
          maxLimitRm: f.max_limit_rm,
          defaultDividendRate: f.default_dividend_rate,
        })),
      });
    }
  } catch {
    // Fallback to static preset catalog when DB is uninitialized.
  }
  return c.json({ funds: FUND_CATALOG });
});

export const ledgerRoutes = new Hono<AppEnv>();

ledgerRoutes.use("*", requireAuth);

// POST /api/profiles/:id/ledgers (mounted under /api/profiles)
export const profileLedgerCreateHandler = async (c: import("hono").Context<AppEnv>) => {
  const user = c.get("user")!;
  const profileId = c.req.param("id")!;
  const access = await getProfileAccess(c.env.DB, profileId, user.id);
  if (access.access === "NONE") {
    return c.json({ error: "Profil tidak dijumpai." }, 404);
  }
  if (access.access !== "OWNER") {
    return c.json({ error: "Akses lihat sahaja tidak dibenarkan menambah lejar." }, 403);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = createLedgerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  // Enforce 1 ledger per fund per profile.
  const duplicate = await c.env.DB.prepare(
    "SELECT id FROM ledgers WHERE profile_id = ? AND fund_code = ?",
  )
    .bind(profileId, parsed.data.fundCode)
    .first();
  if (duplicate) {
    return c.json(
      { error: `Lejar untuk dana ${parsed.data.fundCode} sudah wujud pada profil ini.` },
      409,
    );
  }

  const ledgerId = crypto.randomUUID();
  try {
    await c.env.DB.prepare(
      `INSERT INTO ledgers (id, profile_id, fund_code, account_number_masked, zakat_class, custom_dividend_rate, monthly_target_rm)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        ledgerId,
        profileId,
        parsed.data.fundCode,
        parsed.data.accountNumberMasked ?? null,
        parsed.data.zakatClass,
        parsed.data.customDividendRate ?? null,
        parsed.data.monthlyTargetRm,
      )
      .run();
  } catch {
    return c.json(
      { error: `Lejar untuk dana ${parsed.data.fundCode} sudah wujud pada profil ini.` },
      409,
    );
  }

  await writeAuditLog(c.env.DB, user.id, "CREATE_LEDGER", ledgerId, {
    profileId,
    fundCode: parsed.data.fundCode,
  });

  return c.json(
    {
      ledger: {
        id: ledgerId,
        profileId,
        fundCode: parsed.data.fundCode,
        accountNumberMasked: parsed.data.accountNumberMasked ?? null,
        zakatClass: parsed.data.zakatClass,
        customDividendRate: parsed.data.customDividendRate ?? null,
        monthlyTargetRm: parsed.data.monthlyTargetRm,
      },
    },
    201,
  );
};

async function loadLedgerWithAccess(db: D1Database, ledgerId: string, userId: string) {
  const row = await db
    .prepare(
      `SELECT l.id, l.profile_id, l.fund_code, l.account_number_masked, l.zakat_class,
              l.custom_dividend_rate, l.monthly_target_rm,
              f.name as fund_name, f.fy_end_month, f.fy_end_day, f.credit_month, f.credit_day,
              f.max_limit_rm, f.default_dividend_rate
       FROM ledgers l
       JOIN fund_catalog f ON f.code = l.fund_code
       WHERE l.id = ?`,
    )
    .bind(ledgerId)
    .first<{
      id: string;
      profile_id: string;
      fund_code: FundCode;
      account_number_masked: string | null;
      zakat_class: ZakatClass;
      custom_dividend_rate: number | null;
      monthly_target_rm: number;
      fund_name: string;
      fy_end_month: number;
      fy_end_day: number;
      credit_month: number;
      credit_day: number;
      max_limit_rm: number | null;
      default_dividend_rate: number;
    }>();

  if (!row) return { ledger: null, access: "NONE" as const };
  const accessInfo = await getProfileAccess(db, row.profile_id, userId);
  return { ledger: row, access: accessInfo.access };
}

ledgerRoutes.patch("/:id", async (c) => {
  const user = c.get("user")!;
  const ledgerId = c.req.param("id");
  const { ledger, access } = await loadLedgerWithAccess(c.env.DB, ledgerId, user.id);
  if (!ledger || access === "NONE") {
    return c.json({ error: "Lejar tidak dijumpai." }, 404);
  }
  if (access !== "OWNER") {
    return c.json({ error: "Akses lihat sahaja tidak dibenarkan menyunting lejar." }, 403);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = patchLedgerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const updates: string[] = ["updated_at = datetime('now')"];
  const binds: unknown[] = [];

  if (parsed.data.accountNumberMasked !== undefined) {
    updates.push("account_number_masked = ?");
    binds.push(parsed.data.accountNumberMasked);
  }
  if (parsed.data.zakatClass !== undefined) {
    updates.push("zakat_class = ?");
    binds.push(parsed.data.zakatClass);
  }
  if (parsed.data.customDividendRate !== undefined) {
    updates.push("custom_dividend_rate = ?");
    binds.push(parsed.data.customDividendRate);
  }
  if (parsed.data.monthlyTargetRm !== undefined) {
    updates.push("monthly_target_rm = ?");
    binds.push(parsed.data.monthlyTargetRm);
  }
  binds.push(ledgerId);

  await c.env.DB.prepare(`UPDATE ledgers SET ${updates.join(", ")} WHERE id = ?`)
    .bind(...binds)
    .run();

  return c.json({ ok: true });
});

ledgerRoutes.delete("/:id", async (c) => {
  const user = c.get("user")!;
  const ledgerId = c.req.param("id");
  const { ledger, access } = await loadLedgerWithAccess(c.env.DB, ledgerId, user.id);
  if (!ledger || access === "NONE") {
    return c.json({ error: "Lejar tidak dijumpai." }, 404);
  }
  if (access !== "OWNER") {
    return c.json({ error: "Akses lihat sahaja tidak dibenarkan memadam lejar." }, 403);
  }

  await c.env.DB.prepare("DELETE FROM ledgers WHERE id = ?").bind(ledgerId).run();
  await writeAuditLog(c.env.DB, user.id, "DELETE_LEDGER", ledgerId, {
    fundCode: ledger.fund_code,
  });
  return c.json({ ok: true });
});

ledgerRoutes.get("/:id/transactions", async (c) => {
  const user = c.get("user")!;
  const ledgerId = c.req.param("id");
  const { ledger, access } = await loadLedgerWithAccess(c.env.DB, ledgerId, user.id);
  if (!ledger || access === "NONE") {
    return c.json({ error: "Lejar tidak dijumpai." }, 404);
  }

  const todayIso = getTodayIsoMY();
  const defaultFyEndYear = getCurrentFyEndYear(ledger.fy_end_month, ledger.fy_end_day, todayIso);
  const fyEndYearParam = Number(c.req.query("fyEndYear"));
  const fyEndYear =
    Number.isInteger(fyEndYearParam) && fyEndYearParam >= 2000 && fyEndYearParam <= 2150
      ? fyEndYearParam
      : defaultFyEndYear;

  const futureModeParam = c.req.query("futureMode");
  const futureMode: FutureProjectionMode =
    futureModeParam === "CONSISTENT" ? "CONSISTENT" : "CONSERVATIVE";

  const { results } = await c.env.DB.prepare(
    `SELECT id, ledger_id, txn_type, amount_rm, txn_date, reference_no, notes, receipt_id, created_at
     FROM transactions
     WHERE ledger_id = ?
     ORDER BY txn_date DESC, created_at DESC`,
  )
    .bind(ledgerId)
    .all<{
      id: string;
      ledger_id: string;
      txn_type: TxnType;
      amount_rm: number;
      txn_date: string;
      reference_no: string | null;
      notes: string | null;
      receipt_id: string | null;
      created_at: string;
    }>();

  const txns = results ?? [];
  const effectiveRate = ledger.custom_dividend_rate ?? ledger.default_dividend_rate;

  const bmb = calculateBmbDividend({
    transactions: txns.map((t) => ({
      txnDate: t.txn_date,
      txnType: t.txn_type,
      amountRm: t.amount_rm,
    })),
    fyEndYear,
    fyEndMonth: ledger.fy_end_month,
    dividendRatePct: effectiveRate,
    zakatClass: ledger.zakat_class,
    asOfDate: todayIso,
    futureMode,
    monthlyTargetRm: ledger.monthly_target_rm,
  });

  return c.json({
    ledger: {
      id: ledger.id,
      profileId: ledger.profile_id,
      fundCode: ledger.fund_code,
      fundName: ledger.fund_name,
      fyEndMonth: ledger.fy_end_month,
      fyEndDay: ledger.fy_end_day,
      creditMonth: ledger.credit_month,
      creditDay: ledger.credit_day,
      maxLimitRm: ledger.max_limit_rm,
      accountNumberMasked: ledger.account_number_masked,
      zakatClass: ledger.zakat_class,
      defaultDividendRate: ledger.default_dividend_rate,
      customDividendRate: ledger.custom_dividend_rate,
      effectiveDividendRate: effectiveRate,
      monthlyTargetRm: ledger.monthly_target_rm,
      permission: access,
    },
    fyEndYear,
    futureMode,
    bmb,
    transactions: txns.map((t) => ({
      id: t.id,
      ledgerId: t.ledger_id,
      txnType: t.txn_type,
      amountRm: t.amount_rm,
      txnDate: t.txn_date,
      referenceNo: t.reference_no,
      notes: t.notes,
      receiptId: t.receipt_id,
      receiptUrl: t.receipt_id ? `/api/receipts/${t.receipt_id}/file` : null,
      createdAt: t.created_at,
    })),
  });
});

ledgerRoutes.post("/:id/transactions", async (c) => {
  const user = c.get("user")!;
  const ledgerId = c.req.param("id");
  const { ledger, access } = await loadLedgerWithAccess(c.env.DB, ledgerId, user.id);
  if (!ledger || access === "NONE") {
    return c.json({ error: "Lejar tidak dijumpai." }, 404);
  }
  if (access !== "OWNER") {
    return c.json({ error: "Akses lihat sahaja tidak dibenarkan menambah transaksi." }, 403);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = createTxnSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  if (parsed.data.receiptId) {
    const receipt = await c.env.DB.prepare(
      "SELECT id, uploaded_by_user_id FROM receipts WHERE id = ?",
    )
      .bind(parsed.data.receiptId)
      .first<{ id: string; uploaded_by_user_id: string }>();
    if (!receipt || receipt.uploaded_by_user_id !== user.id) {
      return c.json({ error: "Rujukan resit tidak sah." }, 400);
    }
  }

  const txnId = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO transactions (id, ledger_id, txn_type, amount_rm, txn_date, reference_no, notes, receipt_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      txnId,
      ledgerId,
      parsed.data.txnType,
      parsed.data.amountRm,
      parsed.data.txnDate,
      parsed.data.referenceNo ?? null,
      parsed.data.notes ?? null,
      parsed.data.receiptId ?? null,
    )
    .run();

  return c.json(
    {
      transaction: {
        id: txnId,
        ledgerId,
        txnType: parsed.data.txnType,
        amountRm: parsed.data.amountRm,
        txnDate: parsed.data.txnDate,
        referenceNo: parsed.data.referenceNo ?? null,
        notes: parsed.data.notes ?? null,
        receiptId: parsed.data.receiptId ?? null,
        receiptUrl: parsed.data.receiptId ? `/api/receipts/${parsed.data.receiptId}/file` : null,
      },
    },
    201,
  );
});

ledgerRoutes.patch("/:id/transactions/:txnId", async (c) => {
  const user = c.get("user")!;
  const ledgerId = c.req.param("id");
  const txnId = c.req.param("txnId");
  const { ledger, access } = await loadLedgerWithAccess(c.env.DB, ledgerId, user.id);
  if (!ledger || access === "NONE") {
    return c.json({ error: "Lejar tidak dijumpai." }, 404);
  }
  if (access !== "OWNER") {
    return c.json({ error: "Akses lihat sahaja tidak dibenarkan menyunting transaksi." }, 403);
  }

  const existing = await c.env.DB.prepare(
    `SELECT id, ledger_id, txn_type, amount_rm, txn_date, reference_no, notes, receipt_id
     FROM transactions WHERE id = ? AND ledger_id = ?`,
  )
    .bind(txnId, ledgerId)
    .first<{
      id: string;
      ledger_id: string;
      txn_type: TxnType;
      amount_rm: number;
      txn_date: string;
      reference_no: string | null;
      notes: string | null;
      receipt_id: string | null;
    }>();
  if (!existing) {
    return c.json({ error: "Transaksi tidak dijumpai." }, 404);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = patchTxnSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  if (parsed.data.receiptId && parsed.data.receiptId !== existing.receipt_id) {
    // Same ownership rule as create: only the uploader's receipts may be linked.
    // Re-sending the already-linked receipt is allowed (e.g. after a profile transfer).
    const receipt = await c.env.DB.prepare(
      "SELECT id, uploaded_by_user_id FROM receipts WHERE id = ?",
    )
      .bind(parsed.data.receiptId)
      .first<{ id: string; uploaded_by_user_id: string }>();
    if (!receipt || receipt.uploaded_by_user_id !== user.id) {
      return c.json({ error: "Rujukan resit tidak sah." }, 400);
    }
  }

  const next = {
    txnType: parsed.data.txnType ?? existing.txn_type,
    amountRm: parsed.data.amountRm ?? existing.amount_rm,
    txnDate: parsed.data.txnDate ?? existing.txn_date,
    referenceNo:
      parsed.data.referenceNo !== undefined ? parsed.data.referenceNo : existing.reference_no,
    notes: parsed.data.notes !== undefined ? parsed.data.notes : existing.notes,
    receiptId:
      parsed.data.receiptId !== undefined ? parsed.data.receiptId : existing.receipt_id,
  };

  await c.env.DB.prepare(
    `UPDATE transactions
     SET txn_type = ?, amount_rm = ?, txn_date = ?, reference_no = ?, notes = ?, receipt_id = ?, updated_at = datetime('now')
     WHERE id = ? AND ledger_id = ?`,
  )
    .bind(
      next.txnType,
      next.amountRm,
      next.txnDate,
      next.referenceNo,
      next.notes,
      next.receiptId,
      txnId,
      ledgerId,
    )
    .run();

  return c.json({
    ok: true,
    transaction: {
      id: existing.id,
      ledgerId,
      txnType: next.txnType,
      amountRm: next.amountRm,
      txnDate: next.txnDate,
      referenceNo: next.referenceNo,
      notes: next.notes,
      receiptId: next.receiptId,
      receiptUrl: next.receiptId ? `/api/receipts/${next.receiptId}/file` : null,
    },
  });
});

ledgerRoutes.delete("/:id/transactions/:txnId", async (c) => {
  const user = c.get("user")!;
  const ledgerId = c.req.param("id");
  const txnId = c.req.param("txnId");
  const { ledger, access } = await loadLedgerWithAccess(c.env.DB, ledgerId, user.id);
  if (!ledger || access === "NONE") {
    return c.json({ error: "Lejar tidak dijumpai." }, 404);
  }
  if (access !== "OWNER") {
    return c.json({ error: "Akses lihat sahaja tidak dibenarkan memadam transaksi." }, 403);
  }

  const res = await c.env.DB.prepare("DELETE FROM transactions WHERE id = ? AND ledger_id = ?")
    .bind(txnId, ledgerId)
    .run();
  if ((res.meta.changes ?? 0) === 0) {
    return c.json({ error: "Transaksi tidak dijumpai." }, 404);
  }
  return c.json({ ok: true });
});
