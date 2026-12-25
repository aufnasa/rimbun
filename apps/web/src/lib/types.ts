import type {
  BmbCalculationResult,
  FundCode,
  FutureProjectionMode,
  TxnType,
  ZakatCalculationResult,
  ZakatClass,
  ZakatMethod,
} from "@rimbun/finance-core";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: "ADMIN" | "USER";
  mustChangePassword: boolean;
}

export interface AuthStatusResponse {
  needsSetup: boolean;
  authenticated: boolean;
  user: AuthUser | null;
}

export interface LedgerSummary {
  id: string;
  profileId: string;
  fundCode: FundCode;
  fundName: string;
  fyEndYear: number;
  fyEndMonth: number;
  fyEndDay: number;
  maxLimitRm: number | null;
  accountNumberMasked: string | null;
  zakatClass: ZakatClass;
  defaultDividendRate: number;
  customDividendRate: number | null;
  effectiveDividendRate: number;
  monthlyTargetRm: number;
  currentBalanceRm: number;
  averageBmbRm: number;
  estimatedGrossDividendRm: number;
  estimatedNetDividendRm: number;
}

export interface CertificateSummary {
  id: string;
  profileId: string;
  fundCode: FundCode;
  label: string;
  certificateValueRm: number;
  startDate: string;
  zakatClass: ZakatClass;
  customDividendRate: number | null;
  effectiveDividendRate: number;
  estimatedGrossDividendRm: number;
  estimatedNetDividendRm: number;
  isActive: boolean;
}

export interface ProfileShare {
  userId: string;
  email: string;
  displayName: string;
  permission: string;
}

export interface ProfileData {
  id: string;
  ownerUserId: string;
  ownerName: string;
  name: string;
  type: "SELF" | "CHILD";
  birthDate: string | null;
  permission: "OWNER" | "VIEW_ONLY";
  totalCashBalanceRm: number;
  totalCertValueRm: number;
  estimatedDividendRm: number;
  ledgers: LedgerSummary[];
  certificates: CertificateSummary[];
  shares: ProfileShare[];
}

export interface LedgerTransactionRow {
  id: string;
  ledgerId: string;
  txnType: TxnType;
  amountRm: number;
  txnDate: string;
  referenceNo: string | null;
  notes: string | null;
  receiptId: string | null;
  receiptUrl: string | null;
  createdAt: string;
}

export interface LedgerDetailResponse {
  ledger: LedgerSummary & {
    creditMonth: number;
    creditDay: number;
    permission: "OWNER" | "VIEW_ONLY";
  };
  fyEndYear: number;
  futureMode: FutureProjectionMode;
  bmb: BmbCalculationResult;
  transactions: LedgerTransactionRow[];
}

export interface ReceiptExtractResponse {
  receiptId: string;
  aiStatus: "SUCCESS" | "FAILED";
  extracted: {
    fund_code: FundCode | null;
    txn_type: "DEPOSIT" | "WITHDRAWAL" | null;
    amount_rm: number | null;
    txn_date: string | null;
    reference_no: string | null;
    confidence: number;
  } | null;
  fileUrl: string;
}

export type Language = "ms" | "en";

export interface UserSettings {
  theme: "dark" | "light";
  language: Language;
  zakatNisabRm: number;
  zakatRatePct: number;
  zakatMethod: ZakatMethod;
}

export interface FamilyAccount {
  id: string;
  displayName: string;
  email: string;
  pending: boolean;
  birthDate: string | null;
  createdAt: string;
}

export interface AuthLookupResponse {
  state: "new" | "reset" | "ready" | "none";
  displayName?: string;
}

export interface ZakatSummaryResponse {
  settings: {
    nisabRm: number;
    zakatRatePct: number;
    method: ZakatMethod;
  };
  summary: ZakatCalculationResult;
  items: Array<{
    kind: "CASH" | "ASBF";
    id: string;
    profileId: string;
    profileName: string;
    fundCode: FundCode;
    label: string;
    zakatClass: ZakatClass;
    balanceRm: number;
    estimatedDividendRm: number;
    haulCompleted: boolean;
    haulStartDate: string | null;
    excludedReason: string | null;
  }>;
}

export interface AdminUserRow {
  id: string;
  email: string;
  displayName: string;
  role: "ADMIN" | "USER";
  mustChangePassword: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface SystemVersionResponse {
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  updateAvailable: boolean;
}
