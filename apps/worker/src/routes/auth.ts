import { Hono, type Context } from "hono";
import { z } from "zod";
import type { AppEnv, UserRole } from "../types.js";
import {
  clearSessionCookie,
  issueSessionCookie,
  requireAuth,
  writeAuditLog,
} from "../lib/auth.js";
import { hashPassword, sha256Hex, verifyPassword } from "../lib/crypto.js";
import {
  checkLoginRateLimit,
  checkRateLimit,
  clearLoginRateLimit,
  clearRateLimit,
  recordFailedLogin,
  recordRateLimitHit,
} from "../lib/rateLimit.js";

const setupSchema = z.object({
  email: z.string().email("Emel tidak sah"),
  displayName: z.string().trim().min(2, "Nama paparan minimum 2 aksara").max(80),
  password: z.string().min(8, "Kata laluan minimum 8 aksara").max(128),
});

const loginSchema = z.object({
  email: z.string().email("Emel tidak sah"),
  password: z.string().min(1, "Kata laluan diperlukan"),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, "Kata laluan baharu minimum 8 aksara").max(128),
});

const acceptInviteSchema = z.object({
  token: z.string().min(16),
  password: z.string().min(8, "Kata laluan minimum 8 aksara").max(128),
});

const lookupSchema = z.object({
  email: z.string().email("Emel tidak sah"),
});

const setupAccountSchema = z.object({
  email: z.string().email("Emel tidak sah"),
  password: z.string().min(8, "Kata laluan minimum 8 aksara").max(128),
});

function clientIp(c: Context<AppEnv>): string {
  return c.req.header("cf-connecting-ip") ?? "local";
}

async function enforceRateLimit(
  c: Context<AppEnv>,
  key: string,
  maxAttempts: number,
): Promise<boolean> {
  const status = await checkRateLimit(c.env.KV, key, maxAttempts);
  if (!status.allowed) return false;
  await recordRateLimitHit(c.env.KV, key);
  return true;
}

export const authRoutes = new Hono<AppEnv>();

authRoutes.get("/status", async (c) => {
  try {
    const row = await c.env.DB.prepare("SELECT COUNT(*) as count FROM users").first<{
      count: number;
    }>();
    const userCount = row?.count ?? 0;
    const user = c.get("user");
    return c.json({
      needsSetup: userCount === 0,
      authenticated: user !== null,
      user,
    });
  } catch {
    return c.json({
      needsSetup: true,
      authenticated: false,
      user: null,
    });
  }
});

authRoutes.post("/setup", async (c) => {
  const existing = await c.env.DB.prepare("SELECT COUNT(*) as count FROM users").first<{
    count: number;
  }>();
  if ((existing?.count ?? 0) > 0) {
    return c.json(
      { error: "Pendaftaran awam telah dikunci selepas akaun pentadbir pertama dicipta." },
      403,
    );
  }

  const body = await c.req.json().catch(() => null);
  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  const displayName = parsed.data.displayName.trim();
  const passwordHash = await hashPassword(parsed.data.password);
  const userId = crypto.randomUUID();
  const profileId = crypto.randomUUID();

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO users (id, email, display_name, password_hash, role, must_change_password, is_active) VALUES (?, ?, ?, ?, 'ADMIN', 0, 1)",
      ).bind(userId, email, displayName, passwordHash),
      c.env.DB.prepare(
        "INSERT INTO profiles (id, owner_user_id, name, type) VALUES (?, ?, ?, 'SELF')",
      ).bind(profileId, userId, displayName),
      c.env.DB.prepare(
        "INSERT INTO user_settings (user_id, theme, zakat_nisab_rm, zakat_rate_pct, zakat_method) VALUES (?, 'light', 38748.00, 2.50, 'HARTA')",
      ).bind(userId),
    ]);
  } catch {
    // Handles race condition where another request created the first user.
    const recheck = await c.env.DB.prepare("SELECT COUNT(*) as count FROM users").first<{
      count: number;
    }>();
    if ((recheck?.count ?? 0) > 0) {
      return c.json({ error: "Pendaftaran awam telah dikunci." }, 403);
    }
    return c.json({ error: "Gagal mencipta akaun pentadbir." }, 500);
  }

  await writeAuditLog(c.env.DB, userId, "BOOTSTRAP_ADMIN", userId, { email });
  await issueSessionCookie(c, userId);

  return c.json(
    {
      user: {
        id: userId,
        email,
        displayName,
        role: "ADMIN" as UserRole,
        mustChangePassword: false,
      },
      profileId,
    },
    201,
  );
});

