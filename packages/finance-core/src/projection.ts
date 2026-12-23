import type { ZakatClass } from "./funds.js";
import { CLASS_B_NET_FACTOR } from "./bmb.js";

export interface ProjectionInput {
  initialBalanceRm: number;
  monthlyContributionRm: number;
  contributeOnFirstDay: boolean;
  annualDividendRatePct: number;
  years: number; // 1–100
  zakatClass: ZakatClass;
  reinvestDividend: boolean;
}

export interface ProjectionYearRow {
  year: number;
  startingBalanceRm: number;
  yearlyContributionRm: number;
  cumulativeContributionRm: number;
  yearDividendRm: number;
  cumulativeDividendRm: number;
  endingBalanceRm: number;
}

export interface ProjectionResult {
  years: number;
  rows: ProjectionYearRow[];
  finalBalanceRm: number;
  totalContributedRm: number;
  totalDividendRm: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Projects fixed-price fund growth over 1 to 100 years using monthly BMB logic.
 * Note: Class A zakat is intentionally NOT deducted from projection curves.
 */
export function calculateProjection(input: ProjectionInput): ProjectionResult {
  const clampedYears = Math.max(1, Math.min(100, Math.floor(input.years)));
  const effectiveRatePct =
    input.zakatClass === "B"
      ? input.annualDividendRatePct * CLASS_B_NET_FACTOR
      : input.annualDividendRatePct;

  let balance = input.initialBalanceRm;
  let cumulativeContribution = input.initialBalanceRm;
  let cumulativeDividend = 0;

  const rows: ProjectionYearRow[] = [];

  for (let year = 1; year <= clampedYears; year++) {
    const startingBalance = balance;
    let sumBmb = 0;

    for (let month = 1; month <= 12; month++) {
      if (input.contributeOnFirstDay) {
        balance += input.monthlyContributionRm;
        sumBmb += balance;
      } else {
        // Contributed after 1st: only counts in next month's BMB.
        sumBmb += balance;
        balance += input.monthlyContributionRm;
      }
    }

    const yearlyContribution = input.monthlyContributionRm * 12;
    cumulativeContribution += yearlyContribution;

    const avgBmb = sumBmb / 12;
    const yearDividend = balance < 1 ? 0 : round2(avgBmb * (effectiveRatePct / 100));
    cumulativeDividend += yearDividend;

    if (input.reinvestDividend) {
      balance += yearDividend;
    }

    rows.push({
      year,
      startingBalanceRm: round2(startingBalance),
      yearlyContributionRm: round2(yearlyContribution),
      cumulativeContributionRm: round2(cumulativeContribution),
      yearDividendRm: round2(yearDividend),
      cumulativeDividendRm: round2(cumulativeDividend),
      endingBalanceRm: round2(balance),
    });
  }

  return {
    years: clampedYears,
    rows,
    finalBalanceRm: round2(balance),
    totalContributedRm: round2(cumulativeContribution),
    totalDividendRm: round2(cumulativeDividend),
  };
}

export function projectionRowsToCsv(rows: ProjectionYearRow[]): string {
  const header = [
    "Tahun",
    "Baki Mula (RM)",
    "Caruman Tahunan (RM)",
    "Modal Terkumpul (RM)",
    "Dividen Tahun (RM)",
    "Dividen Terkumpul (RM)",
    "Baki Akhir (RM)",
  ].join(",");

  const lines = rows.map((r) =>
    [
      r.year,
      r.startingBalanceRm.toFixed(2),
      r.yearlyContributionRm.toFixed(2),
      r.cumulativeContributionRm.toFixed(2),
      r.yearDividendRm.toFixed(2),
      r.cumulativeDividendRm.toFixed(2),
      r.endingBalanceRm.toFixed(2),
    ].join(","),
  );

  return [header, ...lines].join("\n");
}
