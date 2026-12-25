import { Hono } from "hono";
import { z } from "zod";
import {
  calculateAnnualZakat,
  calculateBmbDividend,
  calculateCertificateDividend,
  type FundCode,
  type LedgerTransaction,
  type ZakatClass,
  type ZakatHolding,
  type ZakatMethod,
} from "@rimbun/finance-core";
import type { AppEnv } from "../types.js";
import { requireAuth } from "../lib/auth.js";
import { countActiveMonthsInFy, getCurrentFyEndYear, getTodayIsoMY, isHaulCompleted } from "../lib/fiscal.js";

const patchSettingsSchema = z.object({
  theme: z.enum(["dark", "light"]).optional(),
  language: z.enum(["ms", "en"]).optional(),
  zakatNisabRm: z.number().min(0).max(10_000_000).optional(),
  zakatRatePct: z.number().min(0.1).max(20).optional(),
  zakatMethod: z.enum(["HARTA", "MUSTAGHALLAT"]).optional(),
});

export const settingsRoutes = new Hono<AppEnv>();

settingsRoutes.use("*", requireAuth);

async function getOrCreateSettings(db: D1Database, userId: string) {
  let row = await db
    .prepare(
      "SELECT theme, language, zakat_nisab_rm, zakat_rate_pct, zakat_method FROM user_settings WHERE user_id = ?",
    )
    .bind(userId)
    .first<{
      theme: "dark" | "light";
      language: "ms" | "en";
      zakat_nisab_rm: number;
      zakat_rate_pct: number;
      zakat_method: ZakatMethod;
    }>();

  if (!row) {
    await db
      .prepare(
        "INSERT OR IGNORE INTO user_settings (user_id, theme, language, zakat_nisab_rm, zakat_rate_pct, zakat_method) VALUES (?, 'dark', 'ms', 38748.00, 2.50, 'HARTA')",
      )
      .bind(userId)
      .run();
    row = {
      theme: "dark",
      language: "ms",
      zakat_nisab_rm: 38748,
      zakat_rate_pct: 2.5,
      zakat_method: "HARTA",
    };
  }

  return {
    theme: row.theme,
    language: row.language,
    zakatNisabRm: row.zakat_nisab_rm,
    zakatRatePct: row.zakat_rate_pct,
    zakatMethod: row.zakat_method,
  };
}

settingsRoutes.get("/", async (c) => {
  const user = c.get("user")!;
  const settings = await getOrCreateSettings(c.env.DB, user.id);
  return c.json({ settings });
});

settingsRoutes.patch("/", async (c) => {
  const user = c.get("user")!;
  const body = await c.req.json().catch(() => null);
  const parsed = patchSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  await getOrCreateSettings(c.env.DB, user.id);

  const updates: string[] = ["updated_at = datetime('now')"];
  const binds: unknown[] = [];
  if (parsed.data.theme !== undefined) {
    updates.push("theme = ?");
    binds.push(parsed.data.theme);
  }
  if (parsed.data.language !== undefined) {
    updates.push("language = ?");
    binds.push(parsed.data.language);
  }
  if (parsed.data.zakatNisabRm !== undefined) {
    updates.push("zakat_nisab_rm = ?");
    binds.push(parsed.data.zakatNisabRm);
  }
  if (parsed.data.zakatRatePct !== undefined) {
    updates.push("zakat_rate_pct = ?");
    binds.push(parsed.data.zakatRatePct);
  }
  if (parsed.data.zakatMethod !== undefined) {
    updates.push("zakat_method = ?");
    binds.push(parsed.data.zakatMethod);
  }
  binds.push(user.id);

  await c.env.DB.prepare(`UPDATE user_settings SET ${updates.join(", ")} WHERE user_id = ?`)
    .bind(...binds)
    .run();

  return c.json({ settings: await getOrCreateSettings(c.env.DB, user.id) });
});

export const zakatRoutes = new Hono<AppEnv>();

zakatRoutes.use("*", requireAuth);

