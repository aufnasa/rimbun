export type FundCode =
  | "ASB"
  | "ASB2"
  | "ASB3_DIDIK"
  | "ASM"
  | "ASM2_WAWASAN"
  | "ASM3";

export type ZakatClass = "A" | "B";

export interface FundPreset {
  code: FundCode;
  name: string;
  fyEndMonth: number; // 1–12
  fyEndDay: number;   // 1–31
  creditMonth: number;
  creditDay: number;
  maxLimitRm: number | null;
  defaultDividendRate: number; // sen per unit / %
}

/**
 * Default FY2026 presets for the 6 fixed-price funds (RM1.00/unit).
 * Rates can be overridden per ledger by the user.
 */
export const FUND_CATALOG: readonly FundPreset[] = [
  {
    code: "ASB",
    name: "Amanah Saham Bumiputera",
    fyEndMonth: 12,
    fyEndDay: 31,
    creditMonth: 1,
    creditDay: 1,
    maxLimitRm: 300_000,
    defaultDividendRate: 6.0,
  },
  {
    code: "ASB2",
    name: "Amanah Saham Bumiputera 2",
    fyEndMonth: 3,
    fyEndDay: 31,
    creditMonth: 4,
    creditDay: 1,
    maxLimitRm: 300_000,
    defaultDividendRate: 5.5,
  },
  {
    code: "ASB3_DIDIK",
    name: "Amanah Saham Bumiputera 3 Didik",
    fyEndMonth: 6,
    fyEndDay: 30,
    creditMonth: 7,
    creditDay: 1,
    maxLimitRm: null,
    defaultDividendRate: 5.5,
  },
  {
    code: "ASM",
    name: "Amanah Saham Malaysia",
    fyEndMonth: 3,
    fyEndDay: 31,
    creditMonth: 4,
    creditDay: 1,
    maxLimitRm: null,
    defaultDividendRate: 5.0,
  },
  {
    code: "ASM2_WAWASAN",
    name: "Amanah Saham Malaysia 2 - Wawasan",
    fyEndMonth: 8,
    fyEndDay: 31,
    creditMonth: 9,
    creditDay: 1,
    maxLimitRm: null,
    defaultDividendRate: 5.0,
  },
  {
    code: "ASM3",
    name: "Amanah Saham Malaysia 3",
    fyEndMonth: 9,
    fyEndDay: 30,
    creditMonth: 10,
    creditDay: 1,
    maxLimitRm: null,
    defaultDividendRate: 5.0,
  },
] as const;

export const FUND_MAP: Record<FundCode, FundPreset> = Object.fromEntries(
  FUND_CATALOG.map((fund) => [fund.code, fund]),
) as Record<FundCode, FundPreset>;

export function getFundPreset(code: FundCode): FundPreset {
  return FUND_MAP[code];
}
