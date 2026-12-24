import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../types.js";
import { requireAdmin, writeAuditLog } from "../lib/auth.js";
import { generateRandomToken, hashPassword } from "../lib/crypto.js";

function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  );
}

const birthDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tarikh wajib YYYY-MM-DD")
  .refine(isCalendarDate, "Tarikh tidak sah");

const createFamilyAccountSchema = z.object({
  displayName: z.string().trim().min(2, "Nama paparan minimum 2 aksara").max(80),
  email: z.string().email("Emel tidak sah"),
  birthDate: birthDateSchema.optional().nullable(),
});

const patchFamilyAccountSchema = z.object({
  displayName: z.string().trim().min(2, "Nama paparan minimum 2 aksara").max(80).optional(),
  email: z.string().email("Emel tidak sah").optional(),
  birthDate: birthDateSchema.optional().nullable(),
});

interface FamilyAccountRow {
  id: string;
  email: string;
  display_name: string;
  is_pending: number;
  birth_date: string | null;
  created_at: string;
}

const FAMILY_ACCOUNT_SELECT = `
  SELECT u.id, u.email, u.display_name, u.is_pending, u.created_at,
         (SELECT p.birth_date FROM profiles p
           WHERE p.owner_user_id = u.id AND p.type = 'SELF'
           ORDER BY p.created_at ASC, p.id ASC LIMIT 1) AS birth_date
  FROM users u`;

function formatAccount(row: FamilyAccountRow) {
  return {
    id: row.id,
    displayName: row.display_name,
    email: row.email,
    pending: row.is_pending === 1,
    birthDate: row.birth_date ?? null,
    createdAt: row.created_at,
  };
}

export const familyRoutes = new Hono<AppEnv>();

// Only ADMINs manage family main accounts, and only the accounts they own.
familyRoutes.use("*", requireAdmin);

familyRoutes.get("/accounts", async (c) => {
  const actor = c.get("user")!;
  const { results } = await c.env.DB.prepare(
    `${FAMILY_ACCOUNT_SELECT}
     WHERE u.family_owner_user_id = ?
     ORDER BY u.created_at ASC, u.rowid ASC`,
  )
    .bind(actor.id)
    .all<FamilyAccountRow>();

  return c.json({ accounts: (results ?? []).map(formatAccount) });
});

