import { Hono } from "hono";
import type { AppEnv } from "./types.js";
import { attachAuth } from "./lib/auth.js";
import { authRoutes } from "./routes/auth.js";
import { adminRoutes } from "./routes/admin.js";
import { familyRoutes } from "./routes/family.js";
import { profileRoutes } from "./routes/profiles.js";
import {
  fundsRoutes,
  ledgerRoutes,
  profileLedgerCreateHandler,
} from "./routes/ledgers.js";
import { certificateRoutes } from "./routes/certificates.js";
import { receiptRoutes } from "./routes/receipts.js";
import { settingsRoutes, zakatRoutes } from "./routes/zakat.js";

export const app = new Hono<AppEnv>();

const VERSION_CACHE_KEY = "system:latest_release";
const VERSION_CACHE_TTL_SECONDS = 6 * 60 * 60; // 6 hours
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

app.onError((err, c) => {
  console.error("Worker error:", err);
  return c.json({ error: "Ralat pelayan dalaman berlaku." }, 500);
});

// Security headers on every response (API and SPA shell).
app.use("*", async (c, next) => {
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Cross-Origin-Resource-Policy", "same-origin");
  c.header("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  c.header(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  );
  await next();
});

// Cross-site request guard: state-changing API calls must come from the same origin.
app.use("/api/*", async (c, next) => {
  if (!SAFE_METHODS.has(c.req.method)) {
    const origin = c.req.header("origin");
    if (origin) {
      let originHost = "";
      try {
        originHost = new URL(origin).origin;
      } catch {
        originHost = "";
      }
      if (originHost !== new URL(c.req.url).origin) {
        return c.json({ error: "Permintaan rentas asal tidak dibenarkan." }, 403);
      }
    } else if (c.req.header("sec-fetch-site") === "cross-site") {
      return c.json({ error: "Permintaan rentas asal tidak dibenarkan." }, 403);
    }
  }
  await next();
});

// Cap request bodies: JSON routes are small; the receipt upload route allows one file up to 5MB.
const MAX_JSON_BYTES = 128 * 1024;
const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;
app.use("/api/*", async (c, next) => {
  const lengthHeader = c.req.header("content-length");
  if (lengthHeader) {
    const length = Number(lengthHeader);
    const limit = c.req.path === "/api/receipts/extract" ? MAX_UPLOAD_BYTES : MAX_JSON_BYTES;
    if (!Number.isFinite(length) || length > limit) {
      return c.json({ error: "Saiz permintaan melebihi had." }, 413);
    }
  }
  await next();
});

app.use("/api/*", attachAuth);

// Temp-password users can only read auth status, change password, or log out.
app.use("/api/*", async (c, next) => {
  const user = c.get("user");
  if (!user?.mustChangePassword) {
    await next();
    return;
  }
  const path = c.req.path;
  const method = c.req.method;
  const allowed =
    (method === "POST" && (path === "/api/auth/logout" || path === "/api/auth/change-password")) ||
    (method === "GET" && (path === "/api/auth/status" || path === "/api/system/version"));
  if (!allowed) {
    return c.json(
      {
        error: "Anda perlu menukar kata laluan sementara sebelum meneruskan.",
        code: "PASSWORD_CHANGE_REQUIRED",
      },
      403,
    );
  }
  await next();
});

app.get("/api/health", (c) => {
  return c.json({ ok: true, service: "rimbun-worker" });
});

app.route("/api/auth", authRoutes);
app.route("/api/admin", adminRoutes);
app.route("/api/family", familyRoutes);
app.route("/api/funds", fundsRoutes);
app.route("/api/profiles", profileRoutes);
// Add ledger creation under /api/profiles/:id/ledgers per API contract
app.post("/api/profiles/:id/ledgers", async (c, next) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Sesi tidak sah. Sila log masuk semula." }, 401);
  }
  await next();
}, profileLedgerCreateHandler);
app.route("/api/ledgers", ledgerRoutes);
app.route("/api/certificates", certificateRoutes);
app.route("/api/receipts", receiptRoutes);
app.route("/api/settings", settingsRoutes);
app.route("/api/zakat", zakatRoutes);

app.get("/api/system/version", async (c) => {
  const currentVersion = c.env.APP_VERSION || "0.1.0";
  const repo = c.env.GITHUB_REPO || "owner/rimbun";

  try {
    const cached = await c.env.KV.get<{
      latestVersion: string;
      releaseUrl: string;
    }>(VERSION_CACHE_KEY, "json");

    if (cached) {
      return c.json({
        currentVersion,
        latestVersion: cached.latestVersion,
        releaseUrl: cached.releaseUrl,
        updateAvailable: cached.latestVersion !== currentVersion,
      });
    }

    const res = await fetch(
      `https://api.github.com/repos/${repo}/releases/latest`,
      {
        headers: {
          "User-Agent": "rimbun-selfhost",
          Accept: "application/vnd.github+json",
        },
      },
    );

    if (res.ok) {
      const data = (await res.json()) as {
        tag_name?: string;
        html_url?: string;
      };
      const latestVersion = (data.tag_name ?? currentVersion).replace(/^v/, "");
      const releaseUrl =
        data.html_url ?? `https://github.com/${repo}/releases`;

      await c.env.KV.put(
        VERSION_CACHE_KEY,
        JSON.stringify({ latestVersion, releaseUrl }),
        { expirationTtl: VERSION_CACHE_TTL_SECONDS },
      );

      return c.json({
        currentVersion,
        latestVersion,
        releaseUrl,
        updateAvailable: latestVersion !== currentVersion,
      });
    }
  } catch {
    // Advisory check must never block the app.
  }

  return c.json({
    currentVersion,
    latestVersion: currentVersion,
    releaseUrl: `https://github.com/${repo}/releases`,
    updateAvailable: false,
  });
});

// Fallback non-API requests to SPA static assets.
app.all("*", (c) => {
  if (c.req.path.startsWith("/api/")) {
    return c.json({ error: "Endpoint tidak dijumpai." }, 404);
  }
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
