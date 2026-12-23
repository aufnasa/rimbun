import type { ZakatClass } from "./funds.js";

export type TxnType =
  | "DEPOSIT"
  | "WITHDRAWAL"
  | "ZAKAT_PAYMENT"
  | "DIVIDEND_REINVEST"
  | "OPENING_BALANCE";

export interface LedgerTransaction {
  txnDate: string; // ISO YYYY-MM-DD
  txnType: TxnType;
  amountRm: number;
}

export interface MonthlyBmbRow {
  year: number;
  month: number; // 1–12
  label: string; // e.g. "2026-01"
  openingBalance: number;
  closingBalance: number;
  minBalance: number; // BMB
  isProjected: boolean;
}

export type FutureProjectionMode = "CONSERVATIVE" | "CONSISTENT";

export interface BmbCalculationInput {
  transactions: LedgerTransaction[];
  fyEndYear: number;
  fyEndMonth: number; // 1–12
  dividendRatePct: number; // e.g. 6.0 for 6.00 sen / %
  zakatClass: ZakatClass;
  asOfDate?: string; // ISO YYYY-MM-DD for YTD + projected months
  futureMode?: FutureProjectionMode;
  monthlyTargetRm?: number;
}

export interface BmbCalculationResult {
  fyStartLabel: string;
  fyEndLabel: string;
  months: MonthlyBmbRow[];
  averageBmb: number;
  endingBalance: number;
  grossDividend: number;
  netDividend: number; // equals grossDividend for Class A; * 0.9743 for Class B
  zakatDeductedAutomatically: number;
}

export const CLASS_B_ZAKAT_DEDUCTION_RATE = 0.0257;
export const CLASS_B_NET_FACTOR = 1 - CLASS_B_ZAKAT_DEDUCTION_RATE; // 0.9743

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function signedDelta(txn: LedgerTransaction): number {
  switch (txn.txnType) {
    case "DEPOSIT":
    case "OPENING_BALANCE":
    case "DIVIDEND_REINVEST":
      return txn.amountRm;
    case "WITHDRAWAL":
    case "ZAKAT_PAYMENT":
      return -txn.amountRm;
  }
}

function parseIsoDate(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split("-").map(Number);
  return { year: y, month: m, day: d };
}

/**
 * Generates the 12 fiscal-year months ending at (fyEndYear, fyEndMonth).
 */
