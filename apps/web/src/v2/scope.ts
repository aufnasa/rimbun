import { calculateAnnualZakat } from "@rimbun/finance-core";
import type { ProfileData, ZakatSummaryResponse } from "../lib/types";

/** Scope id for the combined view of every profile the user can access. */
export const ALL_PROFILES_SCOPE = "ALL_OWNED";

/** First name, used as the profile label throughout the switcher. */
export function profileFirstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

/** Single initial used by profile avatars (Ahmad → A, Aisyah → A, Umar → U). */
export function profileInitial(name: string): string {
  return profileFirstName(name).charAt(0).toUpperCase() || "?";
}

export function totalLedgerCount(profiles: ProfileData[]): number {
  return profiles.reduce((count, profile) => count + profile.ledgers.length, 0);
}

/**
 * Resolve a stored scope id against the currently accessible profiles.
 * "ALL_OWNED" means every profile the user can see (owned and shared), which
 * is what the switcher labels "Semua profil".
 */
export function resolveActiveScope(scope: string, allProfiles: ProfileData[]): string {
  if (scope === ALL_PROFILES_SCOPE) return ALL_PROFILES_SCOPE;
  return allProfiles.some((profile) => profile.id === scope) ? scope : ALL_PROFILES_SCOPE;
}

export function visibleProfilesForScope(
  activeScope: string,
  profiles: ProfileData[],
  sharedProfiles: ProfileData[],
): ProfileData[] {
  const allProfiles = [...profiles, ...sharedProfiles];
  return activeScope === ALL_PROFILES_SCOPE
    ? allProfiles
    : allProfiles.filter((profile) => profile.id === activeScope);
}

/**
 * The Zakat API returns the combined summary plus items for every profile the
 * user can access. For a single profile, recompute the same finance-core
 * calculation from that profile's items so every screen follows the switcher.
 * Class A dividends are already gross in both fields, so the item values are
 * directly the holdings the summary was calculated from.
 */
export function zakatForScope(
  zakat: ZakatSummaryResponse | null,
  activeScope: string,
): ZakatSummaryResponse | null {
  if (!zakat) return null;
  if (activeScope === ALL_PROFILES_SCOPE) return zakat;

  const items = zakat.items.filter((item) => item.profileId === activeScope);
  const summary = calculateAnnualZakat({
    holdings: items.map((item) =>
      item.kind === "CASH"
        ? {
            kind: "CASH" as const,
            zakatClass: item.zakatClass,
            principalBalanceRm: item.balanceRm,
            annualDividendRm: item.estimatedDividendRm,
            haulCompleted: item.haulCompleted,
          }
        : {
            kind: "ASBF" as const,
            zakatClass: item.zakatClass,
            annualDividendRm: item.estimatedDividendRm,
          },
    ),
    nisabRm: zakat.settings.nisabRm,
    zakatRatePct: zakat.settings.zakatRatePct,
    method: zakat.settings.method,
  });

  return { settings: zakat.settings, summary, items };
}
