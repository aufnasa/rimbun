import type {
  AdminUserRow,
  AuthLookupResponse,
  AuthStatusResponse,
  AuthUser,
  FamilyAccount,
  LedgerDetailResponse,
  ProfileData,
  ReceiptExtractResponse,
  SystemVersionResponse,
  UserSettings,
  ZakatSummaryResponse,
} from "./types";
import type { FundCode, FutureProjectionMode, TxnType, ZakatClass, ZakatMethod } from "@rimbun/finance-core";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });

  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const message =
      (data && typeof data.error === "string" && data.error) ||
      `Permintaan gagal (${res.status})`;
    throw new ApiError(res.status, message);
  }
  return data as T;
}

export const api = {
  authStatus: () => request<AuthStatusResponse>("/api/auth/status"),
  setupAdmin: (payload: { email: string; displayName: string; password: string }) =>
    request<{ user: AuthUser; profileId: string }>("/api/auth/setup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ user: AuthUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  lookupAccount: (email: string) =>
    request<AuthLookupResponse>("/api/auth/lookup", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  setupAccount: (payload: { email: string; password: string }) =>
    request<{ user: AuthUser }>("/api/auth/setup-account", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getInvite: (token: string) =>
    request<{ email: string; displayName: string; role: string; expiresAt: string }>(
      `/api/auth/invite/${encodeURIComponent(token)}`,
    ),
  acceptInvite: (payload: { token: string; password: string }) =>
    request<{ user: AuthUser }>("/api/auth/accept-invite", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getProfiles: () =>
    request<{ profiles: ProfileData[]; sharedProfiles: ProfileData[] }>("/api/profiles"),
  createProfile: (payload: { name: string; birthDate?: string | null }) =>
    request<{ profile: { id: string } }>("/api/profiles", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProfile: (id: string, payload: { name?: string; birthDate?: string | null }) =>
    request<{ ok: boolean }>(`/api/profiles/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteProfile: (id: string) =>
    request<{ ok: boolean }>(`/api/profiles/${encodeURIComponent(id)}`, { method: "DELETE" }),
  shareProfile: (profileId: string, email: string) =>
    request<{ share: { userId: string } }>(`/api/profiles/${encodeURIComponent(profileId)}/shares`, {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  revokeShare: (profileId: string, userId: string) =>
    request<{ ok: boolean }>(
      `/api/profiles/${encodeURIComponent(profileId)}/shares/${encodeURIComponent(userId)}`,
      { method: "DELETE" },
    ),
  transferProfile: (profileId: string, targetEmail: string) =>
    request<{ ok: boolean }>(`/api/profiles/${encodeURIComponent(profileId)}/transfer`, {
      method: "POST",
      body: JSON.stringify({ targetEmail }),
    }),
  getFamilyAccounts: () => request<{ accounts: FamilyAccount[] }>("/api/family/accounts"),
  createFamilyAccount: (payload: { displayName: string; email: string; birthDate?: string | null }) =>
    request<{ account: FamilyAccount }>("/api/family/accounts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateFamilyAccount: (
    id: string,
    payload: { displayName?: string; email?: string; birthDate?: string | null },
  ) =>
    request<{ ok: boolean; account: FamilyAccount }>(`/api/family/accounts/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  createLedger: (
    profileId: string,
    payload: {
      fundCode: FundCode;
      zakatClass: ZakatClass;
      customDividendRate?: number | null;
      monthlyTargetRm?: number;
      accountNumberMasked?: string | null;
    },
  ) =>
    request<{ ledger: { id: string } }>(`/api/profiles/${encodeURIComponent(profileId)}/ledgers`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateLedger: (
    ledgerId: string,
    payload: {
      zakatClass?: ZakatClass;
      customDividendRate?: number | null;
      monthlyTargetRm?: number;
      accountNumberMasked?: string | null;
    },
  ) =>
    request<{ ok: boolean }>(`/api/ledgers/${encodeURIComponent(ledgerId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteLedger: (ledgerId: string) =>
    request<{ ok: boolean }>(`/api/ledgers/${encodeURIComponent(ledgerId)}`, {
      method: "DELETE",
    }),
  getLedgerTransactions: (
    ledgerId: string,
    params?: { fyEndYear?: number; futureMode?: FutureProjectionMode },
  ) => {
    const q = new URLSearchParams();
    if (params?.fyEndYear) q.set("fyEndYear", String(params.fyEndYear));
    if (params?.futureMode) q.set("futureMode", params.futureMode);
    const qs = q.toString();
    return request<LedgerDetailResponse>(
      `/api/ledgers/${encodeURIComponent(ledgerId)}/transactions${qs ? `?${qs}` : ""}`,
    );
  },
  createTransaction: (
    ledgerId: string,
    payload: {
      txnType: TxnType;
      amountRm: number;
      txnDate: string;
      referenceNo?: string | null;
      notes?: string | null;
      receiptId?: string | null;
    },
  ) =>
    request<{ transaction: { id: string } }>(
      `/api/ledgers/${encodeURIComponent(ledgerId)}/transactions`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),
  updateTransaction: (
    ledgerId: string,
    txnId: string,
    payload: {
      txnType?: TxnType;
      amountRm?: number;
      txnDate?: string;
      referenceNo?: string | null;
      notes?: string | null;
      receiptId?: string | null;
    },
  ) =>
    request<{ ok: boolean; transaction: { id: string } }>(
      `/api/ledgers/${encodeURIComponent(ledgerId)}/transactions/${encodeURIComponent(txnId)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    ),
  deleteTransaction: (ledgerId: string, txnId: string) =>
    request<{ ok: boolean }>(
      `/api/ledgers/${encodeURIComponent(ledgerId)}/transactions/${encodeURIComponent(txnId)}`,
      { method: "DELETE" },
    ),

  createCertificate: (payload: {
    profileId: string;
    fundCode: FundCode;
    label: string;
    certificateValueRm: number;
    startDate: string;
    zakatClass: ZakatClass;
    customDividendRate?: number | null;
  }) =>
    request<{ id: string }>("/api/certificates", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteCertificate: (id: string) =>
    request<{ ok: boolean }>(`/api/certificates/${encodeURIComponent(id)}`, { method: "DELETE" }),

  extractReceipt: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<ReceiptExtractResponse>("/api/receipts/extract", {
      method: "POST",
      body: fd,
    });
  },

  getSettings: () => request<{ settings: UserSettings }>("/api/settings"),
  updateSettings: (payload: Partial<UserSettings>) =>
    request<{ settings: UserSettings }>("/api/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getZakatSummary: (params?: { nisab?: number; rate?: number; method?: ZakatMethod }) => {
    const q = new URLSearchParams();
    if (params?.nisab !== undefined) q.set("nisab", String(params.nisab));
    if (params?.rate !== undefined) q.set("rate", String(params.rate));
    if (params?.method) q.set("method", params.method);
    const qs = q.toString();
    return request<ZakatSummaryResponse>(`/api/zakat/summary${qs ? `?${qs}` : ""}`);
  },

  adminListUsers: () => request<{ users: AdminUserRow[] }>("/api/admin/users"),
  adminCreateUser: (payload: {
    email: string;
    displayName: string;
    role: "ADMIN" | "USER";
    mode: "TEMP_PASSWORD" | "INVITE_LINK";
    temporaryPassword?: string;
  }) =>
    request<{
      mode: "TEMP_PASSWORD" | "INVITE_LINK";
      invitePath?: string;
      expiresAt?: string;
      user?: AdminUserRow;
    }>("/api/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  adminUpdateUser: (id: string, payload: { isActive?: boolean; role?: "ADMIN" | "USER" }) =>
    request<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getSystemVersion: () => request<SystemVersionResponse>("/api/system/version"),
};