zakatRoutes.get("/summary", async (c) => {
  const user = c.get("user")!;
  const todayIso = getTodayIsoMY();
  const settings = await getOrCreateSettings(c.env.DB, user.id);

  const nisabOverride = Number(c.req.query("nisab"));
  const rateOverride = Number(c.req.query("rate"));
  const methodOverride = c.req.query("method");

  const nisabRm =
    Number.isFinite(nisabOverride) && nisabOverride >= 0 && nisabOverride <= 10_000_000
      ? nisabOverride
      : settings.zakatNisabRm;
  const zakatRatePct =
    Number.isFinite(rateOverride) && rateOverride > 0 && rateOverride <= 20
      ? rateOverride
      : settings.zakatRatePct;
  const method: ZakatMethod =
    methodOverride === "MUSTAGHALLAT" || methodOverride === "HARTA"
      ? methodOverride
      : settings.zakatMethod;

  const ledgersRes = await c.env.DB.prepare(
    `SELECT DISTINCT l.id, l.profile_id, p.name as profile_name, l.fund_code, f.name as fund_name,
            f.fy_end_month, f.fy_end_day, f.default_dividend_rate,
            l.zakat_class, l.custom_dividend_rate, l.monthly_target_rm
     FROM ledgers l
     JOIN profiles p ON p.id = l.profile_id
     JOIN fund_catalog f ON f.code = l.fund_code
     WHERE p.owner_user_id = ?
        OR p.id IN (SELECT ps.profile_id FROM profile_shares ps WHERE ps.shared_with_user_id = ?)
     ORDER BY p.type ASC, p.name ASC, l.fund_code ASC`,
  )
    .bind(user.id, user.id)
    .all<{
      id: string;
      profile_id: string;
      profile_name: string;
      fund_code: FundCode;
      fund_name: string;
      fy_end_month: number;
      fy_end_day: number;
      default_dividend_rate: number;
      zakat_class: ZakatClass;
      custom_dividend_rate: number | null;
      monthly_target_rm: number;
    }>();

  const ledgers = ledgersRes.results ?? [];
  const ledgerIds = ledgers.map((l) => l.id);
  const txnsByLedger = new Map<string, LedgerTransaction[]>();
  const earliestTxnByLedger = new Map<string, string>();

  if (ledgerIds.length > 0) {
    const placeholders = ledgerIds.map(() => "?").join(",");
    const txnsRes = await c.env.DB.prepare(
      `SELECT ledger_id, txn_date, txn_type, amount_rm FROM transactions WHERE ledger_id IN (${placeholders}) ORDER BY txn_date ASC`,
    )
      .bind(...ledgerIds)
      .all<{
        ledger_id: string;
        txn_date: string;
        txn_type: LedgerTransaction["txnType"];
        amount_rm: number;
      }>();

    for (const t of txnsRes.results ?? []) {
      const arr = txnsByLedger.get(t.ledger_id) ?? [];
      arr.push({ txnDate: t.txn_date, txnType: t.txn_type, amountRm: t.amount_rm });
      txnsByLedger.set(t.ledger_id, arr);
      const earliest = earliestTxnByLedger.get(t.ledger_id);
      if (!earliest || t.txn_date < earliest) {
        earliestTxnByLedger.set(t.ledger_id, t.txn_date);
      }
    }
  }

  const certsRes = await c.env.DB.prepare(
    `SELECT DISTINCT c.id, c.profile_id, p.name as profile_name, c.fund_code, c.label,
            c.certificate_value_rm, c.start_date, c.zakat_class, c.custom_dividend_rate,
            f.fy_end_month, f.fy_end_day, f.default_dividend_rate
     FROM financing_certificates c
     JOIN profiles p ON p.id = c.profile_id
     JOIN fund_catalog f ON f.code = c.fund_code
     WHERE (p.owner_user_id = ? OR p.id IN (SELECT ps.profile_id FROM profile_shares ps WHERE ps.shared_with_user_id = ?))
       AND c.is_active = 1
     ORDER BY p.name ASC, c.label ASC`,
  )
    .bind(user.id, user.id)
    .all<{
      id: string;
      profile_id: string;
      profile_name: string;
      fund_code: FundCode;
      label: string;
      certificate_value_rm: number;
      start_date: string;
      zakat_class: ZakatClass;
      custom_dividend_rate: number | null;
      fy_end_month: number;
      fy_end_day: number;
      default_dividend_rate: number;
    }>();

  const holdings: ZakatHolding[] = [];
  const items: Array<{
    kind: "CASH" | "ASBF";
    id: string;
    profileId: string;
    profileName: string;
    fundCode: FundCode;
    label: string;
    zakatClass: ZakatClass;
    balanceRm: number;
    estimatedDividendRm: number;
    haulCompleted: boolean;
    haulStartDate: string | null;
    excludedReason: string | null;
  }> = [];

  for (const l of ledgers) {
    const fyEndYear = getCurrentFyEndYear(l.fy_end_month, l.fy_end_day, todayIso);
    const rate = l.custom_dividend_rate ?? l.default_dividend_rate;
    const bmb = calculateBmbDividend({
      transactions: txnsByLedger.get(l.id) ?? [],
      fyEndYear,
      fyEndMonth: l.fy_end_month,
      dividendRatePct: rate,
      zakatClass: l.zakat_class,
      asOfDate: todayIso,
      futureMode: "CONSERVATIVE",
      monthlyTargetRm: l.monthly_target_rm,
    });

    // Haul starts when the first transaction is recorded for the ledger.
    const haulStartDate = earliestTxnByLedger.get(l.id) ?? null;
    const haulCompleted = haulStartDate !== null && isHaulCompleted(haulStartDate, todayIso);

    holdings.push({
      kind: "CASH",
      zakatClass: l.zakat_class,
      principalBalanceRm: bmb.endingBalance,
      annualDividendRm: bmb.grossDividend,
      haulCompleted,
    });

    items.push({
      kind: "CASH",
      id: l.id,
      profileId: l.profile_id,
      profileName: l.profile_name,
      fundCode: l.fund_code,
      label: l.fund_name,
      zakatClass: l.zakat_class,
      balanceRm: bmb.endingBalance,
      estimatedDividendRm: bmb.netDividend,
      haulCompleted,
      haulStartDate,
      excludedReason: l.zakat_class === "B" ? "Zakat Dividen Ditolak Automatik (Kelas B)" : null,
    });
  }

  for (const cert of certsRes.results ?? []) {
    const fyEndYear = getCurrentFyEndYear(cert.fy_end_month, cert.fy_end_day, todayIso);
    const activeMonths = countActiveMonthsInFy(cert.start_date, fyEndYear, cert.fy_end_month);
    const rate = cert.custom_dividend_rate ?? cert.default_dividend_rate;
    const div = calculateCertificateDividend({
      certificateValueRm: cert.certificate_value_rm,
      activeMonths,
      dividendRatePct: rate,
      zakatClass: cert.zakat_class,
    });

    holdings.push({
      kind: "ASBF",
      zakatClass: cert.zakat_class,
      annualDividendRm: div.grossDividend,
    });

    items.push({
      kind: "ASBF",
      id: cert.id,
      profileId: cert.profile_id,
      profileName: cert.profile_name,
      fundCode: cert.fund_code,
      label: cert.label,
      zakatClass: cert.zakat_class,
      balanceRm: cert.certificate_value_rm,
      estimatedDividendRm: div.netDividend,
      haulCompleted: activeMonths >= 12,
      haulStartDate: cert.start_date,
      excludedReason:
        cert.zakat_class === "B" ? "Zakat Dividen Ditolak Automatik (Kelas B)" : null,
    });
  }

  const summary = calculateAnnualZakat({
    holdings,
    nisabRm,
    zakatRatePct,
    method,
  });

  return c.json({
    settings: { nisabRm, zakatRatePct, method },
    summary,
    items,
  });
});
