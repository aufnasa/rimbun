import { IconAdjustments, IconChevronRight } from "@tabler/icons-react";
import { HoldingRow, PageNote, ScreenSpinner } from "../components";
import { useApp } from "../context";
import { fundCodeText, useI18n } from "../i18n";
import { formatRm } from "../../lib/format";
import type { ZakatSummaryResponse } from "../../lib/types";
import "./finance.css";

type ZakatItem = ZakatSummaryResponse["items"][number];
type ZakatItemStatus = "kira" | "belum" | "dikecualikan";

function itemStatus(item: ZakatItem): ZakatItemStatus {
  if (item.zakatClass !== "A" || item.excludedReason) return "dikecualikan";
  if (item.kind === "ASBF" || item.haulCompleted) return "kira";
  return "belum";
}

/**
 * Zakat preview per the FigCraft screen: up to two holdings that are already counted,
 * then the first holding still waiting for haul, then the first excluded holding.
 */
function buildPreview(items: ZakatItem[]): ZakatItem[] {
  const kira = items.filter((item) => itemStatus(item) === "kira").slice(0, 2);
  const belum = items.filter((item) => itemStatus(item) === "belum").slice(0, 1);
  const dikecualikan = items
    .filter((item) => itemStatus(item) === "dikecualikan")
    .slice(0, 1);
  return [...kira, ...belum, ...dikecualikan];
}

/** Trim trailing zeros: 2.5 -> "2.5", 2.577 -> "2.577". */
function formatRate(rate: number): string {
  return String(Number(rate.toFixed(3)));
}

function formatNisab(value: number): string {
  return formatRm(value, Number.isInteger(value) ? 0 : 2);
}

export function ZakatScreen() {
  const { zakat, navigate } = useApp();
  const { t } = useI18n();

  const preview = zakat ? buildPreview(zakat.items) : [];

  return (
    <div className="zk">
      <header className="fin-tab-head">
        <div className="fin-tab-head__row">
          <h1 className="page-title page-title--plain">{t("Zakat")}</h1>
          <button
            type="button"
            className="icon-button fin-tab-head__action"
            aria-label={t("Tetapan zakat")}
            onClick={() => navigate({ name: "zakat-settings" })}
          >
            <IconAdjustments size={24} stroke={1.5} aria-hidden="true" />
          </button>
        </div>
        <p className="page-subtitle">{t("Anggaran tahunan Kelas A")}</p>
      </header>

      {!zakat ? (
        <ScreenSpinner />
      ) : (
        <>
          <section className="zk-summary" aria-label={t("Ringkasan zakat")}>
            <div className="fin-eyebrow">
              <span className="fin-eyebrow__label">{t("Anggaran zakat tahunan")}</span>
              <span className="fin-eyebrow__end">
                <span className="status-pill">
                  <span className="status-pill__dot" aria-hidden="true" />
                  {zakat.summary.meetsNisab ? t("Cukup Nisab") : t("Bawah Nisab")}
                </span>
              </span>
            </div>
            <div className="fin-total">{formatRm(zakat.summary.totalZakatPayableRm)}</div>
            <p className="fin-meta">
              {t("Nisab {nisab} · Kadar {rate}% · Kaedah: {method}", {
                nisab: formatNisab(zakat.settings.nisabRm),
                rate: formatRate(zakat.settings.zakatRatePct),
                method:
                  zakat.settings.method === "MUSTAGHALLAT"
                    ? t("al-Mustaghallat (Dividen)")
                    : t("Simpanan / Harta"),
              })}
            </p>

            <div className="zk-split">
              <div className="zk-split__col zk-split__col--left">
                <div className="zk-split__label">{t("Tunai (Kelas A)")}</div>
                <div className="zk-split__value">
                  {formatRm(zakat.summary.cashZakatRm)}
                </div>
              </div>
              <div className="zk-split__divider" aria-hidden="true" />
              <div className="zk-split__col zk-split__col--right">
                <div className="zk-split__label">{t("ASBF (Hasil)")}</div>
                <div className="zk-split__value">{formatRm(zakat.summary.asbfZakatRm)}</div>
              </div>
            </div>
          </section>

          <div className="zk-body">
            <div className="rule rule--bleed zk-rule" />

            <div className="zk-holdings-head">
              <h2 className="section-heading">{t("Pegangan")}</h2>
              <button
                type="button"
                className="text-link"
                onClick={() => navigate({ name: "ledgers" })}
              >
                <span>{t("Lihat semua")}</span>
                <IconChevronRight size={20} stroke={1.5} aria-hidden="true" />
              </button>
            </div>

            {preview.length === 0 ? (
              <div className="zk-empty">{t("Belum ada pegangan untuk dikira.")}</div>
            ) : (
              <div className="holdings-list zk-holdings">
                {preview.map((item) => {
                  const status = itemStatus(item);
                  return (
                    <HoldingRow
                      key={`${item.kind}-${item.id}`}
                      code={item.kind === "ASBF" ? "ASBF" : fundCodeText(item.fundCode)}
                      name={item.kind === "ASBF" ? t("Sijil ASBF") : item.label}
                      balance={formatRm(item.balanceRm)}
                      pillLabel={
                        status === "kira"
                          ? t("Kira Zakat")
                          : status === "belum"
                            ? t("Belum Cukup Haul")
                            : t("Dikecualikan")
                      }
                      pillTone={
                        status === "kira" ? "mint" : status === "belum" ? "gold" : "muted"
                      }
                    />
                  );
                })}
              </div>
            )}

            <div className="zk-note">
              <PageNote
                line1={t("Zakat Kelas A tidak ditolak automatik.")}
                line2={t("Kelas B dikecualikan daripada kiraan.")}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
