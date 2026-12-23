import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppEnv, AuthUser, Env, UserRole } from "../types.js";
import { generateRandomToken, signSessionToken, verifySessionToken } from "./crypto.js";

export const SESSION_COOKIE_NAME = "rimbun_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const KV_SESSION_SECRET_KEY = "system:session_secret";

export async function getSessionSecret(env: Env): Promise<string> {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 16) {
    return env.SESSION_SECRET;
  }
  const existing = await env.KV.get(KV_SESSION_SECRET_KEY);
  if (existing && existing.length >= 32) {
    return existing;
  }
  const generated = generateRandomToken(48);
  await env.KV.put(KV_SESSION_SECRET_KEY, generated);
  return generated;
}

function isHttpsRequest(c: Context<AppEnv>): boolean {
  const url = c.req.url;
  return url.startsWith("https://") || c.req.header("x-forwarded-proto") === "https";
}

export async function issueSessionCookie(c: Context<AppEnv>, userId: string): Promise<void> {
  const secret = await getSessionSecret(c.env);
  const epochRow = await c.env.DB.prepare("SELECT session_epoch FROM users WHERE id = ?")
    .bind(userId)
    .first<{ session_epoch: number }>();
  const now = Math.floor(Date.now() / 1000);
  const token = await signSessionToken(
    {
      sub: userId,
      iat: now,
      exp: now + SESSION_TTL_SECONDS,
      ep: epochRow?.session_epoch ?? 0,
    },
    secret,
  );
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttpsRequest(c),
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(c: Context<AppEnv>): void {
  deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
}

export async function resolveAuthUser(c: Context<AppEnv>): Promise<AuthUser | null> {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (!token) return null;
  const secret = await getSessionSecret(c.env);
  const payload = await verifySessionToken(token, secret);
  if (!payload) return null;

  const row = await c.env.DB.prepare(
    "SELECT id, email, display_name, role, must_change_password, is_active, session_epoch FROM users WHERE id = ?",
  )
    .bind(payload.sub)
    .first<{
      id: string;
      email: string;
      display_name: string;
      role: UserRole;
      must_change_password: number;
      is_active: number;
      session_epoch: number;
    }>();

  if (!row || row.is_active !== 1) return null;
  // Tokens signed before a password change / admin reset carry an older epoch.
  if ((payload.ep ?? 0) !== row.session_epoch) return null;

  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    mustChangePassword: row.must_change_password === 1,
  };
}

export const attachAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  try {
    const user = await resolveAuthUser(c);
    c.set("user", user);
  } catch {
    c.set("user", null);
  }
  await next();
};

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Sesi tidak sah. Sila log masuk semula." }, 401);
  }
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Sesi tidak sah. Sila log masuk semula." }, 401);
  }
  if (user.role !== "ADMIN") {
    return c.json({ error: "Akses terhad kepada pentadbir (ADMIN) sahaja." }, 403);
  }
  await next();
};

export type ProfileAccess = "OWNER" | "VIEW_ONLY" | "NONE";

export async function getProfileAccess(
  db: D1Database,
  profileId: string,
  userId: string,
): Promise<{ access: ProfileAccess; ownerUserId: string | null; type: "SELF" | "CHILD" | null }> {
  const profile = await db
    .prepare("SELECT id, owner_user_id, type FROM profiles WHERE id = ?")
    .bind(profileId)
    .first<{ id: string; owner_user_id: string; type: "SELF" | "CHILD" }>();

  if (!profile) {
    return { access: "NONE", ownerUserId: null, type: null };
  }

  if (profile.owner_user_id === userId) {
    return { access: "OWNER", ownerUserId: profile.owner_user_id, type: profile.type };
  }

  const share = await db
    .prepare(
      "SELECT id FROM profile_shares WHERE profile_id = ? AND shared_with_user_id = ? AND permission = 'VIEW_ONLY'",
    )
    .bind(profileId, userId)
    .first<{ id: string }>();

  if (share) {
    return { access: "VIEW_ONLY", ownerUserId: profile.owner_user_id, type: profile.type };
  }

  return { access: "NONE", ownerUserId: profile.owner_user_id, type: profile.type };
}

export async function writeAuditLog(
  db: D1Database,
  actorUserId: string | null,
  action: string,
  targetId: string | null,
  metadata?: Record<string, unknown>,
): Promise<void> {
  try {
    await db
      .prepare(
        "INSERT INTO audit_logs (id, actor_user_id, action, target_id, metadata_json) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(
        crypto.randomUUID(),
        actorUserId,
        action,
        targetId,
        metadata ? JSON.stringify(metadata) : null,
      )
      .run();
  } catch {
    // Do not fail primary operations if audit logging encounters an error.
  }
}
