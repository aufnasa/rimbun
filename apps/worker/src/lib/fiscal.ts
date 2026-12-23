/**
 * Returns today's date in Malaysia timezone (UTC+8) as ISO YYYY-MM-DD.
 */
export function getTodayIsoMY(now: Date = new Date()): string {
  const myTime = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return myTime.toISOString().slice(0, 10);
}

/**
 * Determines the current fiscal year ending year for a fund given today's date.
 * Example: for ASB2 (fyEndMonth=3, fyEndDay=31):
 * - On 2026-02-15 -> current FY ends 2026-03-31 -> returns 2026.
 * - On 2026-04-01 -> current FY ends 2027-03-31 -> returns 2027.
 */
export function getCurrentFyEndYear(
  fyEndMonth: number,
  fyEndDay: number,
  todayIso: string = getTodayIsoMY(),
): number {
  const [y, m, d] = todayIso.split("-").map(Number);
  if (m > fyEndMonth || (m === fyEndMonth && d > fyEndDay)) {
    return y + 1;
  }
  return y;
}

/**
 * Computes how many months a financing certificate (ASBF) is active within a given fiscal year.
 */
export function countActiveMonthsInFy(
  startDateIso: string,
  fyEndYear: number,
  fyEndMonth: number,
): number {
  let startY = fyEndYear;
  let startM = fyEndMonth - 11;
  while (startM <= 0) {
    startM += 12;
    startY -= 1;
  }

  const [sy, sm, sd] = startDateIso.split("-").map(Number);
  let active = 0;

  let cy = startY;
  let cm = startM;
  for (let i = 0; i < 12; i++) {
    if (sy < cy || (sy === cy && sm < cm) || (sy === cy && sm === cm && sd <= 1)) {
      active += 1;
    }
    cm += 1;
    if (cm > 12) {
      cm = 1;
      cy += 1;
    }
  }
  return active;
}

/** One lunar haul year is 354 days. */
export const HAUL_DAYS = 354;

/**
 * A holding completes its haul when at least one lunar year (354 days) has
 * passed since the date its funds were first recorded.
 */
export function isHaulCompleted(
  startDateIso: string,
  todayIso: string = getTodayIsoMY(),
): boolean {
  const [sy, sm, sd] = startDateIso.split("-").map(Number);
  const [ty, tm, td] = todayIso.split("-").map(Number);
  if (![sy, sm, sd, ty, tm, td].every(Number.isFinite)) return false;
  const start = Date.UTC(sy, sm - 1, sd);
  const today = Date.UTC(ty, tm - 1, td);
  return today - start >= HAUL_DAYS * 24 * 60 * 60 * 1000;
}
