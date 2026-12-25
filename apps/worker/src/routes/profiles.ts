import { Hono } from "hono";
import { z } from "zod";
import {
  calculateBmbDividend,
  calculateCertificateDividend,
  type FundCode,
  type LedgerTransaction,
  type ZakatClass,
} from "@rimbun/finance-core";
import type { AppEnv } from "../types.js";
import { getProfileAccess, requireAuth, writeAuditLog } from "../lib/auth.js";
import { countActiveMonthsInFy, getCurrentFyEndYear, getTodayIsoMY } from "../lib/fiscal.js";

function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  );
}

const birthDateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tarikh wajib YYYY-MM-DD")
  .refine(isCalendarDate, "Tarikh tidak sah");

const createProfileSchema = z.object({
  name: z.string().trim().min(1, "Nama sub-profil diperlukan").max(80),
  birthDate: birthDateField.optional().nullable(),
});

const patchProfileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  birthDate: birthDateField.optional().nullable(),
});

const shareSchema = z.object({
  email: z.string().email("Emel pengguna sasaran tidak sah"),
});

const transferSchema = z.object({
  targetEmail: z.string().email("Emel akaun anak tidak sah"),
});

interface ProfileRow {
  id: string;
  owner_user_id: string;
  owner_name: string;
  name: string;
  type: "SELF" | "CHILD";
  birth_date: string | null;
  created_at: string;
}

interface LedgerRow {
  id: string;
  profile_id: string;
  fund_code: FundCode;
  fund_name: string;
  fy_end_month: number;
  fy_end_day: number;
  max_limit_rm: number | null;
  default_dividend_rate: number;
  account_number_masked: string | null;
  zakat_class: ZakatClass;
  custom_dividend_rate: number | null;
  monthly_target_rm: number;
}

export const profileRoutes = new Hono<AppEnv>();

profileRoutes.use("*", requireAuth);

