import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../types.js";
import { requireAdmin, writeAuditLog } from "../lib/auth.js";
import { generateRandomToken, hashPassword, sha256Hex } from "../lib/crypto.js";

const createUserSchema = z.object({
  email: z.string().email("Emel tidak sah"),
  displayName: z.string().trim().min(2).max(80),
  role: z.enum(["ADMIN", "USER"]).default("USER"),
  mode: z.enum(["TEMP_PASSWORD", "INVITE_LINK"]).default("TEMP_PASSWORD"),
  temporaryPassword: z.string().min(8).max(128).optional(),
});

const patchUserSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(["ADMIN", "USER"]).optional(),
  resetPassword: z.string().min(8).max(128).optional(),
});

export const adminRoutes = new Hono<AppEnv>();

adminRoutes.use("*", requireAdmin);

adminRoutes.get("/users", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, email, display_name, role, must_change_password, is_active, created_at FROM users ORDER BY created_at ASC",
  ).all<{
    id: string;
    email: string;
    display_name: string;
    role: string;
    must_change_password: number;
    is_active: number;
    created_at: string;
  }>();

  return c.json({
    users: (results ?? []).map((u) => ({
      id: u.id,
      email: u.email,
      displayName: u.display_name,
      role: u.role,
      mustChangePassword: u.must_change_password === 1,
      isActive: u.is_active === 1,
      createdAt: u.created_at,
    })),
  });
});

adminRoutes.post("/users", async (c) => {
  const actor = c.get("user")!;
  const body = await c.req.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  const displayName = parsed.data.displayName.trim();

  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first();
  if (existing) {
    return c.json({ error: "Emel ini sudah wujud dalam sistem." }, 409);
  }

  if (parsed.data.mode === "INVITE_LINK") {
    const rawToken = generateRandomToken(24);
    const tokenHash = await sha256Hex(rawToken);
    const inviteId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    await c.env.DB.prepare(
      "INSERT INTO user_invites (id, token_hash, email, display_name, role, created_by_user_id, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
      .bind(inviteId, tokenHash, email, displayName, parsed.data.role, actor.id, expiresAt)
      .run();

    await writeAuditLog(c.env.DB, actor.id, "CREATE_INVITE", inviteId, { email });

    return c.json(
      {
        mode: "INVITE_LINK",
        inviteToken: rawToken,
        invitePath: `/invite/${rawToken}`,
        expiresAt,
      },
      201,
    );
  }

  const tempPassword = parsed.data.temporaryPassword;
  if (!tempPassword) {
    return c.json({ error: "Kata laluan sementara diperlukan." }, 400);
  }

  const userId = crypto.randomUUID();
  const profileId = crypto.randomUUID();
  const passwordHash = await hashPassword(tempPassword);

  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO users (id, email, display_name, password_hash, role, must_change_password, is_active) VALUES (?, ?, ?, ?, ?, 1, 1)",
    ).bind(userId, email, displayName, passwordHash, parsed.data.role),
    c.env.DB.prepare(
      "INSERT INTO profiles (id, owner_user_id, name, type) VALUES (?, ?, ?, 'SELF')",
    ).bind(profileId, userId, displayName),
    c.env.DB.prepare(
      "INSERT INTO user_settings (user_id, theme, zakat_nisab_rm, zakat_rate_pct, zakat_method) VALUES (?, 'dark', 38748.00, 2.50, 'HARTA')",
    ).bind(userId),
  ]);

  await writeAuditLog(c.env.DB, actor.id, "CREATE_USER", userId, {
    email,
    role: parsed.data.role,
  });

  return c.json(
    {
      mode: "TEMP_PASSWORD",
      user: {
        id: userId,
        email,
        displayName,
        role: parsed.data.role,
        mustChangePassword: true,
        isActive: true,
      },
    },
    201,
  );
});

adminRoutes.patch("/users/:id", async (c) => {
  const actor = c.get("user")!;
  const targetId = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Input tidak sah." }, 400);
  }

  const existing = await c.env.DB.prepare("SELECT id, role, is_active FROM users WHERE id = ?")
    .bind(targetId)
    .first<{ id: string; role: string; is_active: number }>();
  if (!existing) {
    return c.json({ error: "Pengguna tidak dijumpai." }, 404);
  }

  if (parsed.data.isActive === false && targetId === actor.id) {
    return c.json({ error: "Tidak boleh menyahaktifkan akaun sendiri." }, 400);
  }

  if (parsed.data.role === "USER" && targetId === actor.id) {
    return c.json({ error: "Tidak boleh menurunkan peranan akaun sendiri." }, 400);
  }

  const removesActiveAdmin =
    existing.role === "ADMIN" &&
    existing.is_active === 1 &&
    (parsed.data.isActive === false || parsed.data.role === "USER");
  if (removesActiveAdmin) {
    const admins = await c.env.DB.prepare(
      "SELECT COUNT(*) as count FROM users WHERE role = 'ADMIN' AND is_active = 1",
    ).first<{ count: number }>();
    if ((admins?.count ?? 0) <= 1) {
      return c.json({ error: "Pentadbir aktif terakhir tidak boleh dinyahaktifkan atau diturunkan." }, 400);
    }
  }

  const updates: string[] = ["updated_at = datetime('now')"];
  const binds: unknown[] = [];

  if (typeof parsed.data.isActive === "boolean") {
    updates.push("is_active = ?");
    binds.push(parsed.data.isActive ? 1 : 0);
  }
  if (parsed.data.role) {
    updates.push("role = ?");
    binds.push(parsed.data.role);
  }
  if (parsed.data.resetPassword) {
    updates.push("password_hash = ?");
    binds.push(await hashPassword(parsed.data.resetPassword));
    updates.push("must_change_password = 1");
    // Revoke all existing sessions for the target user.
    updates.push("session_epoch = session_epoch + 1");
  }

  binds.push(targetId);
  await c.env.DB.prepare(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`)
    .bind(...binds)
    .run();

  await writeAuditLog(c.env.DB, actor.id, "UPDATE_USER", targetId, {
    isActive: parsed.data.isActive,
    role: parsed.data.role,
    passwordReset: Boolean(parsed.data.resetPassword),
  });

  return c.json({ ok: true });
});
