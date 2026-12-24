import { useMemo, useState } from "react";
import {
  IconBook2,
  IconChevronRight,
  IconEye,
  IconEyeOff,
  IconScan,
  IconTrendingUp,
} from "@tabler/icons-react";
import { useApp } from "../context";
import { useI18n, formatLongDate, greetingForNow, fundCodeText } from "../i18n";
import { HoldingRow, ProfileChips } from "../components";
import { formatRm } from "../../lib/format";
import type { LedgerSummary } from "../../lib/types";

import "./ledger.css";
export function HomeScreen() {
  const { user, profiles, sharedProfiles, zakat, navigate, scope, setScope } = useApp();
  const { t, lang } = useI18n();
  const [hideAmounts, setHideAmounts] = useState(false);

  const allProfiles = useMemo(
    () => [...profiles, ...sharedProfiles],
    [profiles, sharedProfiles],
  );

  const activeScope =
    scope === "ALL_OWNED" || allProfiles.some((profile) => profile.id === scope)
      ? scope
      : "ALL_OWNED";
  const visibleProfiles =
    activeScope === "ALL_OWNED"
      ? profiles
      : allProfiles.filter((profile) => profile.id === activeScope);
  const isSharedScope =
    activeScope !== "ALL_OWNED" &&
    visibleProfiles.some((profile) => profile.permission === "VIEW_ONLY");

  const totalCash = visibleProfiles.reduce((sum, profile) => sum + profile.totalCashBalanceRm, 0);
  const totalCert = visibleProfiles.reduce((sum, profile) => sum + profile.totalCertValueRm, 0);
  const totalDividend = visibleProfiles.reduce(
    (sum, profile) => sum + profile.estimatedDividendRm,
    0,
  );

  const holdings = useMemo(() => {
    const rows: Array<{ ledger: LedgerSummary; profileName: string }> = [];
    for (const profile of visibleProfiles) {
      for (const ledger of profile.ledgers) {
        rows.push({ ledger, profileName: profile.name });
      }
    }
    return rows.sort((a, b) => b.ledger.currentBalanceRm - a.ledger.currentBalanceRm);
  }, [visibleProfiles]);

  const shortName = (name: string) => name.trim().split(/\s+/)[0] || name;
  const chips = [
    { id: "ALL_OWNED", label: t("Semua") },
    ...profiles.map((profile) => ({ id: profile.id, label: shortName(profile.name) })),
    ...sharedProfiles.map((profile) => ({
      id: profile.id,
      label: shortName(profile.name),
      shared: true,
    })),
  ];

  const money = (value: number, digits = 2) =>
    hideAmounts ? `RM${"•".repeat(6)}` : formatRm(value, digits);

  const firstName = user.displayName.trim().split(/\s+/)[0] || user.displayName;
  const ownedLedgerCount = profiles.reduce((count, profile) => count + profile.ledgers.length, 0);

  return (
    <>
      <div className="home-lead">
        <h1 className="home-greeting">
          {greetingForNow(lang)}, {firstName}
        </h1>
        <p className="home-date">{formatLongDate(new Date(), lang)}</p>
        <div className="home-chips">
          <ProfileChips options={chips} value={activeScope} onChange={setScope} />
        </div>
      </div>

      <div className="rule" />

      <section className="home-summary">
        <div className="home-summary__label-row">
          <span className="section-label">{t("Jumlah Nilai Pelaburan")}</span>
          <button
            type="button"
            className="home-eyes"
            aria-label={hideAmounts ? t("Tunjukkan jumlah") : t("Sembunyikan jumlah")}
            aria-pressed={hideAmounts}
            onClick={() => setHideAmounts((value) => !value)}
          >
            {hideAmounts ? (
              <IconEyeOff size={16} stroke={1.7} aria-hidden="true" />
            ) : (
              <IconEye size={16} stroke={1.7} aria-hidden="true" />
            )}
          </button>
        </div>
        <div className="home-total">{money(totalCash)}</div>
        <div className="home-dividend">
          <IconTrendingUp size={14} stroke={1.9} aria-hidden="true" />
          <span>
            {t("Ang. Dividen")} +{money(totalDividend)}
          </span>
        </div>
        <div className="home-stats">
          <div className="home-stat">
            <div className="home-stat__label">{t("Sijil ASBF")}</div>
            <div className="home-stat__value">{money(totalCert)}</div>
          </div>
          <div className="home-stats__divider" aria-hidden="true" />
          <div className="home-stat home-stat--second">
            <div className="home-stat__label">{t("Zakat Kelas A")}</div>
            <div className="home-stat__value">
              {activeScope === "ALL_OWNED"
                ? money(zakat?.summary.totalZakatPayableRm ?? 0)
                : "—"}
            </div>
          </div>
        </div>
      </section>

      <div className="rule" />

      <div className="home-actions">
        {!isSharedScope && ownedLedgerCount > 0 && (
          <button
            type="button"
            className="btn btn--gold"
            onClick={() => navigate({ name: "record-new", startScan: true })}
          >
            <IconScan size={18} stroke={1.7} aria-hidden="true" />
            {t("Imbas resit")}
          </button>
        )}
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => navigate({ name: "ledgers" })}
        >
          <IconBook2 size={18} stroke={1.7} aria-hidden="true" />
          {isSharedScope ? t("Lihat lejar") : t("Urus lejar")}
        </button>
      </div>

      <section className="holdings-section">
        <div className="holdings-section__head">
          <h2 className="section-heading">{t("Pegangan dana")}</h2>
          <button
            type="button"
            className="text-link"
            onClick={() => navigate({ name: "ledgers" })}
          >
            <span>{t("Lihat semua")}</span>
            <IconChevronRight size={20} stroke={1.5} aria-hidden="true" />
          </button>
        </div>
        <div className="holdings-list">
          {holdings.length === 0 ? (
            <div className="empty-state">
              {t("Belum ada lejar dana ditambah.")}
            </div>
          ) : (
            holdings.slice(0, 3).map(({ ledger }) => (
              <HoldingRow
                key={ledger.id}
                code={fundCodeText(ledger.fundCode)}
                name={ledger.fundName}
                pillLabel={t("Kelas {kelas}", { kelas: ledger.zakatClass })}
                pillTone={ledger.zakatClass === "B" ? "mint" : "gold"}
                balance={money(ledger.currentBalanceRm)}
                growth={`+${money(ledger.estimatedNetDividendRm)}`}
                onClick={() => navigate({ name: "ledger", ledgerId: ledger.id })}
                ariaLabel={`${fundCodeText(ledger.fundCode)} — ${ledger.fundName}`}
              />
            ))
          )}
        </div>
      </section>
    </>
  );
}
