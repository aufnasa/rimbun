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
    sqlite.exec(m1);
    sqlite.exec(m2);
    sqlite.exec(m3);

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
    form1.append("file", new File([new Uint8Array([1, 2, 3])], "resit.jpg", { type: "image/jpeg" }));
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

    // Failure fallback case
    aiShouldFail = true;
    const form2 = new FormData();
    form2.append("file", new File([new Uint8Array([4, 5, 6])], "resit2.jpg", { type: "image/jpeg" }));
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
    form.append("file", new File([new Uint8Array([7, 8, 9])], "resit.jpg", { type: "image/jpeg" }));
    const upload = await req("/api/receipts/extract", { method: "POST", cookie, body: form });
    const { receiptId } = await upload.json<{ receiptId: string }>();

    const del = await req(`/api/receipts/${receiptId}`, { method: "DELETE", cookie });
    expect(del.status).toBe(200);

    const fileAfter = await req(`/api/receipts/${receiptId}/file`, { cookie });
    expect(fileAfter.status).toBe(404);
  });
});