profileRoutes.get("/", async (c) => {
  const user = c.get("user")!;
  const todayIso = getTodayIsoMY();

  const ownedRes = await c.env.DB.prepare(
    `SELECT p.id, p.owner_user_id, u.display_name as owner_name, p.name, p.type, p.birth_date, p.created_at
     FROM profiles p
     JOIN users u ON u.id = p.owner_user_id
     WHERE p.owner_user_id = ?
     ORDER BY CASE p.type WHEN 'SELF' THEN 0 ELSE 1 END, p.created_at ASC`,
  )
    .bind(user.id)
    .all<ProfileRow>();

  const sharedRes = await c.env.DB.prepare(
    `SELECT p.id, p.owner_user_id, u.display_name as owner_name, p.name, p.type, p.birth_date, p.created_at
     FROM profile_shares ps
     JOIN profiles p ON p.id = ps.profile_id
     JOIN users u ON u.id = p.owner_user_id
     WHERE ps.shared_with_user_id = ?
     ORDER BY p.created_at ASC`,
  )
    .bind(user.id)
    .all<ProfileRow>();

  const ownedProfiles = ownedRes.results ?? [];
  const sharedProfiles = sharedRes.results ?? [];
  const allIds = [...ownedProfiles, ...sharedProfiles].map((p) => p.id);

  if (allIds.length === 0) {
    return c.json({ profiles: [], sharedProfiles: [] });
  }

  const placeholders = allIds.map(() => "?").join(",");

  const ledgersRes = await c.env.DB.prepare(
    `SELECT l.id, l.profile_id, l.fund_code, f.name as fund_name, f.fy_end_month, f.fy_end_day,
            f.max_limit_rm, f.default_dividend_rate, l.account_number_masked, l.zakat_class,
            l.custom_dividend_rate, l.monthly_target_rm
     FROM ledgers l
     JOIN fund_catalog f ON f.code = l.fund_code
     WHERE l.profile_id IN (${placeholders})
     ORDER BY l.fund_code ASC`,
  )
    .bind(...allIds)
    .all<LedgerRow>();

  const ledgers = ledgersRes.results ?? [];
  const ledgerIds = ledgers.map((l) => l.id);

  let txnsByLedger = new Map<string, LedgerTransaction[]>();
  if (ledgerIds.length > 0) {
    const txnPlaceholders = ledgerIds.map(() => "?").join(",");
    const txnsRes = await c.env.DB.prepare(
      `SELECT ledger_id, txn_date, txn_type, amount_rm FROM transactions WHERE ledger_id IN (${txnPlaceholders}) ORDER BY txn_date ASC`,
    )
      .bind(...ledgerIds)
      .all<{ ledger_id: string; txn_date: string; txn_type: LedgerTransaction["txnType"]; amount_rm: number }>();

    for (const t of txnsRes.results ?? []) {
      const arr = txnsByLedger.get(t.ledger_id) ?? [];
      arr.push({ txnDate: t.txn_date, txnType: t.txn_type, amountRm: t.amount_rm });
      txnsByLedger.set(t.ledger_id, arr);
    }
  }

  const certsRes = await c.env.DB.prepare(
    `SELECT c.id, c.profile_id, c.fund_code, c.label, c.certificate_value_rm, c.start_date,
            c.zakat_class, c.custom_dividend_rate, c.is_active, f.fy_end_month, f.fy_end_day, f.default_dividend_rate
     FROM financing_certificates c
     JOIN fund_catalog f ON f.code = c.fund_code
     WHERE c.profile_id IN (${placeholders})
     ORDER BY c.created_at ASC`,
  )
    .bind(...allIds)
    .all<{
      id: string;
      profile_id: string;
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

  const sharesRes = await c.env.DB.prepare(
    `SELECT ps.profile_id, ps.shared_with_user_id as user_id, u.email, u.display_name, ps.permission
     FROM profile_shares ps
     JOIN users u ON u.id = ps.shared_with_user_id
     WHERE ps.profile_id IN (${placeholders})`,
  )
    .bind(...allIds)
    .all<{
      profile_id: string;
      user_id: string;
      email: string;
      display_name: string;
      permission: string;
    }>();

  function formatProfile(p: ProfileRow, permission: "OWNER" | "VIEW_ONLY") {
    const profileLedgers = ledgers
      .filter((l) => l.profile_id === p.id)
      .map((l) => {
        const rate = l.custom_dividend_rate ?? l.default_dividend_rate;
        const fyEndYear = getCurrentFyEndYear(l.fy_end_month, l.fy_end_day, todayIso);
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
        return {
          id: l.id,
          profileId: l.profile_id,
          fundCode: l.fund_code,
          fundName: l.fund_name,
          fyEndYear,
          fyEndMonth: l.fy_end_month,
          fyEndDay: l.fy_end_day,
          maxLimitRm: l.max_limit_rm,
          accountNumberMasked: l.account_number_masked,
          zakatClass: l.zakat_class,
          defaultDividendRate: l.default_dividend_rate,
          customDividendRate: l.custom_dividend_rate,
          effectiveDividendRate: rate,
          monthlyTargetRm: l.monthly_target_rm,
          currentBalanceRm: bmb.endingBalance,
          averageBmbRm: bmb.averageBmb,
          estimatedGrossDividendRm: bmb.grossDividend,
          estimatedNetDividendRm: bmb.netDividend,
        };
      });

    const profileCerts = (certsRes.results ?? [])
      .filter((cert) => cert.profile_id === p.id && cert.is_active === 1)
      .map((cert) => {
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
          fundCode: cert.fund_code,
          label: cert.label,
          certificateValueRm: cert.certificate_value_rm,
          startDate: cert.start_date,
          zakatClass: cert.zakat_class,
          customDividendRate: cert.custom_dividend_rate,
          effectiveDividendRate: rate,
          estimatedGrossDividendRm: div.grossDividend,
          estimatedNetDividendRm: div.netDividend,
          isActive: true,
        };
      });

    const shares =
      permission === "OWNER"
        ? (sharesRes.results ?? [])
            .filter((s) => s.profile_id === p.id)
            .map((s) => ({
              userId: s.user_id,
              email: s.email,
              displayName: s.display_name,
              permission: s.permission,
            }))
        : [];

    const totalCashBalanceRm = profileLedgers.reduce((s, l) => s + l.currentBalanceRm, 0);
    const totalCertValueRm = profileCerts.reduce((s, cert) => s + cert.certificateValueRm, 0);
    const estimatedDividendRm =
      profileLedgers.reduce((s, l) => s + l.estimatedNetDividendRm, 0) +
      profileCerts.reduce((s, cert) => s + cert.estimatedNetDividendRm, 0);

    return {
      id: p.id,
      ownerUserId: p.owner_user_id,
      ownerName: p.owner_name,
      name: p.name,
      type: p.type,
      birthDate: p.birth_date,
      permission,
      totalCashBalanceRm: Math.round(totalCashBalanceRm * 100) / 100,
      totalCertValueRm: Math.round(totalCertValueRm * 100) / 100,
      estimatedDividendRm: Math.round(estimatedDividendRm * 100) / 100,
      ledgers: profileLedgers,
      certificates: profileCerts,
      shares,
    };
  }

  return c.json({
    profiles: ownedProfiles.map((p) => formatProfile(p, "OWNER")),
    sharedProfiles: sharedProfiles.map((p) => formatProfile(p, "VIEW_ONLY")),
  });
});