familyRoutes.post("/accounts", async (c) => {
  const actor = c.get("user")!;
  const body = await c.req.json().catch(() => null);
  const parsed = createFamilyAccountSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  const displayName = parsed.data.displayName.trim();
  const birthDate = parsed.data.birthDate ?? null;

  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first();
  if (existing) {
    return c.json({ error: "Emel ini sudah wujud dalam sistem." }, 409);
  }

  const userId = crypto.randomUUID();
  const profileId = crypto.randomUUID();
  // The account cannot log in until setup-account replaces this random secret.
  const passwordHash = await hashPassword(generateRandomToken(48));

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO users (id, email, display_name, password_hash, role, must_change_password, is_active, is_pending, family_owner_user_id)
         VALUES (?, ?, ?, ?, 'USER', 0, 1, 1, ?)`,
      ).bind(userId, email, displayName, passwordHash, actor.id),
      c.env.DB.prepare(
        "INSERT INTO profiles (id, owner_user_id, name, type, birth_date) VALUES (?, ?, ?, 'SELF', ?)",
      ).bind(profileId, userId, displayName, birthDate),
      c.env.DB.prepare(
        "INSERT INTO user_settings (user_id, theme, language, zakat_nisab_rm, zakat_rate_pct, zakat_method) VALUES (?, 'light', 'ms', 38748.00, 2.50, 'HARTA')",
      ).bind(userId),
    ]);
  } catch {
    // Handles the race where another request registered the same email first.
    const duplicate = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?")
      .bind(email)
      .first();
    if (duplicate) {
      return c.json({ error: "Emel ini sudah wujud dalam sistem." }, 409);
    }
    return c.json({ error: "Gagal mencipta akaun keluarga." }, 500);
  }

  const row = await c.env.DB.prepare(`${FAMILY_ACCOUNT_SELECT} WHERE u.id = ?`)
    .bind(userId)
    .first<FamilyAccountRow>();

  await writeAuditLog(c.env.DB, actor.id, "CREATE_FAMILY_ACCOUNT", userId, {
    email,
    displayName,
  });

  return c.json(
    {
      account: formatAccount(
        row ?? {
          id: userId,
          email,
          display_name: displayName,
          is_pending: 1,
          birth_date: birthDate,
          created_at: new Date().toISOString(),
        },
      ),
    },
    201,
  );
});

familyRoutes.patch("/accounts/:id", async (c) => {
  const actor = c.get("user")!;
  const targetId = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = patchFamilyAccountSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  // Ownership is part of the lookup so other admins' accounts are indistinguishable from missing ones.
  const existing = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.display_name, u.is_pending, u.created_at,
            (SELECT p.birth_date FROM profiles p
              WHERE p.owner_user_id = u.id AND p.type = 'SELF'
              ORDER BY p.created_at ASC, p.id ASC LIMIT 1) AS birth_date,
            (SELECT p.id FROM profiles p
              WHERE p.owner_user_id = u.id AND p.type = 'SELF'
              ORDER BY p.created_at ASC, p.id ASC LIMIT 1) AS self_profile_id
     FROM users u
     WHERE u.id = ? AND u.family_owner_user_id = ?`,
  )
    .bind(targetId, actor.id)
    .first<FamilyAccountRow & { self_profile_id: string | null }>();
  if (!existing) {
    return c.json({ error: "Akaun keluarga tidak dijumpai." }, 404);
  }

  const nextEmail = parsed.data.email ? parsed.data.email.trim().toLowerCase() : existing.email;
  const nextDisplayName =
    parsed.data.displayName !== undefined
      ? parsed.data.displayName.trim()
      : existing.display_name;
  const nextBirthDate =
    parsed.data.birthDate !== undefined ? parsed.data.birthDate : existing.birth_date;

  if (nextEmail !== existing.email) {
    const duplicate = await c.env.DB.prepare(
      "SELECT id FROM users WHERE email = ? AND id <> ?",
    )
      .bind(nextEmail, targetId)
      .first();
    if (duplicate) {
      return c.json({ error: "Emel ini sudah wujud dalam sistem." }, 409);
    }
  }

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `UPDATE users SET email = ?, display_name = ?, updated_at = datetime('now') WHERE id = ?`,
    ).bind(nextEmail, nextDisplayName, targetId),
  ];

  if (existing.self_profile_id) {
    statements.push(
      c.env.DB.prepare(
        "UPDATE profiles SET name = ?, birth_date = ?, updated_at = datetime('now') WHERE id = ?",
      ).bind(nextDisplayName, nextBirthDate, existing.self_profile_id),
    );
  } else {
    // Self-heal a pending account whose SELF profile was never created.
    statements.push(
      c.env.DB.prepare(
        "INSERT INTO profiles (id, owner_user_id, name, type, birth_date) VALUES (?, ?, ?, 'SELF', ?)",
      ).bind(crypto.randomUUID(), targetId, nextDisplayName, nextBirthDate),
    );
  }

  try {
    await c.env.DB.batch(statements);
  } catch {
    // Handles the race where another account claimed the new email first.
    const duplicate = await c.env.DB.prepare(
      "SELECT id FROM users WHERE email = ? AND id <> ?",
    )
      .bind(nextEmail, targetId)
      .first();
    if (duplicate) {
      return c.json({ error: "Emel ini sudah wujud dalam sistem." }, 409);
    }
    return c.json({ error: "Gagal mengemas kini akaun keluarga." }, 500);
  }

  const row = await c.env.DB.prepare(`${FAMILY_ACCOUNT_SELECT} WHERE u.id = ?`)
    .bind(targetId)
    .first<FamilyAccountRow>();

  await writeAuditLog(c.env.DB, actor.id, "UPDATE_FAMILY_ACCOUNT", targetId, {
    email: nextEmail,
    displayName: nextDisplayName,
    birthDateChanged: parsed.data.birthDate !== undefined,
  });

  return c.json({
    ok: true,
    account: formatAccount(
      row ?? {
        id: targetId,
        email: nextEmail,
        display_name: nextDisplayName,
        is_pending: existing.is_pending,
        birth_date: nextBirthDate,
        created_at: existing.created_at,
      },
    ),
  });
});
