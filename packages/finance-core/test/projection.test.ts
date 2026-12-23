import { describe, expect, it } from "vitest";
import { calculateProjection, projectionRowsToCsv } from "../src/projection.js";

describe("Projection engine (1-100 years)", () => {
  it("clamps projection horizon to 1..100 years", () => {
    const low = calculateProjection({
      initialBalanceRm: 1000,
      monthlyContributionRm: 100,
      contributeOnFirstDay: true,
      annualDividendRatePct: 6,
      years: 0,
      zakatClass: "A",
      reinvestDividend: true,
    });
    const high = calculateProjection({
      initialBalanceRm: 1000,
      monthlyContributionRm: 100,
      contributeOnFirstDay: true,
      annualDividendRatePct: 6,
      years: 150,
      zakatClass: "A",
      reinvestDividend: true,
    });

    expect(low.years).toBe(1);
    expect(low.rows).toHaveLength(1);
    expect(high.years).toBe(100);
    expect(high.rows).toHaveLength(100);
  });

  it("generates CSV output with header and year rows", () => {
    const res = calculateProjection({
      initialBalanceRm: 1000,
      monthlyContributionRm: 500,
      contributeOnFirstDay: true,
      annualDividendRatePct: 6,
      years: 2,
      zakatClass: "A",
      reinvestDividend: true,
    });
    const csv = projectionRowsToCsv(res.rows);
    expect(csv.split("\n")).toHaveLength(3);
    expect(csv).toContain("Tahun,Baki Mula (RM)");
  });
});