profileRoutes.post("/", async (c) => {
  const user = c.get("user")!;
  const body = await c.req.json().catch(() => null);
  const parsed = createProfileSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const profileId = crypto.randomUUID();
  await c.env.DB.prepare(
    "INSERT INTO profiles (id, owner_user_id, name, type, birth_date) VALUES (?, ?, ?, 'CHILD', ?)",
  )
    .bind(profileId, user.id, parsed.data.name.trim(), parsed.data.birthDate ?? null)
    .run();

  await writeAuditLog(c.env.DB, user.id, "CREATE_CHILD_PROFILE", profileId, {
    name: parsed.data.name.trim(),
  });

  return c.json(
    {
      profile: {
        id: profileId,
        ownerUserId: user.id,
        name: parsed.data.name.trim(),
        type: "CHILD",
        birthDate: parsed.data.birthDate ?? null,
        permission: "OWNER",
      },
    },
    201,
  );
});

profileRoutes.patch("/:id", async (c) => {
  const user = c.get("user")!;
  const profileId = c.req.param("id");
  const access = await getProfileAccess(c.env.DB, profileId, user.id);
  if (access.access === "NONE") {
    return c.json({ error: "Profil tidak dijumpai." }, 404);
  }
  if (access.access !== "OWNER") {
    return c.json({ error: "Akses lihat sahaja tidak dibenarkan menyunting profil." }, 403);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = patchProfileSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const updates: string[] = ["updated_at = datetime('now')"];
  const binds: unknown[] = [];
  if (parsed.data.name !== undefined) {
    updates.push("name = ?");
    binds.push(parsed.data.name.trim());
  }
  if (parsed.data.birthDate !== undefined) {
    updates.push("birth_date = ?");
    binds.push(parsed.data.birthDate);
  }
  binds.push(profileId);

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(`UPDATE profiles SET ${updates.join(", ")} WHERE id = ?`).bind(...binds),
  ];
  // The SELF profile name is also the account display name used by auth and the family list.
  if (access.type === "SELF" && parsed.data.name !== undefined) {
    statements.push(
      c.env.DB.prepare(
        "UPDATE users SET display_name = ?, updated_at = datetime('now') WHERE id = ?",
      ).bind(parsed.data.name.trim(), user.id),
    );
  }
  await c.env.DB.batch(statements);

  return c.json({ ok: true });
});

profileRoutes.delete("/:id", async (c) => {
  const user = c.get("user")!;
  const profileId = c.req.param("id");
  const access = await getProfileAccess(c.env.DB, profileId, user.id);
  if (access.access === "NONE") {
    return c.json({ error: "Profil tidak dijumpai." }, 404);
  }
  if (access.access !== "OWNER") {
    return c.json({ error: "Akses lihat sahaja tidak dibenarkan memadam profil." }, 403);
  }
  if (access.type === "SELF") {
    return c.json({ error: "Profil utama tidak boleh dipadam." }, 400);
  }

  await c.env.DB.prepare("DELETE FROM profiles WHERE id = ?").bind(profileId).run();
  await writeAuditLog(c.env.DB, user.id, "DELETE_CHILD_PROFILE", profileId);
  return c.json({ ok: true });
});

