import { IconPlus } from "@tabler/icons-react";
import { HoldingRow } from "../components";
import { useApp } from "../context";
import { useI18n, fundCodeText } from "../i18n";
import { formatRm } from "../../lib/format";

import "./ledger.css";
export function LejarScreen() {
  const { navigate, activeScope, visibleProfiles } = useApp();
  const { t } = useI18n();
  const isSharedScope =
    activeScope !== "ALL_OWNED" &&
    visibleProfiles.some((profile) => profile.permission === "VIEW_ONLY");

  const rows = visibleProfiles.flatMap((profile) =>
    profile.ledgers.map((ledger) => ({ ledger, profileName: profile.name })),
  );
  const totalCash = rows.reduce((sum, row) => sum + row.ledger.currentBalanceRm, 0);

  return (
    <>
      <div className="lejar-head">
        <div className="lejar-head__row">
          <div className="lejar-head__left">
            <h1 className="page-title page-title--plain">{t("Lejar")}</h1>
            <p className="lejar-head__summary">
              {t("{count} dana", { count: rows.length })} · {formatRm(totalCash)}
            </p>
          </div>
          {!isSharedScope && (
            <button
              type="button"
              className="btn btn--gold lejar-head__add"
              onClick={() =>
                navigate({
                  name: "ledger-new",
                  profileId: activeScope === "ALL_OWNED" ? undefined : activeScope,
                })
              }
            >
              <IconPlus size={18} stroke={1.9} aria-hidden="true" />
              {t("Tambah")}
            </button>
          )}
        </div>
      </div>

      <div className="rule lejar-rule" />

      <section className="lejar-list-section">
        <h2 className="section-heading lejar-list-section__title">
          {t("Dana harga tetap")}
        </h2>
        <div className="lejar-list">
          {rows.length === 0 ? (
            <div className="empty-state">{t("Tiada lejar lagi pada profil ini.")}</div>
          ) : (
            rows.map(({ ledger }) => (
              <HoldingRow
                key={ledger.id}
                code={fundCodeText(ledger.fundCode)}
                name={ledger.fundName}
                pillLabel={t("Kelas {kelas}", { kelas: ledger.zakatClass })}
                pillTone={ledger.zakatClass === "B" ? "mint" : "gold"}
                balance={formatRm(ledger.currentBalanceRm)}
                growth={`+${formatRm(ledger.estimatedNetDividendRm)}`}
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
