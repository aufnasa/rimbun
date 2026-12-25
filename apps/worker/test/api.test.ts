import { readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/index.js";
import type { Env } from "../src/types.js";

function createD1Mock(sqlite: DatabaseSync): D1Database {
  function makeStatement(query: string, params: unknown[] = []) {
    return {
      bind(...nextParams: unknown[]) {
        return makeStatement(query, nextParams);
      },
      async first<T = unknown>() {
        const stmt = sqlite.prepare(query);
        const row = stmt.get(...(params as (string | number | null)[]));
        return (row ?? null) as T | null;
      },
      async all<T = unknown>() {
        const stmt = sqlite.prepare(query);
        const rows = stmt.all(...(params as (string | number | null)[]));
        return { results: rows as T[], success: true, meta: {} };
      },
      async run() {
        const stmt = sqlite.prepare(query);
        const info = stmt.run(...(params as (string | number | null)[]));
        return {
          success: true,
          meta: {
            changes: Number(info.changes ?? 0),
            last_row_id: Number(info.lastInsertRowid ?? 0),
          },
        };
      },
    };
  }

  return {
    prepare(query: string) {
      return makeStatement(query);
    },
    async batch(statements: Array<{ run: () => Promise<unknown> }>) {
      const results = [];
      sqlite.exec("BEGIN");
      try {
        for (const s of statements) {
          results.push(await s.run());
        }
        sqlite.exec("COMMIT");
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
      return results;
    },
    async exec(query: string) {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
  } as unknown as D1Database;
}

function createKvMock(): KVNamespace {
  const store = new Map<string, string>();
  return {
    async get(key: string, type?: string) {
      const val = store.get(key) ?? null;
      if (val === null) return null;
      if (type === "json") return JSON.parse(val);
      return val;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  } as unknown as KVNamespace;
}

function createR2Mock() {
  const store = new Map<string, { body: ArrayBuffer; contentType: string }>();
  const bucket = {
    async put(key: string, value: ArrayBuffer, opts?: { httpMetadata?: { contentType?: string } }) {
      store.set(key, {
        body: value,
        contentType: opts?.httpMetadata?.contentType ?? "application/octet-stream",
      });
    },
    async get(key: string) {
      const item = store.get(key);
      if (!item) return null;
      return {
        body: item.body,
        httpMetadata: { contentType: item.contentType },
      };
    },
    async delete(key: string) {
      store.delete(key);
    },
  } as unknown as R2Bucket;
  return { bucket, store };
}

function extractCookie(res: Response): string {
  const header = res.headers.get("set-cookie");
  if (!header) return "";
  return header.split(";")[0];
}

describe("Rimbun Worker API integration", () => {
  let env: Env;
  let aiShouldFail = false;

  beforeEach(() => {
    const sqlite = new DatabaseSync(":memory:");
    const m1 = readFileSync(path.resolve("migrations/0001_init.sql"), "utf8");
    const m2 = readFileSync(path.resolve("migrations/0002_invites.sql"), "utf8");
    const m3 = readFileSync(path.resolve("migrations/0003_session_epoch.sql"), "utf8");
    const m4 = readFileSync(path.resolve("migrations/0004_language_family_accounts.sql"), "utf8");
    const m5 = readFileSync(path.resolve("migrations/0005_query_indexes.sql"), "utf8");
    sqlite.exec(m1);
    sqlite.exec(m2);
    sqlite.exec(m3);
    sqlite.exec(m4);
    sqlite.exec(m5);

    const { bucket } = createR2Mock();
    aiShouldFail = false;

    env = {
      DB: createD1Mock(sqlite),
      KV: createKvMock(),
      RECEIPTS_BUCKET: bucket,
      AI: {
        async run() {
          if (aiShouldFail) throw new Error("AI quota exceeded");
          return {
            response: JSON.stringify({
              fund_code: "ASB",
              txn_type: "DEPOSIT",
              amount_rm: 500,
              txn_date: "2026-03-01",
              reference_no: "REF12345",
              confidence: 0.94,
            }),
          };
        },
      } as unknown as Ai,
      ASSETS: {
        async fetch() {
          return new Response("SPA", { status: 200 });
        },
      } as unknown as Fetcher,
      APP_VERSION: "0.1.0",
      GITHUB_REPO: "owner/rimbun",
      SESSION_SECRET: "test-secret-key-for-rimbun-integration-tests-12345",
    };
  });

  async function req(
    pathname: string,
    init?: RequestInit & { cookie?: string; json?: unknown },
  ) {
    const headers = new Headers(init?.headers);
    if (init?.cookie) headers.set("cookie", init.cookie);
    let body = init?.body;
    if (init?.json !== undefined) {
      headers.set("content-type", "application/json");
      body = JSON.stringify(init.json);
    }
    return app.request(`http://localhost${pathname}`, { ...init, headers, body }, env);
  }

  it("bootstraps first ADMIN once and permanently locks /api/auth/setup", async () => {
    const status0 = await (await req("/api/auth/status")).json<{ needsSetup: boolean }>();
    expect(status0.needsSetup).toBe(true);

    const setup1 = await req("/api/auth/setup", {
      method: "POST",
      json: {
        email: "admin@rimbun.local",
        displayName: "Ahmad",
        password: "StrongPassword123",
      },
    });
    expect(setup1.status).toBe(201);

    const setup2 = await req("/api/auth/setup", {
      method: "POST",
      json: {
        email: "hacker@rimbun.local",
        displayName: "Hacker",
        password: "StrongPassword123",
      },
    });
    expect(setup2.status).toBe(403);
  });

  it("enforces 1 ledger per fund per profile (409), VIEW_ONLY isolation (403), and sub-profile transfer", async () => {
    // 1. Setup ADMIN
    const adminSetup = await req("/api/auth/setup", {
      method: "POST",
      json: {
        email: "admin@rimbun.local",
        displayName: "Ahmad",
        password: "Password123!",
      },
    });
    const adminCookie = extractCookie(adminSetup);

    // 2. ADMIN creates spouse & child adult user accounts
    const spouseRes = await req("/api/admin/users", {
      method: "POST",
      cookie: adminCookie,
      json: {
        email: "pasangan@rimbun.local",
        displayName: "Aisyah",
        role: "USER",
        mode: "TEMP_PASSWORD",
        temporaryPassword: "Password123!",
      },
    });
    expect(spouseRes.status).toBe(201);

    const childUserRes = await req("/api/admin/users", {
      method: "POST",
      cookie: adminCookie,
      json: {
        email: "anak@rimbun.local",
        displayName: "Adam",
        role: "USER",
        mode: "TEMP_PASSWORD",
        temporaryPassword: "Password123!",
      },
    });
    expect(childUserRes.status).toBe(201);

    const spouseLogin = await req("/api/auth/login", {
      method: "POST",
      json: { email: "pasangan@rimbun.local", password: "Password123!" },
    });
    // Temp-password users must change their password before using other APIs.
    const spouseChanged = await req("/api/auth/change-password", {
      method: "POST",
      cookie: extractCookie(spouseLogin),
      json: { currentPassword: "Password123!", newPassword: "Password456!" },
    });
    const spouseCookie = extractCookie(spouseChanged);

    const childLogin = await req("/api/auth/login", {
      method: "POST",
      json: { email: "anak@rimbun.local", password: "Password123!" },
    });
    const childChanged = await req("/api/auth/change-password", {
      method: "POST",
      cookie: extractCookie(childLogin),
      json: { currentPassword: "Password123!", newPassword: "Password456!" },
    });
    const childCookie = extractCookie(childChanged);

    // 3. ADMIN creates CHILD sub-profile and adds ASB ledger
    const createChildProfile = await req("/api/profiles", {
      method: "POST",
      cookie: adminCookie,
      json: { name: "Tabung Adam", birthDate: "2008-05-12" },
    });
    expect(createChildProfile.status).toBe(201);
    const { profile: childProfile } = await createChildProfile.json<{
      profile: { id: string };
    }>();

    const createLedger1 = await req(`/api/profiles/${childProfile.id}/ledgers`, {
      method: "POST",
      cookie: adminCookie,
      json: { fundCode: "ASB", zakatClass: "A", monthlyTargetRm: 200 },
    });
    expect(createLedger1.status).toBe(201);
    const { ledger } = await createLedger1.json<{ ledger: { id: string } }>();

    // Duplicate ASB ledger must be rejected with 409 Conflict
    const createLedgerDup = await req(`/api/profiles/${childProfile.id}/ledgers`, {
      method: "POST",
      cookie: adminCookie,
      json: { fundCode: "ASB", zakatClass: "A" },
    });
    expect(createLedgerDup.status).toBe(409);

    // Add transactions (1st vs 2nd rule)
    const txn1 = await req(`/api/ledgers/${ledger.id}/transactions`, {
      method: "POST",
      cookie: adminCookie,
      json: { txnType: "DEPOSIT", amountRm: 1000, txnDate: "2026-03-01" },
    });
    expect(txn1.status).toBe(201);

    const txn2 = await req(`/api/ledgers/${ledger.id}/transactions`, {
      method: "POST",
      cookie: adminCookie,
      json: { txnType: "DEPOSIT", amountRm: 500, txnDate: "2026-03-02" },
    });
    expect(txn2.status).toBe(201);

    // 4. Share child profile VIEW_ONLY with spouse
    const shareRes = await req(`/api/profiles/${childProfile.id}/shares`, {
      method: "POST",
      cookie: adminCookie,
      json: { email: "pasangan@rimbun.local" },
    });
    expect(shareRes.status).toBe(201);

    // Spouse can read ledger & transactions
    const spouseRead = await req(`/api/ledgers/${ledger.id}/transactions?fyEndYear=2026`, {
      cookie: spouseCookie,
    });
    expect(spouseRead.status).toBe(200);
    const spouseData = await spouseRead.json<{
      bmb: { months: Array<{ label: string; minBalance: number }> };
    }>();
    expect(spouseData.bmb.months.find((m) => m.label === "2026-03")?.minBalance).toBe(1000);
    expect(spouseData.bmb.months.find((m) => m.label === "2026-04")?.minBalance).toBe(1500);

    // Spouse is blocked (403) on POST / PATCH / DELETE
    const spousePost = await req(`/api/ledgers/${ledger.id}/transactions`, {
      method: "POST",
      cookie: spouseCookie,
      json: { txnType: "DEPOSIT", amountRm: 100, txnDate: "2026-04-01" },
    });
    expect(spousePost.status).toBe(403);

    const spousePatch = await req(`/api/ledgers/${ledger.id}`, {
      method: "PATCH",
      cookie: spouseCookie,
      json: { zakatClass: "B" },
    });
    expect(spousePatch.status).toBe(403);

    const spouseDel = await req(`/api/ledgers/${ledger.id}`, {
      method: "DELETE",
      cookie: spouseCookie,
    });
    expect(spouseDel.status).toBe(403);

    // 5. Transfer sub-profile to adult child user
    const transferRes = await req(`/api/profiles/${childProfile.id}/transfer`, {
      method: "POST",
      cookie: adminCookie,
      json: { targetEmail: "anak@rimbun.local" },
    });
    expect(transferRes.status).toBe(200);

    // Old owner loses edit access immediately (404 since no share exists)
    const oldOwnerPost = await req(`/api/ledgers/${ledger.id}/transactions`, {
      method: "POST",
      cookie: adminCookie,
      json: { txnType: "DEPOSIT", amountRm: 100, txnDate: "2026-04-01" },
    });
    expect(oldOwnerPost.status).toBe(404);

    // Spouse's old VIEW_ONLY share is auto-revoked
    const spouseAfter = await req(`/api/ledgers/${ledger.id}/transactions`, {
      cookie: spouseCookie,
    });
    expect(spouseAfter.status).toBe(404);

    // New owner (child) sees all history and owns it as SELF
    const childProfilesRes = await req("/api/profiles", { cookie: childCookie });
    const childProfiles = await childProfilesRes.json<{
      profiles: Array<{ id: string; type: string; ledgers: Array<{ id: string }> }>;
    }>();
    const transferred = childProfiles.profiles.find((p) => p.id === childProfile.id);
    expect(transferred?.type).toBe("SELF");
    expect(transferred?.ledgers[0]?.id).toBe(ledger.id);

    const childRead = await req(`/api/ledgers/${ledger.id}/transactions`, {
      cookie: childCookie,
    });
    const childData = await childRead.json<{ transactions: unknown[] }>();
    expect(childData.transactions).toHaveLength(2);
  });

  it("handles receipt upload with AI success and graceful fallback on AI failure", async () => {
    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: {
        email: "admin@rimbun.local",
        displayName: "Ahmad",
        password: "Password123!",
      },
    });
    const cookie = extractCookie(setupRes);

    // Success case
    const form1 = new FormData();
    form1.append(
      "file",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], "resit.jpg", { type: "image/jpeg" }),
    );
    const res1 = await req("/api/receipts/extract", {
      method: "POST",
      cookie,
      body: form1,
    });
    expect(res1.status).toBe(200);
    const data1 = await res1.json<{
      receiptId: string;
      aiStatus: string;
      extracted: { fund_code: string; amount_rm: number; txn_date: string };
    }>();
    expect(data1.aiStatus).toBe("SUCCESS");
    expect(data1.extracted.fund_code).toBe("ASB");
    expect(data1.extracted.amount_rm).toBe(500);

    // File can be retrieved from R2
    const fileRes = await req(`/api/receipts/${data1.receiptId}/file`, { cookie });
    expect(fileRes.status).toBe(200);
    expect(fileRes.headers.get("content-type")).toBe("image/jpeg");

    // Spoofed MIME type is rejected: content must match the declared format.
    const spoofedForm = new FormData();
    spoofedForm.append(
      "file",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9])], "fake.png", { type: "image/png" }),
    );
    const spoofed = await req("/api/receipts/extract", {
      method: "POST",
      cookie,
      body: spoofedForm,
    });
    expect(spoofed.status).toBe(400);

    // Failure fallback case
    aiShouldFail = true;
    const form2 = new FormData();
    form2.append(
      "file",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 4, 5, 6])], "resit2.jpg", { type: "image/jpeg" }),
    );
    const res2 = await req("/api/receipts/extract", {
      method: "POST",
      cookie,
      body: form2,
    });
    expect(res2.status).toBe(200);
    const data2 = await res2.json<{ receiptId: string; aiStatus: string; extracted: null }>();
    expect(data2.aiStatus).toBe("FAILED");
    expect(data2.extracted).toBeNull();
  });

  it("calculates Class A zakat summary and excludes Class B ledgers", async () => {
    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: {
        email: "admin@rimbun.local",
        displayName: "Ahmad",
        password: "Password123!",
      },
    });
    const cookie = extractCookie(setupRes);
    const { profileId } = await setupRes.json<{ profileId: string }>();

    // Class A ASB with RM50,000 opening balance
    const lA = await (
      await req(`/api/profiles/${profileId}/ledgers`, {
        method: "POST",
        cookie,
        json: { fundCode: "ASB", zakatClass: "A" },
      })
    ).json<{ ledger: { id: string } }>();
    await req(`/api/ledgers/${lA.ledger.id}/transactions`, {
      method: "POST",
      cookie,
      json: { txnType: "OPENING_BALANCE", amountRm: 50000, txnDate: "2025-12-31" },
    });

    // Class B ASM with RM20,000 opening balance
    const lB = await (
      await req(`/api/profiles/${profileId}/ledgers`, {
        method: "POST",
        cookie,
        json: { fundCode: "ASM", zakatClass: "B" },
      })
    ).json<{ ledger: { id: string } }>();
    await req(`/api/ledgers/${lB.ledger.id}/transactions`, {
      method: "POST",
      cookie,
      json: { txnType: "OPENING_BALANCE", amountRm: 20000, txnDate: "2025-12-31" },
    });

    const zakatRes = await req("/api/zakat/summary", { cookie });
    expect(zakatRes.status).toBe(200);
    const zakat = await zakatRes.json<{
      summary: { excludedClassBCount: number; meetsNisab: boolean; totalZakatPayableRm: number };
    }>();
    expect(zakat.summary.excludedClassBCount).toBe(1);
    expect(zakat.summary.meetsNisab).toBe(true);
    expect(zakat.summary.totalZakatPayableRm).toBeGreaterThan(0);
  });
  it("blocks temp-password users at the API, revokes sessions on reset, and guards admin changes", async () => {
    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: { email: "admin@rimbun.local", displayName: "Ahmad", password: "Password123!" },
    });
    const adminCookie = extractCookie(setupRes);
    const { user: adminUser } = await setupRes.json<{ user: { id: string } }>();

    const createRes = await req("/api/admin/users", {
      method: "POST",
      cookie: adminCookie,
      json: {
        email: "temp@rimbun.local",
        displayName: "Temp",
        role: "USER",
        mode: "TEMP_PASSWORD",
        temporaryPassword: "TempPassword1!",
      },
    });
    expect(createRes.status).toBe(201);
    const { user: tempUser } = await createRes.json<{ user: { id: string } }>();

    const loginRes = await req("/api/auth/login", {
      method: "POST",
      json: { email: "temp@rimbun.local", password: "TempPassword1!" },
    });
    const tempCookie = extractCookie(loginRes);

    const blocked = await req("/api/profiles", { cookie: tempCookie });
    expect(blocked.status).toBe(403);
    expect((await blocked.json<{ code: string }>()).code).toBe("PASSWORD_CHANGE_REQUIRED");

    const changed = await req("/api/auth/change-password", {
      method: "POST",
      cookie: tempCookie,
      json: { currentPassword: "TempPassword1!", newPassword: "NewPassword1!" },
    });
    expect(changed.status).toBe(200);
    const freshCookie = extractCookie(changed);
    expect((await req("/api/profiles", { cookie: freshCookie })).status).toBe(200);

    const reset = await req(`/api/admin/users/${tempUser.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      json: { resetPassword: "ResetPass123!" },
    });
    expect(reset.status).toBe(200);
    expect((await req("/api/profiles", { cookie: freshCookie })).status).toBe(401);

    const selfDemote = await req(`/api/admin/users/${adminUser.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      json: { role: "USER" },
    });
    expect(selfDemote.status).toBe(400);

    const selfDisable = await req(`/api/admin/users/${adminUser.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      json: { isActive: false },
    });
    expect(selfDisable.status).toBe(400);
  });

  it("adds security headers, rejects cross-origin writes, and validates calendar dates", async () => {
    const health = await req("/api/health");
    expect(health.headers.get("x-content-type-options")).toBe("nosniff");
    expect(health.headers.get("x-frame-options")).toBe("DENY");
    expect(health.headers.get("content-security-policy")).toContain("default-src 'self'");

    const cross = await req("/api/auth/login", {
      method: "POST",
      headers: { origin: "https://evil.example" },
      json: { email: "x@y.z", password: "whatever" },
    });
    expect(cross.status).toBe(403);

    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: { email: "admin@rimbun.local", displayName: "Ahmad", password: "Password123!" },
    });
    const cookie = extractCookie(setupRes);
    const { profileId } = await setupRes.json<{ profileId: string }>();

    const ledgerRes = await req(`/api/profiles/${profileId}/ledgers`, {
      method: "POST",
      cookie,
      json: { fundCode: "ASB", zakatClass: "A" },
    });
    const { ledger } = await ledgerRes.json<{ ledger: { id: string } }>();

    const badDate = await req(`/api/ledgers/${ledger.id}/transactions`, {
      method: "POST",
      cookie,
      json: { txnType: "DEPOSIT", amountRm: 100, txnDate: "2026-02-30" },
    });
    expect(badDate.status).toBe(400);
  });

  it("excludes cash holdings whose haul is incomplete", async () => {
    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: { email: "admin@rimbun.local", displayName: "Ahmad", password: "Password123!" },
    });
    const cookie = extractCookie(setupRes);
    const { profileId } = await setupRes.json<{ profileId: string }>();

    const ledgerRes = await req(`/api/profiles/${profileId}/ledgers`, {
      method: "POST",
      cookie,
      json: { fundCode: "ASB", zakatClass: "A" },
    });
    const { ledger } = await ledgerRes.json<{ ledger: { id: string } }>();

    const today = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await req(`/api/ledgers/${ledger.id}/transactions`, {
      method: "POST",
      cookie,
      json: { txnType: "OPENING_BALANCE", amountRm: 60000, txnDate: today },
    });

    const zakatRes = await req("/api/zakat/summary", { cookie });
    const zakat = await zakatRes.json<{
      summary: { meetsNisab: boolean };
      items: Array<{ haulCompleted: boolean; haulStartDate: string | null }>;
    }>();
    expect(zakat.summary.meetsNisab).toBe(false);
    expect(zakat.items[0]?.haulCompleted).toBe(false);
    expect(zakat.items[0]?.haulStartDate).toBe(today);
  });

  it("lets the uploader delete an unlinked receipt and removes the R2 object", async () => {
    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: { email: "admin@rimbun.local", displayName: "Ahmad", password: "Password123!" },
    });
    const cookie = extractCookie(setupRes);

    const form = new FormData();
    form.append(
      "file",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 7, 8, 9])], "resit.jpg", { type: "image/jpeg" }),
    );
    const upload = await req("/api/receipts/extract", { method: "POST", cookie, body: form });
    const { receiptId } = await upload.json<{ receiptId: string }>();

    const del = await req(`/api/receipts/${receiptId}`, { method: "DELETE", cookie });
    expect(del.status).toBe(200);

    const fileAfter = await req(`/api/receipts/${receiptId}/file`, { cookie });
    expect(fileAfter.status).toBe(404);
  });

  it("defaults the language setting to ms, validates updates, and keeps other settings working", async () => {
    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: { email: "admin@rimbun.local", displayName: "Ahmad", password: "Password123!" },
    });
    const cookie = extractCookie(setupRes);

    const initial = await req("/api/settings", { cookie });
    expect(initial.status).toBe(200);
    const initialData = await initial.json<{
      settings: { language: string; theme: string; zakatNisabRm: number };
    }>();
    expect(initialData.settings.language).toBe("ms");
    expect(initialData.settings.theme).toBe("light");

    const patched = await req("/api/settings", {
      method: "PATCH",
      cookie,
      json: { language: "en" },
    });
    expect(patched.status).toBe(200);
    expect(
      (await patched.json<{ settings: { language: string } }>()).settings.language,
    ).toBe("en");

    const read = await req("/api/settings", { cookie });
    expect((await read.json<{ settings: { language: string } }>()).settings.language).toBe("en");

    const invalid = await req("/api/settings", {
      method: "PATCH",
      cookie,
      json: { language: "fr" },
    });
    expect(invalid.status).toBe(400);
    const afterInvalid = await req("/api/settings", { cookie });
    expect(
      (await afterInvalid.json<{ settings: { language: string } }>()).settings.language,
    ).toBe("en");

    // Language updates alongside the existing settings in one PATCH.
    const combined = await req("/api/settings", {
      method: "PATCH",
      cookie,
      json: { language: "ms", theme: "light", zakatNisabRm: 40000 },
    });
    expect(combined.status).toBe(200);
    expect(
      (await combined.json<{ settings: Record<string, unknown> }>()).settings,
    ).toMatchObject({ language: "ms", theme: "light", zakatNisabRm: 40000 });

    const unauth = await req("/api/settings");
    expect(unauth.status).toBe(401);
  });

  it("creates pending family accounts, activates them on first login, and scopes family endpoints to the owning admin", async () => {
    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: { email: "admin@rimbun.local", displayName: "Ahmad", password: "Password123!" },
    });
    const adminCookie = extractCookie(setupRes);
    const { user: adminUser } = await setupRes.json<{ user: { id: string } }>();

    const lookupAdmin = await req("/api/auth/lookup", {
      method: "POST",
      json: { email: "admin@rimbun.local" },
    });
    expect(await lookupAdmin.json()).toEqual({ state: "ready", displayName: "Ahmad" });

    // Invalid payloads are rejected before touching the DB.
    const badEmail = await req("/api/family/accounts", {
      method: "POST",
      cookie: adminCookie,
      json: { displayName: "Aisyah", email: "not-an-email" },
    });
    expect(badEmail.status).toBe(400);
    const badBirthDate = await req("/api/family/accounts", {
      method: "POST",
      cookie: adminCookie,
      json: { displayName: "Aisyah", email: "aisyah@rimbun.local", birthDate: "1995-02-30" },
    });
    expect(badBirthDate.status).toBe(400);
    const blankName = await req("/api/family/accounts", {
      method: "POST",
      cookie: adminCookie,
      json: { displayName: "   ", email: "aisyah@rimbun.local" },
    });
    expect(blankName.status).toBe(400);

    // ADMIN creates a pending family main account.
    const createRes = await req("/api/family/accounts", {
      method: "POST",
      cookie: adminCookie,
      json: {
        displayName: "Aisyah",
        email: "Aisyah@Rimbun.Local",
        birthDate: "1995-04-12",
      },
    });
    expect(createRes.status).toBe(201);
    const { account } = await createRes.json<{
      account: {
        id: string;
        displayName: string;
        email: string;
        pending: boolean;
        birthDate: string | null;
        createdAt: string;
      };
    }>();
    expect(account).toMatchObject({
      displayName: "Aisyah",
      email: "aisyah@rimbun.local",
      pending: true,
      birthDate: "1995-04-12",
    });
    expect(account.id).toBeTruthy();
    expect(account.createdAt).toBeTruthy();

    const duplicate = await req("/api/family/accounts", {
      method: "POST",
      cookie: adminCookie,
      json: { displayName: "Aisyah Lain", email: "aisyah@rimbun.local" },
    });
    expect(duplicate.status).toBe(409);

    // Pending user row, SELF profile and settings row all exist after creation.
    const pendingRow = await env.DB.prepare(
      "SELECT id, role, is_pending, is_active, family_owner_user_id, password_hash FROM users WHERE id = ?",
    )
      .bind(account.id)
      .first<{
        id: string;
        role: string;
        is_pending: number;
        is_active: number;
        family_owner_user_id: string | null;
        password_hash: string;
      }>();
    expect(pendingRow).toMatchObject({
      role: "USER",
      is_pending: 1,
      is_active: 1,
      family_owner_user_id: adminUser.id,
    });
    expect(pendingRow?.password_hash.startsWith("pbkdf2$")).toBe(true);

    const selfProfile = await env.DB.prepare(
      "SELECT name, type, birth_date FROM profiles WHERE owner_user_id = ? AND type = 'SELF'",
    )
      .bind(account.id)
      .first<{ name: string; type: string; birth_date: string | null }>();
    expect(selfProfile).toEqual({ name: "Aisyah", type: "SELF", birth_date: "1995-04-12" });

    const settingsRow = await env.DB.prepare(
      "SELECT language FROM user_settings WHERE user_id = ?",
    )
      .bind(account.id)
      .first<{ language: string }>();
    expect(settingsRow?.language).toBe("ms");

    // Listing returns only the current admin's accounts.
    const listRes = await req("/api/family/accounts", { cookie: adminCookie });
    expect(listRes.status).toBe(200);
    const { accounts: firstList } = await listRes.json<{
      accounts: Array<{ id: string; email: string; pending: boolean }>;
    }>();
    expect(firstList).toHaveLength(1);
    expect(firstList[0]).toMatchObject({ id: account.id, email: "aisyah@rimbun.local", pending: true });

    // Lookup: pending active -> "new"; login -> 409 PASSWORD_SETUP_REQUIRED (no session issued).
    const lookupNew = await req("/api/auth/lookup", {
      method: "POST",
      json: { email: "AISYAH@rimbun.local" },
    });
    expect(lookupNew.status).toBe(200);
    expect(await lookupNew.json()).toEqual({ state: "new", displayName: "Aisyah" });

    const pendingLogin = await req("/api/auth/login", {
      method: "POST",
      json: { email: "aisyah@rimbun.local", password: "SomePassword1!" },
    });
    expect(pendingLogin.status).toBe(409);
    const pendingLoginData = await pendingLogin.json<{ error?: string; code?: string }>();
    expect(pendingLoginData.code).toBe("PASSWORD_SETUP_REQUIRED");
    expect(pendingLoginData.error).toBeTruthy();
    expect(extractCookie(pendingLogin)).toBe("");

    // setup-account validation and missing account handling.
    const shortPassword = await req("/api/auth/setup-account", {
      method: "POST",
      json: { email: "aisyah@rimbun.local", password: "short" },
    });
    expect(shortPassword.status).toBe(400);
    const missingAccount = await req("/api/auth/setup-account", {
      method: "POST",
      json: { email: "ghost@rimbun.local", password: "LongEnough123!" },
    });
    expect(missingAccount.status).toBe(404);

    const setupAccount = await req("/api/auth/setup-account", {
      method: "POST",
      json: { email: "aisyah@rimbun.local", password: "FamilyPass123!" },
    });
    expect(setupAccount.status).toBe(200);
    const setupData = await setupAccount.json<{
      user: {
        id: string;
        email: string;
        displayName: string;
        role: string;
        mustChangePassword: boolean;
      };
    }>();
    expect(setupData.user).toEqual({
      id: account.id,
      email: "aisyah@rimbun.local",
      displayName: "Aisyah",
      role: "USER",
      mustChangePassword: false,
    });
    const userCookie = extractCookie(setupAccount);
    expect(userCookie).not.toBe("");

    const activatedRow = await env.DB.prepare(
      "SELECT is_pending, must_change_password, session_epoch FROM users WHERE id = ?",
    )
      .bind(account.id)
      .first<{ is_pending: number; must_change_password: number; session_epoch: number }>();
    expect(activatedRow).toMatchObject({ is_pending: 0, must_change_password: 0, session_epoch: 1 });

    // Activating twice is rejected and the second password is not applied.
    const repeatSetup = await req("/api/auth/setup-account", {
      method: "POST",
      json: { email: "aisyah@rimbun.local", password: "AnotherPass123!" },
    });
    expect(repeatSetup.status).toBe(409);
    expect((await repeatSetup.json<{ code?: string }>()).code).toBe("ACCOUNT_ALREADY_SETUP");

    // Lookup now reports ready; the chosen password logs in (and the repeat-setup one does not).
    const lookupReady = await req("/api/auth/lookup", {
      method: "POST",
      json: { email: "aisyah@rimbun.local" },
    });
    expect(await lookupReady.json()).toEqual({ state: "ready", displayName: "Aisyah" });

    const login = await req("/api/auth/login", {
      method: "POST",
      json: { email: "aisyah@rimbun.local", password: "FamilyPass123!" },
    });
    expect(login.status).toBe(200);
    expect(extractCookie(login)).not.toBe("");

    const loginWithRepeatPassword = await req("/api/auth/login", {
      method: "POST",
      json: { email: "aisyah@rimbun.local", password: "AnotherPass123!" },
    });
    expect(loginWithRepeatPassword.status).toBe(401);

    // Existing active account with no password hash: lookup asks for a reset,
    // login is refused, and setup-account sets the first password once.
    await env.DB.prepare(
      "INSERT INTO users (id, email, display_name, password_hash, role, must_change_password, is_active, is_pending) VALUES (?, ?, ?, '', 'USER', 0, 1, 0)",
    )
      .bind("legacy-hashless-user", "legacy@rimbun.local", "Legacy User")
      .run();

    const lookupReset = await req("/api/auth/lookup", {
      method: "POST",
      json: { email: "LEGACY@rimbun.local" },
    });
    expect(lookupReset.status).toBe(200);
    expect(await lookupReset.json()).toEqual({ state: "reset", displayName: "Legacy User" });

    const legacyLogin = await req("/api/auth/login", {
      method: "POST",
      json: { email: "legacy@rimbun.local", password: "SomePassword1!" },
    });
    expect(legacyLogin.status).toBe(409);
    expect((await legacyLogin.json<{ code?: string }>()).code).toBe("PASSWORD_SETUP_REQUIRED");
    expect(extractCookie(legacyLogin)).toBe("");

    const resetPassword = await req("/api/auth/setup-account", {
      method: "POST",
      json: { email: "legacy@rimbun.local", password: "LegacyPass123!" },
    });
    expect(resetPassword.status).toBe(200);
    expect(extractCookie(resetPassword)).not.toBe("");

    const resetAfterReset = await req("/api/auth/setup-account", {
      method: "POST",
      json: { email: "legacy@rimbun.local", password: "AnotherPass123!" },
    });
    expect(resetAfterReset.status).toBe(409);
    expect((await resetAfterReset.json<{ code?: string }>()).code).toBe("ACCOUNT_ALREADY_SETUP");

    const legacyLoginAfter = await req("/api/auth/login", {
      method: "POST",
      json: { email: "legacy@rimbun.local", password: "LegacyPass123!" },
    });
    expect(legacyLoginAfter.status).toBe(200);

    // Activated user can read their SELF profile and settings.
    const profilesRes = await req("/api/profiles", { cookie: userCookie });
    expect(profilesRes.status).toBe(200);
    const profilesData = await profilesRes.json<{
      profiles: Array<{
        id: string;
        ownerUserId: string;
        name: string;
        type: string;
        birthDate: string | null;
        permission: string;
      }>;
    }>();
    expect(profilesData.profiles).toHaveLength(1);
    expect(profilesData.profiles[0]).toMatchObject({
      ownerUserId: account.id,
      name: "Aisyah",
      type: "SELF",
      birthDate: "1995-04-12",
      permission: "OWNER",
    });
    const userSettingsRes = await req("/api/settings", { cookie: userCookie });
    expect(
      (await userSettingsRes.json<{ settings: { language: string } }>()).settings.language,
    ).toBe("ms");

    // Renaming the SELF profile also updates the account display name used by lookup/family.
    const renameRes = await req(`/api/profiles/${profilesData.profiles[0]!.id}`, {
      method: "PATCH",
      cookie: userCookie,
      json: { name: "Aisyah Baru" },
    });
    expect(renameRes.status).toBe(200);
    const listAfterRename = await req("/api/family/accounts", { cookie: adminCookie });
    const renamedAccount = (
      await listAfterRename.json<{ accounts: Array<{ id: string; displayName: string }> }>()
    ).accounts.find((a) => a.id === account.id);
    expect(renamedAccount?.displayName).toBe("Aisyah Baru");
    const lookupAfterRename = await req("/api/auth/lookup", {
      method: "POST",
      json: { email: "aisyah@rimbun.local" },
    });
    expect(await lookupAfterRename.json()).toEqual({
      state: "ready",
      displayName: "Aisyah Baru",
    });

    // Non-admin accounts are rejected from every family endpoint.
    const userList = await req("/api/family/accounts", { cookie: userCookie });
    expect(userList.status).toBe(403);
    const userCreate = await req("/api/family/accounts", {
      method: "POST",
      cookie: userCookie,
      json: { displayName: "Nope", email: "nope@rimbun.local" },
    });
    expect(userCreate.status).toBe(403);
    const userEdit = await req(`/api/family/accounts/${account.id}`, {
      method: "PATCH",
      cookie: userCookie,
      json: { displayName: "Hacked" },
    });
    expect(userEdit.status).toBe(403);

    // Second family account (no birthDate) exercises the nullable field and list order.
    const secondRes = await req("/api/family/accounts", {
      method: "POST",
      cookie: adminCookie,
      json: { displayName: "Aina", email: "aina@rimbun.local" },
    });
    expect(secondRes.status).toBe(201);
    const { account: second } = await secondRes.json<{
      account: { id: string; birthDate: string | null; pending: boolean };
    }>();
    expect(second.pending).toBe(true);
    expect(second.birthDate).toBeNull();

    const listAfterSecond = await req("/api/family/accounts", { cookie: adminCookie });
    const { accounts: ordered } = await listAfterSecond.json<{
      accounts: Array<{ id: string; email: string }>;
    }>();
    expect(ordered.map((a) => a.id)).toEqual([account.id, second.id]);

    // ADMIN edits a family account: users row and SELF profile stay in sync.
    const editRes = await req(`/api/family/accounts/${account.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      json: {
        displayName: "Aisyah Binti Ali",
        email: "aisyah.ali@rimbun.local",
        birthDate: "1994-02-03",
      },
    });
    expect(editRes.status).toBe(200);
    const editData = await editRes.json<{
      ok: boolean;
      account: {
        id: string;
        displayName: string;
        email: string;
        pending: boolean;
        birthDate: string | null;
      };
    }>();
    expect(editData.ok).toBe(true);
    expect(editData.account).toMatchObject({
      id: account.id,
      displayName: "Aisyah Binti Ali",
      email: "aisyah.ali@rimbun.local",
      pending: false,
      birthDate: "1994-02-03",
    });

    // Existing session sees the updated profile; login moves to the new email.
    const profilesAfter = await req("/api/profiles", { cookie: userCookie });
    expect(profilesAfter.status).toBe(200);
    const afterData = await profilesAfter.json<{
      profiles: Array<{ name: string; birthDate: string | null }>;
    }>();
    expect(afterData.profiles[0]).toMatchObject({
      name: "Aisyah Binti Ali",
      birthDate: "1994-02-03",
    });
    const loginNewEmail = await req("/api/auth/login", {
      method: "POST",
      json: { email: "aisyah.ali@rimbun.local", password: "FamilyPass123!" },
    });
    expect(loginNewEmail.status).toBe(200);
    const loginOldEmail = await req("/api/auth/login", {
      method: "POST",
      json: { email: "aisyah@rimbun.local", password: "FamilyPass123!" },
    });
    expect(loginOldEmail.status).toBe(401);

    // Email collisions are rejected on edit.
    const editConflict = await req(`/api/family/accounts/${second.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      json: { email: "aisyah.ali@rimbun.local" },
    });
    expect(editConflict.status).toBe(409);

    // A second ADMIN cannot list or edit the first admin's family accounts.
    const admin2Create = await req("/api/admin/users", {
      method: "POST",
      cookie: adminCookie,
      json: {
        email: "admin2@rimbun.local",
        displayName: "Admin Dua",
        role: "ADMIN",
        mode: "TEMP_PASSWORD",
        temporaryPassword: "Admin2Pass1!",
      },
    });
    expect(admin2Create.status).toBe(201);
    const admin2Login = await req("/api/auth/login", {
      method: "POST",
      json: { email: "admin2@rimbun.local", password: "Admin2Pass1!" },
    });
    const admin2Changed = await req("/api/auth/change-password", {
      method: "POST",
      cookie: extractCookie(admin2Login),
      json: { currentPassword: "Admin2Pass1!", newPassword: "Admin2Pass2!" },
    });
    const admin2Cookie = extractCookie(admin2Changed);
    const admin2List = await req("/api/family/accounts", { cookie: admin2Cookie });
    expect(admin2List.status).toBe(200);
    expect((await admin2List.json<{ accounts: unknown[] }>()).accounts).toHaveLength(0);
    const admin2Edit = await req(`/api/family/accounts/${second.id}`, {
      method: "PATCH",
      cookie: admin2Cookie,
      json: { displayName: "Not Mine" },
    });
    expect(admin2Edit.status).toBe(404);

    // Unknown and deactivated accounts look "none" to lookup and cannot run setup-account.
    const lookupUnknown = await req("/api/auth/lookup", {
      method: "POST",
      json: { email: "unknown@rimbun.local" },
    });
    expect(await lookupUnknown.json()).toEqual({ state: "none" });

    const deactivate = await req(`/api/admin/users/${second.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      json: { isActive: false },
    });
    expect(deactivate.status).toBe(200);
    const lookupInactive = await req("/api/auth/lookup", {
      method: "POST",
      json: { email: "aina@rimbun.local" },
    });
    expect(await lookupInactive.json()).toEqual({ state: "none" });
    const setupInactive = await req("/api/auth/setup-account", {
      method: "POST",
      json: { email: "aina@rimbun.local", password: "InactivePass123!" },
    });
    expect(setupInactive.status).toBe(404);
  });

  it("self-heals a missing SELF profile and settings row during setup-account", async () => {
    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: { email: "admin@rimbun.local", displayName: "Ahmad", password: "Password123!" },
    });
    const adminCookie = extractCookie(setupRes);

    const createRes = await req("/api/family/accounts", {
      method: "POST",
      cookie: adminCookie,
      json: { displayName: "Hafiz", email: "hafiz@rimbun.local" },
    });
    const { account } = await createRes.json<{ account: { id: string } }>();

    // Simulate a legacy/partial pending account with no SELF profile or settings row.
    await env.DB.prepare("DELETE FROM profiles WHERE owner_user_id = ?").bind(account.id).run();
    await env.DB.prepare("DELETE FROM user_settings WHERE user_id = ?").bind(account.id).run();

    const setupAccount = await req("/api/auth/setup-account", {
      method: "POST",
      json: { email: "hafiz@rimbun.local", password: "HafizPass123!" },
    });
    expect(setupAccount.status).toBe(200);
    const cookie = extractCookie(setupAccount);

    const profilesRes = await req("/api/profiles", { cookie });
    expect(profilesRes.status).toBe(200);
    const profilesData = await profilesRes.json<{
      profiles: Array<{ name: string; type: string; birthDate: string | null }>;
    }>();
    expect(profilesData.profiles).toHaveLength(1);
    expect(profilesData.profiles[0]).toMatchObject({
      name: "Hafiz",
      type: "SELF",
      birthDate: null,
    });

    const settingsRes = await req("/api/settings", { cookie });
    expect(settingsRes.status).toBe(200);
    expect(
      (await settingsRes.json<{ settings: { language: string } }>()).settings.language,
    ).toBe("ms");
  });

  it("patches transactions with create-level validation and recalculates balances automatically", async () => {
    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: { email: "admin@rimbun.local", displayName: "Ahmad", password: "Password123!" },
    });
    const cookie = extractCookie(setupRes);
    const { profileId } = await setupRes.json<{ profileId: string }>();

    const ledgerRes = await req(`/api/profiles/${profileId}/ledgers`, {
      method: "POST",
      cookie,
      json: { fundCode: "ASB", zakatClass: "A" },
    });
    const { ledger } = await ledgerRes.json<{ ledger: { id: string } }>();

    const createRes = await req(`/api/ledgers/${ledger.id}/transactions`, {
      method: "POST",
      cookie,
      json: {
        txnType: "DEPOSIT",
        amountRm: 1000,
        txnDate: "2026-03-01",
        referenceNo: "REF-1",
        notes: "Initial",
      },
    });
    expect(createRes.status).toBe(201);
    const { transaction: created } = await createRes.json<{ transaction: { id: string } }>();
    const txnUrl = `/api/ledgers/${ledger.id}/transactions/${created.id}`;

    const before = await req(`/api/ledgers/${ledger.id}/transactions?fyEndYear=2026`, { cookie });
    const beforeData = await before.json<{ bmb: { endingBalance: number } }>();
    expect(beforeData.bmb.endingBalance).toBe(1000);

    // Full edit: every editable field changes.
    const patchRes = await req(txnUrl, {
      method: "PATCH",
      cookie,
      json: {
        txnType: "OPENING_BALANCE",
        amountRm: 2500,
        txnDate: "2026-01-15",
        referenceNo: "REF-2",
        notes: "Edited",
      },
    });
    expect(patchRes.status).toBe(200);
    const patchData = await patchRes.json<{
      ok: boolean;
      transaction: {
        id: string;
        ledgerId: string;
        txnType: string;
        amountRm: number;
        txnDate: string;
        referenceNo: string | null;
        notes: string | null;
        receiptId: string | null;
        receiptUrl: string | null;
      };
    }>();
    expect(patchData.ok).toBe(true);
    expect(patchData.transaction).toMatchObject({
      id: created.id,
      ledgerId: ledger.id,
      txnType: "OPENING_BALANCE",
      amountRm: 2500,
      txnDate: "2026-01-15",
      referenceNo: "REF-2",
      notes: "Edited",
      receiptId: null,
      receiptUrl: null,
    });

    // No stored aggregates: the next read recomputes BMB from the edited row.
    const readRes = await req(`/api/ledgers/${ledger.id}/transactions?fyEndYear=2026`, {
      cookie,
    });
    const readData = await readRes.json<{
      bmb: { endingBalance: number };
      transactions: Array<{
        id: string;
        txnType: string;
        amountRm: number;
        txnDate: string;
        referenceNo: string | null;
        notes: string | null;
      }>;
    }>();
    expect(readData.bmb.endingBalance).toBe(2500);
    expect(readData.transactions[0]).toMatchObject({
      id: created.id,
      txnType: "OPENING_BALANCE",
      amountRm: 2500,
      txnDate: "2026-01-15",
      referenceNo: "REF-2",
      notes: "Edited",
    });

    // Partial edit keeps the unsupplied fields; explicit null clears optional fields.
    const partialRes = await req(txnUrl, {
      method: "PATCH",
      cookie,
      json: { notes: "Only notes changed" },
    });
    expect(partialRes.status).toBe(200);
    expect(
      (await partialRes.json<{ transaction: Record<string, unknown> }>()).transaction,
    ).toMatchObject({
      txnType: "OPENING_BALANCE",
      amountRm: 2500,
      txnDate: "2026-01-15",
      referenceNo: "REF-2",
      notes: "Only notes changed",
    });

    const clearRes = await req(txnUrl, {
      method: "PATCH",
      cookie,
      json: { referenceNo: null, notes: null },
    });
    expect(clearRes.status).toBe(200);
    expect(
      (await clearRes.json<{ transaction: Record<string, unknown> }>()).transaction,
    ).toMatchObject({ referenceNo: null, notes: null });

    // Receipts use the same uploader-ownership rule as create and can be cleared.
    const receiptForm = new FormData();
    receiptForm.append(
      "file",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], "resit.jpg", { type: "image/jpeg" }),
    );
    const upload = await req("/api/receipts/extract", {
      method: "POST",
      cookie,
      body: receiptForm,
    });
    expect(upload.status).toBe(200);
    const { receiptId } = await upload.json<{ receiptId: string }>();

    const attachReceipt = await req(txnUrl, {
      method: "PATCH",
      cookie,
      json: { receiptId },
    });
    expect(attachReceipt.status).toBe(200);
    expect(
      (
        await attachReceipt.json<{
          transaction: { receiptId: string | null; receiptUrl: string | null };
        }>()
      ).transaction,
    ).toMatchObject({ receiptId, receiptUrl: `/api/receipts/${receiptId}/file` });

    const unknownReceipt = await req(txnUrl, {
      method: "PATCH",
      cookie,
      json: { receiptId: "receipt-that-does-not-exist" },
    });
    expect(unknownReceipt.status).toBe(400);

    const detachReceipt = await req(txnUrl, {
      method: "PATCH",
      cookie,
      json: { receiptId: null },
    });
    expect(detachReceipt.status).toBe(200);
    expect(
      (
        await detachReceipt.json<{
          transaction: { receiptId: string | null; receiptUrl: string | null };
        }>()
      ).transaction,
    ).toMatchObject({ receiptId: null, receiptUrl: null });

    // Validation mirrors create.
    for (const invalid of [
      { txnType: "BOGUS" },
      { amountRm: 0 },
      { amountRm: -5 },
      { txnDate: "2026-02-30" },
      { txnDate: "15-01-2026" },
      { referenceNo: "R".repeat(81) },
      { notes: "N".repeat(301) },
    ]) {
      const res = await req(txnUrl, { method: "PATCH", cookie, json: invalid });
      expect(res.status, JSON.stringify(invalid)).toBe(400);
    }

    const afterInvalid = await req(`/api/ledgers/${ledger.id}/transactions?fyEndYear=2026`, {
      cookie,
    });
    const afterInvalidData = await afterInvalid.json<{
      bmb: { endingBalance: number };
      transactions: Array<{ amountRm: number; notes: string | null; txnDate: string }>;
    }>();
    expect(afterInvalidData.bmb.endingBalance).toBe(2500);
    expect(afterInvalidData.transactions[0]).toMatchObject({
      amountRm: 2500,
      txnDate: "2026-01-15",
      notes: null,
    });

    const unauth = await req(txnUrl, { method: "PATCH", json: { notes: "x" } });
    expect(unauth.status).toBe(401);

    const unknownTxn = await req(
      `/api/ledgers/${ledger.id}/transactions/${crypto.randomUUID()}`,
      { method: "PATCH", cookie, json: { notes: "x" } },
    );
    expect(unknownTxn.status).toBe(404);
  });

  it("restricts transaction edits to the ledger owner and the matching ledger", async () => {
    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: { email: "admin@rimbun.local", displayName: "Ahmad", password: "Password123!" },
    });
    const adminCookie = extractCookie(setupRes);

    // Spouse (VIEW_ONLY) and an unrelated user.
    const spouseCreate = await req("/api/admin/users", {
      method: "POST",
      cookie: adminCookie,
      json: {
        email: "pasangan@rimbun.local",
        displayName: "Aisyah",
        role: "USER",
        mode: "TEMP_PASSWORD",
        temporaryPassword: "Password123!",
      },
    });
    expect(spouseCreate.status).toBe(201);
    const spouseLogin = await req("/api/auth/login", {
      method: "POST",
      json: { email: "pasangan@rimbun.local", password: "Password123!" },
    });
    const spouseCookie = extractCookie(
      await req("/api/auth/change-password", {
        method: "POST",
        cookie: extractCookie(spouseLogin),
        json: { currentPassword: "Password123!", newPassword: "Password456!" },
      }),
    );

    const outsiderCreate = await req("/api/admin/users", {
      method: "POST",
      cookie: adminCookie,
      json: {
        email: "luar@rimbun.local",
        displayName: "Orang Luar",
        role: "USER",
        mode: "TEMP_PASSWORD",
        temporaryPassword: "Password123!",
      },
    });
    expect(outsiderCreate.status).toBe(201);
    const outsiderLogin = await req("/api/auth/login", {
      method: "POST",
      json: { email: "luar@rimbun.local", password: "Password123!" },
    });
    const outsiderCookie = extractCookie(
      await req("/api/auth/change-password", {
        method: "POST",
        cookie: extractCookie(outsiderLogin),
        json: { currentPassword: "Password123!", newPassword: "Password456!" },
      }),
    );

    const profileRes = await req("/api/profiles", {
      method: "POST",
      cookie: adminCookie,
      json: { name: "Tabung Adam", birthDate: "2008-05-12" },
    });
    expect(profileRes.status).toBe(201);
    const { profile } = await profileRes.json<{ profile: { id: string } }>();

    const asbLedgerRes = await req(`/api/profiles/${profile.id}/ledgers`, {
      method: "POST",
      cookie: adminCookie,
      json: { fundCode: "ASB", zakatClass: "A" },
    });
    const { ledger: asbLedger } = await asbLedgerRes.json<{ ledger: { id: string } }>();
    const asmLedgerRes = await req(`/api/profiles/${profile.id}/ledgers`, {
      method: "POST",
      cookie: adminCookie,
      json: { fundCode: "ASM", zakatClass: "A" },
    });
    const { ledger: asmLedger } = await asmLedgerRes.json<{ ledger: { id: string } }>();

    const asbTxnRes = await req(`/api/ledgers/${asbLedger.id}/transactions`, {
      method: "POST",
      cookie: adminCookie,
      json: { txnType: "DEPOSIT", amountRm: 1000, txnDate: "2026-03-01" },
    });
    expect(asbTxnRes.status).toBe(201);
    const { transaction: asbTxn } = await asbTxnRes.json<{ transaction: { id: string } }>();
    const asmTxnRes = await req(`/api/ledgers/${asmLedger.id}/transactions`, {
      method: "POST",
      cookie: adminCookie,
      json: { txnType: "DEPOSIT", amountRm: 500, txnDate: "2026-03-01" },
    });
    expect(asmTxnRes.status).toBe(201);
    const { transaction: asmTxn } = await asmTxnRes.json<{ transaction: { id: string } }>();

    const shareRes = await req(`/api/profiles/${profile.id}/shares`, {
      method: "POST",
      cookie: adminCookie,
      json: { email: "pasangan@rimbun.local" },
    });
    expect(shareRes.status).toBe(201);

    // Zakat is profile-scoped app-wide: a shared profile's holdings appear for the viewer.
    const spouseZakatRes = await req("/api/zakat/summary", { cookie: spouseCookie });
    expect(spouseZakatRes.status).toBe(200);
    const spouseZakat = await spouseZakatRes.json<{
      items: Array<{ profileId: string; kind: string }>;
    }>();
    expect(spouseZakat.items.some((item) => item.profileId === profile.id)).toBe(true);

    const outsiderZakatRes = await req("/api/zakat/summary", { cookie: outsiderCookie });
    expect(outsiderZakatRes.status).toBe(200);
    const outsiderZakat = await outsiderZakatRes.json<{
      items: Array<{ profileId: string }>;
    }>();
    expect(outsiderZakat.items.some((item) => item.profileId === profile.id)).toBe(false);

    // VIEW_ONLY share -> 403.
    const spousePatch = await req(`/api/ledgers/${asbLedger.id}/transactions/${asbTxn.id}`, {
      method: "PATCH",
      cookie: spouseCookie,
      json: { notes: "should fail" },
    });
    expect(spousePatch.status).toBe(403);

    // No access to the ledger at all -> 404.
    const outsiderPatch = await req(`/api/ledgers/${asbLedger.id}/transactions/${asbTxn.id}`, {
      method: "PATCH",
      cookie: outsiderCookie,
      json: { notes: "should fail" },
    });
    expect(outsiderPatch.status).toBe(404);

    // A transaction id must belong to the ledger in the URL, even for the owner.
    const crossLedgerPatch = await req(`/api/ledgers/${asmLedger.id}/transactions/${asbTxn.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      json: { notes: "wrong ledger" },
    });
    expect(crossLedgerPatch.status).toBe(404);

    // The owner cannot link another user's receipt when editing.
    const outsiderForm = new FormData();
    outsiderForm.append(
      "file",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9])], "luar.jpg", { type: "image/jpeg" }),
    );
    const outsiderUpload = await req("/api/receipts/extract", {
      method: "POST",
      cookie: outsiderCookie,
      body: outsiderForm,
    });
    expect(outsiderUpload.status).toBe(200);
    const { receiptId: outsiderReceiptId } = await outsiderUpload.json<{ receiptId: string }>();
    const foreignReceiptPatch = await req(
      `/api/ledgers/${asbLedger.id}/transactions/${asbTxn.id}`,
      { method: "PATCH", cookie: adminCookie, json: { receiptId: outsiderReceiptId } },
    );
    expect(foreignReceiptPatch.status).toBe(400);

    // Owner edit succeeds.
    const ownerPatch = await req(`/api/ledgers/${asbLedger.id}/transactions/${asbTxn.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      json: { notes: "owner edit" },
    });
    expect(ownerPatch.status).toBe(200);

    // The ASM transaction was untouched by the failed cross-ledger attempt.
    const asmRead = await req(`/api/ledgers/${asmLedger.id}/transactions`, { cookie: adminCookie });
    const asmReadData = await asmRead.json<{
      transactions: Array<{ id: string; notes: string | null }>;
    }>();
    expect(asmReadData.transactions).toHaveLength(1);
    expect(asmReadData.transactions[0]).toMatchObject({ id: asmTxn.id, notes: null });
  });

  it("lets the new owner edit a transferred transaction while keeping its existing receipt", async () => {
    const setupRes = await req("/api/auth/setup", {
      method: "POST",
      json: { email: "admin@rimbun.local", displayName: "Ahmad", password: "Password123!" },
    });
    const adminCookie = extractCookie(setupRes);

    const childCreate = await req("/api/admin/users", {
      method: "POST",
      cookie: adminCookie,
      json: {
        email: "anak@rimbun.local",
        displayName: "Adam",
        role: "USER",
        mode: "TEMP_PASSWORD",
        temporaryPassword: "Password123!",
      },
    });
    expect(childCreate.status).toBe(201);
    const childLogin = await req("/api/auth/login", {
      method: "POST",
      json: { email: "anak@rimbun.local", password: "Password123!" },
    });
    const childCookie = extractCookie(
      await req("/api/auth/change-password", {
        method: "POST",
        cookie: extractCookie(childLogin),
        json: { currentPassword: "Password123!", newPassword: "Password456!" },
      }),
    );

    const profileRes = await req("/api/profiles", {
      method: "POST",
      cookie: adminCookie,
      json: { name: "Tabung Adam", birthDate: "2008-05-12" },
    });
    const { profile } = await profileRes.json<{ profile: { id: string } }>();
    const ledgerRes = await req(`/api/profiles/${profile.id}/ledgers`, {
      method: "POST",
      cookie: adminCookie,
      json: { fundCode: "ASB", zakatClass: "A" },
    });
    const { ledger } = await ledgerRes.json<{ ledger: { id: string } }>();

    const form = new FormData();
    form.append(
      "file",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6])], "resit.jpg", { type: "image/jpeg" }),
    );
    const upload = await req("/api/receipts/extract", {
      method: "POST",
      cookie: adminCookie,
      body: form,
    });
    expect(upload.status).toBe(200);
    const { receiptId } = await upload.json<{ receiptId: string }>();

    const txnRes = await req(`/api/ledgers/${ledger.id}/transactions`, {
      method: "POST",
      cookie: adminCookie,
      json: {
        txnType: "DEPOSIT",
        amountRm: 1000,
        txnDate: "2026-03-01",
        receiptId,
      },
    });
    expect(txnRes.status).toBe(201);
    const { transaction: txn } = await txnRes.json<{ transaction: { id: string } }>();

    const transferRes = await req(`/api/profiles/${profile.id}/transfer`, {
      method: "POST",
      cookie: adminCookie,
      json: { targetEmail: "anak@rimbun.local" },
    });
    expect(transferRes.status).toBe(200);

    // The receipt belongs to the previous owner, but keeping the existing link is not a change.
    const keepRes = await req(`/api/ledgers/${ledger.id}/transactions/${txn.id}`, {
      method: "PATCH",
      cookie: childCookie,
      json: { notes: "edited by new owner", receiptId },
    });
    expect(keepRes.status).toBe(200);
    expect(
      (
        await keepRes.json<{
          transaction: { notes: string | null; receiptId: string | null };
        }>()
      ).transaction,
    ).toMatchObject({ notes: "edited by new owner", receiptId });

    // Linking a different receipt still requires uploader ownership.
    const form2 = new FormData();
    form2.append(
      "file",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 7, 8, 9])], "resit2.jpg", { type: "image/jpeg" }),
    );
    const upload2 = await req("/api/receipts/extract", {
      method: "POST",
      cookie: adminCookie,
      body: form2,
    });
    const { receiptId: otherReceiptId } = await upload2.json<{ receiptId: string }>();
    const swapRes = await req(`/api/ledgers/${ledger.id}/transactions/${txn.id}`, {
      method: "PATCH",
      cookie: childCookie,
      json: { receiptId: otherReceiptId },
    });
    expect(swapRes.status).toBe(400);
  });
});
