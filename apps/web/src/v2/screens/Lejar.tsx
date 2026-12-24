import { useMemo, useState } from "react";
import { IconPlus } from "@tabler/icons-react";
import { HoldingRow, ProfileChips } from "../components";
import { useApp } from "../context";
import { useI18n, fundCodeText } from "../i18n";
import { formatRm } from "../../lib/format";

import "./ledger.css";
export function LejarScreen() {
  const { profiles, sharedProfiles, navigate } = useApp();
  const { t } = useI18n();
  const [scope, setScope] = useState("ALL_OWNED");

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
  const isSharedScope = visibleProfiles.some((profile) => profile.permission === "VIEW_ONLY");

  const rows = visibleProfiles.flatMap((profile) =>
    profile.ledgers.map((ledger) => ({ ledger, profileName: profile.name })),
  );
  const totalCash = rows.reduce((sum, row) => sum + row.ledger.currentBalanceRm, 0);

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
        <div className="lejar-chips">
          <ProfileChips options={chips} value={activeScope} onChange={setScope} />
        </div>
      </div>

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
