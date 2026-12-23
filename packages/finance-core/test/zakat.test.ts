import { describe, expect, it } from "vitest";
import { calculateAnnualZakat } from "../src/zakat.js";

describe("Zakat calculator (Class A only)", () => {
  it("excludes Class B holdings from zakat payable", () => {
    const result = calculateAnnualZakat({
      nisabRm: 38_748,
      zakatRatePct: 2.5,
      method: "HARTA",
      holdings: [
        {
          kind: "CASH",
          zakatClass: "B",
          principalBalanceRm: 100_000,
          annualDividendRm: 6_000,
          haulCompleted: true,
        },
      ],
    });

    expect(result.excludedClassBCount).toBe(1);
    expect(result.totalZakatPayableRm).toBe(0);
  });

  it("computes HARTA zakat when Class A base meets Nisab and haul", () => {
    const result = calculateAnnualZakat({
      nisabRm: 38_748,
      zakatRatePct: 2.5,
      method: "HARTA",
      holdings: [
        {
          kind: "CASH",
          zakatClass: "A",
          principalBalanceRm: 50_000,
          annualDividendRm: 3_000,
          haulCompleted: true,
        },
      ],
    });

    expect(result.meetsNisab).toBe(true);
    expect(result.cashZakatRm).toBe(1325);
  });

  it("computes ASBF zakat on dividend yield only", () => {
    const result = calculateAnnualZakat({
      nisabRm: 38_748,
      zakatRatePct: 2.5,
      method: "HARTA",
      holdings: [
        {
          kind: "ASBF",
          zakatClass: "A",
          annualDividendRm: 6_000,
          arrearsRm: 1_000,
        },
      ],
    });

    expect(result.asbfZakatRm).toBe(125);
    expect(result.totalZakatPayableRm).toBe(125);
  });

  it("uses the configured zakat rate for ASBF dividends", () => {
    const result = calculateAnnualZakat({
      nisabRm: 38_748,
      zakatRatePct: 2.577,
      method: "HARTA",
      holdings: [
        {
          kind: "ASBF",
          zakatClass: "A",
          annualDividendRm: 6_000,
        },
      ],
    });

    expect(result.asbfZakatRm).toBe(154.62);
  });
});