profileRoutes.post("/:id/shares", async (c) => {
  const user = c.get("user")!;
  const profileId = c.req.param("id");
  const access = await getProfileAccess(c.env.DB, profileId, user.id);
  if (access.access === "NONE") {
    return c.json({ error: "Profil tidak dijumpai." }, 404);
  }
  if (access.access !== "OWNER") {
    return c.json({ error: "Hanya pemilik boleh mengurus perkongsian." }, 403);
  }
  if (access.type !== "CHILD") {
    return c.json({ error: "Hanya sub-profil anak boleh dikongsi secara lihat sahaja." }, 400);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = shareSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Emel tidak sah." }, 400);
  }

  const target = await c.env.DB.prepare(
    "SELECT id, email, display_name FROM users WHERE email = ? AND is_active = 1",
  )
    .bind(parsed.data.email.trim().toLowerCase())
    .first<{ id: string; email: string; display_name: string }>();

  if (!target) {
    return c.json({ error: "Pengguna berdaftar dengan emel tersebut tidak dijumpai." }, 404);
  }
  if (target.id === user.id) {
    return c.json({ error: "Tidak boleh berkongsi profil dengan akaun sendiri." }, 400);
  }

  const shareId = crypto.randomUUID();
  await c.env.DB.prepare(
    "INSERT OR REPLACE INTO profile_shares (id, profile_id, shared_with_user_id, permission) VALUES (?, ?, ?, 'VIEW_ONLY')",
  )
    .bind(shareId, profileId, target.id)
    .run();

  await writeAuditLog(c.env.DB, user.id, "SHARE_PROFILE", profileId, {
    sharedWithUserId: target.id,
    permission: "VIEW_ONLY",
  });

  return c.json(
    {
      share: {
        userId: target.id,
        email: target.email,
        displayName: target.display_name,
        permission: "VIEW_ONLY",
      },
    },
    201,
  );
});

profileRoutes.delete("/:id/shares/:userId", async (c) => {
  const user = c.get("user")!;
  const profileId = c.req.param("id");
  const targetUserId = c.req.param("userId");
  const access = await getProfileAccess(c.env.DB, profileId, user.id);
  if (access.access === "NONE") {
    return c.json({ error: "Profil tidak dijumpai." }, 404);
  }
  if (access.access !== "OWNER") {
    return c.json({ error: "Hanya pemilik boleh membatalkan perkongsian." }, 403);
  }

  await c.env.DB.prepare(
    "DELETE FROM profile_shares WHERE profile_id = ? AND shared_with_user_id = ?",
  )
    .bind(profileId, targetUserId)
    .run();

  await writeAuditLog(c.env.DB, user.id, "REVOKE_SHARE", profileId, {
    revokedUserId: targetUserId,
  });

  return c.json({ ok: true });
});

profileRoutes.post("/:id/transfer", async (c) => {
  const user = c.get("user")!;
  const profileId = c.req.param("id");
  const access = await getProfileAccess(c.env.DB, profileId, user.id);
  if (access.access === "NONE") {
    return c.json({ error: "Profil tidak dijumpai." }, 404);
  }
  if (access.access !== "OWNER") {
    return c.json({ error: "Hanya pemilik boleh menyerahkan sub-profil." }, 403);
  }
  if (access.type !== "CHILD") {
    return c.json({ error: "Hanya sub-profil anak boleh diserahkan menjadi akaun utama." }, 400);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = transferSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Emel tidak sah." }, 400);
  }

  const target = await c.env.DB.prepare(
    "SELECT id, email, display_name FROM users WHERE email = ? AND is_active = 1",
  )
    .bind(parsed.data.targetEmail.trim().toLowerCase())
    .first<{ id: string; email: string; display_name: string }>();

  if (!target) {
    return c.json({ error: "Akaun pengguna anak tidak dijumpai." }, 404);
  }
  if (target.id === user.id) {
    return c.json({ error: "Tidak boleh menyerahkan sub-profil kepada akaun sendiri." }, 400);
  }

  // Transfer ownership, promote CHILD -> SELF, and revoke all prior VIEW_ONLY shares atomically.
  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE profiles SET owner_user_id = ?, type = 'SELF', updated_at = datetime('now') WHERE id = ?",
    ).bind(target.id, profileId),
    c.env.DB.prepare("DELETE FROM profile_shares WHERE profile_id = ?").bind(profileId),
  ]);

  await writeAuditLog(c.env.DB, user.id, "TRANSFER_PROFILE", profileId, {
    fromUserId: user.id,
    toUserId: target.id,
    toEmail: target.email,
  });

  return c.json({
    ok: true,
    transferredTo: {
      id: target.id,
      email: target.email,
      displayName: target.display_name,
    },
  });
});
