import { describe, expect, it } from "vitest";
import {
  calculateBmbDividend,
  calculateCertificateDividend,
  CLASS_B_NET_FACTOR,
} from "../src/bmb.js";

describe("BMB dividend engine", () => {
  it("counts deposit on the 1st in the same month BMB, deposit on the 2nd in the next month", () => {
    const result = calculateBmbDividend({
      fyEndYear: 2026,
      fyEndMonth: 12,
      dividendRatePct: 6.0,
      zakatClass: "A",
      transactions: [
        { txnDate: "2026-03-01", txnType: "DEPOSIT", amountRm: 1000 },
        { txnDate: "2026-03-02", txnType: "DEPOSIT", amountRm: 1000 },
      ],
    });

    const march = result.months.find((m) => m.label === "2026-03");
    const april = result.months.find((m) => m.label === "2026-04");

    expect(march?.minBalance).toBe(1000);
    expect(april?.minBalance).toBe(2000);
  });

  it("immediately lowers current month BMB on withdrawal", () => {
    const result = calculateBmbDividend({
      fyEndYear: 2026,
      fyEndMonth: 12,
      dividendRatePct: 6.0,
      zakatClass: "A",
      transactions: [
        { txnDate: "2026-01-01", txnType: "OPENING_BALANCE", amountRm: 5000 },
        { txnDate: "2026-05-28", txnType: "WITHDRAWAL", amountRm: 500 },
      ],
    });

    const may = result.months.find((m) => m.label === "2026-05");
    expect(may?.minBalance).toBe(4500);
  });

  it("returns RM0.00 dividend when ending balance is below 1 unit (RM1.00)", () => {
    const result = calculateBmbDividend({
      fyEndYear: 2026,
      fyEndMonth: 12,
      dividendRatePct: 6.0,
      zakatClass: "A",
      transactions: [
        { txnDate: "2026-01-01", txnType: "OPENING_BALANCE", amountRm: 10000 },
        { txnDate: "2026-12-30", txnType: "WITHDRAWAL", amountRm: 10000 },
      ],
    });

    expect(result.endingBalance).toBe(0);
    expect(result.grossDividend).toBe(0);
    expect(result.netDividend).toBe(0);
  });

  it("applies 97.43% factor for Class B", () => {
    const classA = calculateBmbDividend({
      fyEndYear: 2026,
      fyEndMonth: 12,
      dividendRatePct: 6.0,
      zakatClass: "A",
      transactions: [
        { txnDate: "2025-12-31", txnType: "OPENING_BALANCE", amountRm: 10000 },
      ],
    });

    const classB = calculateBmbDividend({
      fyEndYear: 2026,
      fyEndMonth: 12,
      dividendRatePct: 6.0,
      zakatClass: "B",
      transactions: [
        { txnDate: "2025-12-31", txnType: "OPENING_BALANCE", amountRm: 10000 },
      ],
    });

    expect(classA.grossDividend).toBe(600);
    expect(classB.netDividend).toBeCloseTo(600 * CLASS_B_NET_FACTOR, 2);
  });

  it("supports non-calendar fiscal year windows (e.g. ASB2 ending March)", () => {
    const result = calculateBmbDividend({
      fyEndYear: 2026,
      fyEndMonth: 3,
      dividendRatePct: 5.5,
      zakatClass: "A",
      transactions: [],
    });

    expect(result.fyStartLabel).toBe("2025-04");
    expect(result.fyEndLabel).toBe("2026-03");
    expect(result.months).toHaveLength(12);
  });

  it("calculates ASBF financing certificate dividend", () => {
    const res = calculateCertificateDividend({
      certificateValueRm: 100_000,
      activeMonths: 12,
      dividendRatePct: 6.0,
      zakatClass: "A",
    });

    expect(res.grossDividend).toBe(6000);
    expect(res.netDividend).toBe(6000);
  });

  it("ignores future-dated transactions inside the current as-of month", () => {
    const result = calculateBmbDividend({
      fyEndYear: 2026,
      fyEndMonth: 12,
      dividendRatePct: 6.0,
      zakatClass: "A",
      asOfDate: "2026-06-15",
      transactions: [
        { txnDate: "2026-01-01", txnType: "OPENING_BALANCE", amountRm: 10000 },
        { txnDate: "2026-06-20", txnType: "WITHDRAWAL", amountRm: 4000 },
      ],
    });

    expect(result.months.find((m) => m.label === "2026-06")?.minBalance).toBe(10000);
    expect(result.months.find((m) => m.label === "2026-06")?.closingBalance).toBe(10000);
  });

  it("treats same-day day-1 deposit and withdrawal conservatively", () => {
    const result = calculateBmbDividend({
      fyEndYear: 2026,
      fyEndMonth: 12,
      dividendRatePct: 6.0,
      zakatClass: "A",
      transactions: [
        { txnDate: "2025-12-31", txnType: "OPENING_BALANCE", amountRm: 10000 },
        { txnDate: "2026-03-01", txnType: "DEPOSIT", amountRm: 500 },
        { txnDate: "2026-03-01", txnType: "WITHDRAWAL", amountRm: 800 },
      ],
    });

    const march = result.months.find((m) => m.label === "2026-03");
    expect(march?.minBalance).toBe(9200);
    expect(march?.closingBalance).toBe(9700);
  });
});