export function buildFiscalYearMonths(
  fyEndYear: number,
  fyEndMonth: number,
): Array<{ year: number; month: number; label: string }> {
  const result: Array<{ year: number; month: number; label: string }> = [];
  let y = fyEndYear;
  let m = fyEndMonth - 11;
  while (m <= 0) {
    m += 12;
    y -= 1;
  }
  for (let i = 0; i < 12; i++) {
    result.push({ year: y, month: m, label: `${y}-${pad2(m)}` });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return result;
}

/**
 * Computes 12-month Average Monthly Minimum Balance (BMB) and dividend estimate.
 *
 * Rules:
 * - Deposits on the 1st of a month (kept through month-end) raise that month's BMB immediately.
 * - Deposits from the 2nd onward only raise BMB starting the next month.
 * - Withdrawals / Zakat payments on any day immediately lower balance and current month's BMB.
 * - If ending balance on the last day of the FY is < RM1.00 (1 unit), dividend is RM0.00.
 * - Class B applies 2.57% auto-zakat deduction on dividend (factor 0.9743).
 */
export function calculateBmbDividend(input: BmbCalculationInput): BmbCalculationResult {
  const {
    transactions,
    fyEndYear,
    fyEndMonth,
    dividendRatePct,
    zakatClass,
    asOfDate,
    futureMode = "CONSERVATIVE",
    monthlyTargetRm = 0,
  } = input;

  const fyMonths = buildFiscalYearMonths(fyEndYear, fyEndMonth);
  const firstMonthLabel = fyMonths[0].label;

  const sorted = [...transactions].sort((a, b) => a.txnDate.localeCompare(b.txnDate));

  // Compute balance prior to the start of the fiscal year.
  let runningBalance = 0;
  for (const txn of sorted) {
    const label = txn.txnDate.slice(0, 7);
    if (label < firstMonthLabel) {
      runningBalance += signedDelta(txn);
    }
  }

  const asOfLabel = asOfDate ? asOfDate.slice(0, 7) : null;
  const rows: MonthlyBmbRow[] = [];

  for (const fm of fyMonths) {
    const isFutureMonth = asOfLabel !== null && fm.label > asOfLabel;
    const openingBalance = round2(runningBalance);

    if (isFutureMonth) {
      const projectedDelta = futureMode === "CONSISTENT" ? monthlyTargetRm : 0;
      // Conservative or Consistent deposits assumed on 1st of future month.
      const minBalance = round2(Math.max(0, runningBalance + (futureMode === "CONSISTENT" ? projectedDelta : 0)));
      runningBalance += projectedDelta;
      const closingBalance = round2(Math.max(0, runningBalance));
      rows.push({
        year: fm.year,
        month: fm.month,
        label: fm.label,
        openingBalance,
        closingBalance,
        minBalance,
        isProjected: true,
      });
      continue;
    }

    // Future-dated transactions inside the current (as-of) month are not actual yet.
    const monthTxns = sorted.filter(
      (t) =>
        t.txnDate.slice(0, 7) === fm.label &&
        !(asOfDate && fm.label === asOfLabel && t.txnDate > asOfDate),
    );

    // Apply all day-1 transactions before recording the starting BMB floor.
    let minBalance = runningBalance;
    const day1Txns = monthTxns.filter((t) => parseIsoDate(t.txnDate).day === 1);
    const afterDay1Txns = monthTxns.filter((t) => parseIsoDate(t.txnDate).day > 1);

    if (day1Txns.length > 0) {
      const startingBalance = runningBalance;
      let day1Deposits = 0;
      let day1Withdrawals = 0;
      for (const txn of day1Txns) {
        const delta = signedDelta(txn);
        if (delta >= 0) day1Deposits += delta;
        else day1Withdrawals += -delta;
      }
      runningBalance = startingBalance + day1Deposits - day1Withdrawals;
      // Pure day-1 deposits raise the starting BMB floor. Any day-1 withdrawal is
      // treated conservatively: the withdrawal may land before the deposit, so the
      // floor can drop as low as (starting balance - day-1 withdrawals).
      minBalance =
        day1Withdrawals === 0
          ? runningBalance
          : Math.min(startingBalance - day1Withdrawals, runningBalance);
    }

    // Track balance after every subsequent day's transactions (days 2–31).
    for (const txn of afterDay1Txns) {
      runningBalance += signedDelta(txn);
      if (runningBalance < minBalance) {
        minBalance = runningBalance;
      }
    }

    const closingBalance = round2(Math.max(0, runningBalance));
    minBalance = round2(Math.max(0, minBalance));

    rows.push({
      year: fm.year,
      month: fm.month,
      label: fm.label,
      openingBalance,
      closingBalance,
      minBalance,
      isProjected: false,
    });
  }

  const totalBmb = rows.reduce((sum, r) => sum + r.minBalance, 0);
  const averageBmb = round2(totalBmb / 12);
  const endingBalance = rows[rows.length - 1]?.closingBalance ?? 0;

  // Minimum 1 unit (RM1.00) required on the last day of the FY.
  const grossDividend =
    endingBalance < 1 ? 0 : round2(averageBmb * (dividendRatePct / 100));

  const netDividend =
    zakatClass === "B"
      ? round2(grossDividend * CLASS_B_NET_FACTOR)
      : grossDividend;

  const zakatDeductedAutomatically = round2(grossDividend - netDividend);

  return {
    fyStartLabel: fyMonths[0].label,
    fyEndLabel: fyMonths[11].label,
    months: rows,
    averageBmb,
    endingBalance,
    grossDividend,
    netDividend,
    zakatDeductedAutomatically,
  };
}

/**
 * Simple dividend estimate for an ASBF / financing certificate.
 */
export function calculateCertificateDividend(input: {
  certificateValueRm: number;
  activeMonths: number; // 0–12
  dividendRatePct: number;
  zakatClass: ZakatClass;
}): { grossDividend: number; netDividend: number } {
  const months = Math.max(0, Math.min(12, input.activeMonths));
  const avgValue = (input.certificateValueRm * months) / 12;
  const grossDividend = round2(avgValue * (input.dividendRatePct / 100));
  const netDividend =
    input.zakatClass === "B"
      ? round2(grossDividend * CLASS_B_NET_FACTOR)
      : grossDividend;
  return { grossDividend, netDividend };
}