authRoutes.post("/lookup", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = lookupSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  const lookupAllowed = await enforceRateLimit(c, `ratelimit:lookup:${clientIp(c)}`, 30);
  if (!lookupAllowed) {
    return c.json({ error: "Terlalu banyak semakan emel. Sila cuba lagi dalam 15 minit." }, 429);
  }
  const row = await c.env.DB.prepare(
    "SELECT display_name, is_active, is_pending, password_hash FROM users WHERE email = ?",
  )
    .bind(email)
    .first<{
      display_name: string;
      is_active: number;
      is_pending: number;
      password_hash: string | null;
    }>();

  if (!row || row.is_active !== 1) {
    return c.json({ state: "none" as const });
  }

  const hasPassword = typeof row.password_hash === "string" && row.password_hash.trim() !== "";
  const state =
    row.is_pending === 1 ? ("new" as const) : hasPassword ? ("ready" as const) : ("reset" as const);

  return c.json({
    state,
    displayName: row.display_name,
  });
});

// First login for an ADMIN-created pending family account: the user chooses their own password.
authRoutes.post("/setup-account", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = setupAccountSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  const setupKey = `ratelimit:setup-account:${clientIp(c)}:${email}`;
  if (!(await enforceRateLimit(c, setupKey, 10))) {
    return c.json({ error: "Terlalu banyak percubaan tetapan kata laluan. Sila cuba lagi dalam 15 minit." }, 429);
  }
  const row = await c.env.DB.prepare(
    "SELECT id, email, display_name, role, is_active, is_pending, password_hash FROM users WHERE email = ?",
  )
    .bind(email)
    .first<{
      id: string;
      email: string;
      display_name: string;
      role: UserRole;
      is_active: number;
      is_pending: number;
      password_hash: string | null;
    }>();

  if (!row || row.is_active !== 1) {
    return c.json({ error: "Akaun tidak dijumpai." }, 404);
  }

  const hasPassword = typeof row.password_hash === "string" && row.password_hash.trim() !== "";
  if (row.is_pending !== 1 && hasPassword) {
    return c.json(
      { error: "Akaun ini telah pun disiapkan. Sila log masuk.", code: "ACCOUNT_ALREADY_SETUP" },
      409,
    );
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const results = await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE users
       SET password_hash = ?, is_pending = 0, must_change_password = 0,
           session_epoch = session_epoch + 1, updated_at = datetime('now')
       WHERE id = ? AND is_active = 1
         AND (is_pending = 1 OR password_hash IS NULL OR TRIM(password_hash) = '')`,
    ).bind(passwordHash, row.id),
    // Self-heal the SELF profile and settings rows if they are missing.
    c.env.DB.prepare(
      `INSERT INTO profiles (id, owner_user_id, name, type)
       SELECT ?, ?, ?, 'SELF'
       WHERE NOT EXISTS (
         SELECT 1 FROM profiles WHERE owner_user_id = ? AND type = 'SELF'
       )`,
    ).bind(crypto.randomUUID(), row.id, row.display_name, row.id),
    c.env.DB.prepare(
      "INSERT OR IGNORE INTO user_settings (user_id, theme, language, zakat_nisab_rm, zakat_rate_pct, zakat_method) VALUES (?, 'light', 'ms', 38748.00, 2.50, 'HARTA')",
    ).bind(row.id),
  ]);

  const changed = (results[0] as { meta?: { changes?: number } } | undefined)?.meta?.changes ?? 0;
  if (changed === 0) {
    return c.json(
      { error: "Akaun ini telah pun disiapkan. Sila log masuk.", code: "ACCOUNT_ALREADY_SETUP" },
      409,
    );
  }

  await clearRateLimit(c.env.KV, setupKey);
  await writeAuditLog(c.env.DB, row.id, row.is_pending === 1 ? "SETUP_ACCOUNT" : "RESET_PASSWORD", row.id, {
    email: row.email,
  });
  await issueSessionCookie(c, row.id);

  return c.json({
    user: {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      mustChangePassword: false,
    },
  });
});

authRoutes.post("/login", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  const ip = c.req.header("cf-connecting-ip") ?? "local";

  const rl = await checkLoginRateLimit(c.env.KV, ip, email);
  if (!rl.allowed) {
    return c.json(
      { error: "Terlalu banyak percubaan log masuk gagal. Sila cuba lagi dalam 15 minit." },
      429,
    );
  }

  const row = await c.env.DB.prepare(
    "SELECT id, email, display_name, password_hash, role, must_change_password, is_active, is_pending FROM users WHERE email = ?",
  )
    .bind(email)
    .first<{
      id: string;
      email: string;
      display_name: string;
      password_hash: string | null;
      role: UserRole;
      must_change_password: number;
      is_active: number;
      is_pending: number;
    }>();

  if (!row || row.is_active !== 1) {
    await recordFailedLogin(c.env.KV, ip, email);
    return c.json({ error: "Emel atau kata laluan tidak tepat." }, 401);
  }

  // Pending and legacy accounts with no usable password must set one first.
  if (row.is_pending === 1 || !row.password_hash || row.password_hash.trim() === "") {
    return c.json(
      {
        error: "Akaun ini belum disiapkan. Sila tetapkan kata laluan anda terlebih dahulu.",
        code: "PASSWORD_SETUP_REQUIRED",
      },
      409,
    );
  }

  const ok = await verifyPassword(parsed.data.password, row.password_hash);
  if (!ok) {
    await recordFailedLogin(c.env.KV, ip, email);
    return c.json({ error: "Emel atau kata laluan tidak tepat." }, 401);
  }

  await clearLoginRateLimit(c.env.KV, ip, email);
  await issueSessionCookie(c, row.id);

  return c.json({
    user: {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      mustChangePassword: row.must_change_password === 1,
    },
  });
});

authRoutes.post("/logout", (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.post("/change-password", requireAuth, async (c) => {
  const user = c.get("user")!;
  const changeKey = `ratelimit:change-password:${clientIp(c)}`;
  if (!(await enforceRateLimit(c, changeKey, 10))) {
    return c.json({ error: "Terlalu banyak percubaan tukar kata laluan. Sila cuba lagi dalam 15 minit." }, 429);
  }
  const body = await c.req.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const row = await c.env.DB.prepare("SELECT password_hash FROM users WHERE id = ?")
    .bind(user.id)
    .first<{ password_hash: string }>();
  if (!row || !(await verifyPassword(parsed.data.currentPassword, row.password_hash))) {
    return c.json({ error: "Kata laluan semasa tidak tepat." }, 400);
  }

  const nextHash = await hashPassword(parsed.data.newPassword);
  await c.env.DB.prepare(
    "UPDATE users SET password_hash = ?, must_change_password = 0, session_epoch = session_epoch + 1, updated_at = datetime('now') WHERE id = ?",
  )
    .bind(nextHash, user.id)
    .run();

  await clearRateLimit(c.env.KV, changeKey);
  // Re-issue a cookie for the new epoch so this session stays valid; other sessions are revoked.
  await issueSessionCookie(c, user.id);

  await writeAuditLog(c.env.DB, user.id, "CHANGE_PASSWORD", user.id);
  return c.json({ ok: true });
});

authRoutes.get("/invite/:token", async (c) => {
  const tokenHash = await sha256Hex(c.req.param("token"));
  const invite = await c.env.DB.prepare(
    "SELECT email, display_name, role, expires_at, used_at FROM user_invites WHERE token_hash = ?",
  )
    .bind(tokenHash)
    .first<{
      email: string;
      display_name: string;
      role: UserRole;
      expires_at: string;
      used_at: string | null;
    }>();

  if (!invite || invite.used_at || new Date(invite.expires_at).getTime() < Date.now()) {
    return c.json({ error: "Pautan jemputan tidak sah atau telah tamat tempoh." }, 404);
  }

  return c.json({
    email: invite.email,
    displayName: invite.display_name,
    role: invite.role,
    expiresAt: invite.expires_at,
  });
});

authRoutes.post("/accept-invite", async (c) => {
  if (!(await enforceRateLimit(c, `ratelimit:accept-invite:${clientIp(c)}`, 20))) {
    return c.json({ error: "Terlalu banyak percubaan jemputan. Sila cuba lagi dalam 15 minit." }, 429);
  }
  const body = await c.req.json().catch(() => null);
  const parsed = acceptInviteSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const tokenHash = await sha256Hex(parsed.data.token);
  const invite = await c.env.DB.prepare(
    "SELECT id, email, display_name, role, expires_at, used_at FROM user_invites WHERE token_hash = ?",
  )
    .bind(tokenHash)
    .first<{
      id: string;
      email: string;
      display_name: string;
      role: UserRole;
      expires_at: string;
      used_at: string | null;
    }>();

  if (!invite || invite.used_at || new Date(invite.expires_at).getTime() < Date.now()) {
    return c.json({ error: "Pautan jemputan tidak sah atau telah tamat tempoh." }, 404);
  }

  const existingUser = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?")
    .bind(invite.email)
    .first();
  if (existingUser) {
    return c.json({ error: "Emel ini sudah didaftarkan." }, 409);
  }

  const userId = crypto.randomUUID();
  const profileId = crypto.randomUUID();
  const passwordHash = await hashPassword(parsed.data.password);

  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO users (id, email, display_name, password_hash, role, must_change_password, is_active) VALUES (?, ?, ?, ?, ?, 0, 1)",
    ).bind(userId, invite.email, invite.display_name, passwordHash, invite.role),
    c.env.DB.prepare(
      "INSERT INTO profiles (id, owner_user_id, name, type) VALUES (?, ?, ?, 'SELF')",
    ).bind(profileId, userId, invite.display_name),
    c.env.DB.prepare(
      "INSERT INTO user_settings (user_id, theme, zakat_nisab_rm, zakat_rate_pct, zakat_method) VALUES (?, 'light', 38748.00, 2.50, 'HARTA')",
    ).bind(userId),
    c.env.DB.prepare(
      "UPDATE user_invites SET used_at = datetime('now') WHERE id = ?",
    ).bind(invite.id),
  ]);

  await writeAuditLog(c.env.DB, userId, "ACCEPT_INVITE", userId, { email: invite.email });
  await issueSessionCookie(c, userId);

  return c.json(
    {
      user: {
        id: userId,
        email: invite.email,
        displayName: invite.display_name,
        role: invite.role,
        mustChangePassword: false,
      },
    },
    201,
  );
});
