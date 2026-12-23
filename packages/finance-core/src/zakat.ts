import type { ZakatClass } from "./funds.js";

export type ZakatMethod = "HARTA" | "MUSTAGHALLAT";

export interface ZakatCashHolding {
  kind: "CASH";
  zakatClass: ZakatClass;
  principalBalanceRm: number;
  annualDividendRm: number;
  haulCompleted: boolean;
}

export interface ZakatFinancingHolding {
  kind: "ASBF";
  zakatClass: ZakatClass;
  annualDividendRm: number;
  arrearsRm?: number;
}

export type ZakatHolding = ZakatCashHolding | ZakatFinancingHolding;

export interface ZakatCalculationInput {
  holdings: ZakatHolding[];
  nisabRm: number;      // e.g. 38748 (LZS Jul–Dec 2026 default)
  zakatRatePct: number; // e.g. 2.50 (Hijri) or 2.577 (Masihi)
  method: ZakatMethod;
}

export interface ZakatCalculationResult {
  eligibleCashBaseRm: number;
  cashZakatRm: number;
  asbfZakatRm: number;
  totalZakatPayableRm: number;
  meetsNisab: boolean;
  excludedClassBCount: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Calculates annual Zakat strictly for Class A holdings.
 * Class B holdings are excluded because zakat on dividend is auto-deducted.
 */
export function calculateAnnualZakat(input: ZakatCalculationInput): ZakatCalculationResult {
  const { holdings, nisabRm, zakatRatePct, method } = input;
  const rate = zakatRatePct / 100;

  let excludedClassBCount = 0;
  let eligibleCashBaseRm = 0;
  let cashDividendRm = 0;
  let asbfDividendNetRm = 0;

  for (const holding of holdings) {
    if (holding.zakatClass === "B") {
      excludedClassBCount += 1;
      continue;
    }

    if (holding.kind === "CASH") {
      if (holding.haulCompleted) {
        eligibleCashBaseRm += holding.principalBalanceRm + holding.annualDividendRm;
      }
      cashDividendRm += holding.annualDividendRm;
    } else {
      const net = Math.max(0, holding.annualDividendRm - (holding.arrearsRm ?? 0));
      asbfDividendNetRm += net;
    }
  }

  eligibleCashBaseRm = round2(eligibleCashBaseRm);
  const meetsNisab = eligibleCashBaseRm >= nisabRm;

  let cashZakatRm = 0;
  if (method === "HARTA") {
    cashZakatRm = meetsNisab ? round2(eligibleCashBaseRm * rate) : 0;
  } else {
    // al-Mustaghallat: 2.5% (or configured rate) on annual dividend yield.
    cashZakatRm = round2(cashDividendRm * rate);
  }

  // ASBF financing: zakat on dividend yield only (principal belongs to bank).
  // Uses the configured zakat rate (default 2.5%).
  const asbfZakatRm = round2(asbfDividendNetRm * rate);

  return {
    eligibleCashBaseRm,
    cashZakatRm,
    asbfZakatRm,
    totalZakatPayableRm: round2(cashZakatRm + asbfZakatRm),
    meetsNisab,
    excludedClassBCount,
  };
}
