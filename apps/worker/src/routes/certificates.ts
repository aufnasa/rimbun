import { Hono } from "hono";
import { z } from "zod";
import { calculateCertificateDividend, type FundCode, type ZakatClass } from "@rimbun/finance-core";
import type { AppEnv } from "../types.js";
import { getProfileAccess, requireAuth } from "../lib/auth.js";
import { countActiveMonthsInFy, getCurrentFyEndYear, getTodayIsoMY } from "../lib/fiscal.js";

const fundCodes = ["ASB", "ASB2", "ASB3_DIDIK", "ASM", "ASM2_WAWASAN", "ASM3"] as const;

function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  );
}

const startDateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tarikh wajib YYYY-MM-DD")
  .refine(isCalendarDate, "Tarikh tidak sah");

const createCertSchema = z.object({
  profileId: z.string().min(1),
  fundCode: z.enum(fundCodes),
  label: z.string().trim().min(1, "Label sijil diperlukan").max(100),
  certificateValueRm: z.number().positive("Nilai sijil mesti melebihi RM0.00").max(50_000_000),
  startDate: startDateField,
  zakatClass: z.enum(["A", "B"]).default("A"),
  customDividendRate: z.number().min(0).max(50).optional().nullable(),
});

const patchCertSchema = z.object({
  label: z.string().trim().min(1).max(100).optional(),
  certificateValueRm: z.number().positive().max(50_000_000).optional(),
  startDate: startDateField.optional(),
  zakatClass: z.enum(["A", "B"]).optional(),
  customDividendRate: z.number().min(0).max(50).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const certificateRoutes = new Hono<AppEnv>();

certificateRoutes.use("*", requireAuth);

certificateRoutes.get("/", async (c) => {
  const user = c.get("user")!;
  const profileFilter = c.req.query("profileId");
  const todayIso = getTodayIsoMY();

  const query = `
    SELECT c.id, c.profile_id, p.name as profile_name, p.owner_user_id, c.fund_code, c.label,
           c.certificate_value_rm, c.start_date, c.zakat_class, c.custom_dividend_rate, c.is_active,
           f.fy_end_month, f.fy_end_day, f.default_dividend_rate
    FROM financing_certificates c
    JOIN profiles p ON p.id = c.profile_id
    JOIN fund_catalog f ON f.code = c.fund_code
    WHERE (
      p.owner_user_id = ?
      OR EXISTS (
        SELECT 1 FROM profile_shares ps
        WHERE ps.profile_id = p.id AND ps.shared_with_user_id = ?
      )
    )
    ${profileFilter ? "AND c.profile_id = ?" : ""}
    ORDER BY c.created_at ASC
  `;

  const stmt = profileFilter
    ? c.env.DB.prepare(query).bind(user.id, user.id, profileFilter)
    : c.env.DB.prepare(query).bind(user.id, user.id);

  const { results } = await stmt.all<{
    id: string;
    profile_id: string;
    profile_name: string;
    owner_user_id: string;
    fund_code: FundCode;
    label: string;
    certificate_value_rm: number;
    start_date: string;
    zakat_class: ZakatClass;
    custom_dividend_rate: number | null;
    is_active: number;
    fy_end_month: number;
    fy_end_day: number;
    default_dividend_rate: number;
  }>();

  return c.json({
    certificates: (results ?? []).map((cert) => {
      const fyEndYear = getCurrentFyEndYear(cert.fy_end_month, cert.fy_end_day, todayIso);
      const activeMonths = countActiveMonthsInFy(cert.start_date, fyEndYear, cert.fy_end_month);
      const rate = cert.custom_dividend_rate ?? cert.default_dividend_rate;
      const div = calculateCertificateDividend({
        certificateValueRm: cert.certificate_value_rm,
        activeMonths,
        dividendRatePct: rate,
        zakatClass: cert.zakat_class,
      });
      return {
        id: cert.id,
        profileId: cert.profile_id,
        profileName: cert.profile_name,
        permission: cert.owner_user_id === user.id ? "OWNER" : "VIEW_ONLY",
        fundCode: cert.fund_code,
        label: cert.label,
        certificateValueRm: cert.certificate_value_rm,
        startDate: cert.start_date,
        zakatClass: cert.zakat_class,
        customDividendRate: cert.custom_dividend_rate,
        effectiveDividendRate: rate,
        isActive: cert.is_active === 1,
        activeMonths,
        estimatedGrossDividendRm: div.grossDividend,
        estimatedNetDividendRm: div.netDividend,
      };
    }),
  });
});

certificateRoutes.post("/", async (c) => {
  const user = c.get("user")!;
  const body = await c.req.json().catch(() => null);
  const parsed = createCertSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const access = await getProfileAccess(c.env.DB, parsed.data.profileId, user.id);
  if (access.access === "NONE") {
    return c.json({ error: "Profil tidak dijumpai." }, 404);
  }
  if (access.access !== "OWNER") {
    return c.json({ error: "Akses lihat sahaja tidak dibenarkan menambah sijil ASBF." }, 403);
  }

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO financing_certificates (id, profile_id, fund_code, label, certificate_value_rm, start_date, zakat_class, custom_dividend_rate, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
  )
    .bind(
      id,
      parsed.data.profileId,
      parsed.data.fundCode,
      parsed.data.label.trim(),
      parsed.data.certificateValueRm,
      parsed.data.startDate,
      parsed.data.zakatClass,
      parsed.data.customDividendRate ?? null,
    )
    .run();

  return c.json({ id }, 201);
});

certificateRoutes.patch("/:id", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");
  const cert = await c.env.DB.prepare("SELECT id, profile_id FROM financing_certificates WHERE id = ?")
    .bind(id)
    .first<{ id: string; profile_id: string }>();
  if (!cert) {
    return c.json({ error: "Sijil pembiayaan tidak dijumpai." }, 404);
  }

  const access = await getProfileAccess(c.env.DB, cert.profile_id, user.id);
  if (access.access === "NONE") {
    return c.json({ error: "Sijil pembiayaan tidak dijumpai." }, 404);
  }
  if (access.access !== "OWNER") {
    return c.json({ error: "Akses lihat sahaja tidak dibenarkan menyunting sijil." }, 403);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = patchCertSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const updates: string[] = ["updated_at = datetime('now')"];
  const binds: unknown[] = [];
  if (parsed.data.label !== undefined) {
    updates.push("label = ?");
    binds.push(parsed.data.label.trim());
  }
  if (parsed.data.certificateValueRm !== undefined) {
    updates.push("certificate_value_rm = ?");
    binds.push(parsed.data.certificateValueRm);
  }
  if (parsed.data.startDate !== undefined) {
    updates.push("start_date = ?");
    binds.push(parsed.data.startDate);
  }
  if (parsed.data.zakatClass !== undefined) {
    updates.push("zakat_class = ?");
    binds.push(parsed.data.zakatClass);
  }
  if (parsed.data.customDividendRate !== undefined) {
    updates.push("custom_dividend_rate = ?");
    binds.push(parsed.data.customDividendRate);
  }
  if (parsed.data.isActive !== undefined) {
    updates.push("is_active = ?");
    binds.push(parsed.data.isActive ? 1 : 0);
  }
  binds.push(id);

  await c.env.DB.prepare(`UPDATE financing_certificates SET ${updates.join(", ")} WHERE id = ?`)
    .bind(...binds)
    .run();

  return c.json({ ok: true });
});

certificateRoutes.delete("/:id", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");
  const cert = await c.env.DB.prepare("SELECT id, profile_id FROM financing_certificates WHERE id = ?")
    .bind(id)
    .first<{ id: string; profile_id: string }>();
  if (!cert) {
    return c.json({ error: "Sijil pembiayaan tidak dijumpai." }, 404);
  }

  const access = await getProfileAccess(c.env.DB, cert.profile_id, user.id);
  if (access.access === "NONE") {
    return c.json({ error: "Sijil pembiayaan tidak dijumpai." }, 404);
  }
  if (access.access !== "OWNER") {
    return c.json({ error: "Akses lihat sahaja tidak dibenarkan memadam sijil." }, 403);
  }

  await c.env.DB.prepare("DELETE FROM financing_certificates WHERE id = ?").bind(id).run();
  return c.json({ ok: true });
});
