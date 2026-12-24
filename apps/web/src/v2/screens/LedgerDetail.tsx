import { useEffect, useMemo, useState } from "react";
import {
  IconAdjustments,
  IconCheck,
  IconChevronDown,
  IconMinus,
  IconPlus,
  IconScale,
  IconShieldCheck,
  IconSparkles,
  IconTrash,
  IconWallet,
} from "@tabler/icons-react";
import { api } from "../../lib/api";
import {
  formatRm,
  isPositiveTxn,
  todayIso,
} from "../../lib/format";
import type {
  LedgerDetailResponse,
  LedgerTransactionRow,
} from "../../lib/types";
import type { TxnType } from "@rimbun/finance-core";
import {
  ConfirmSheet,
  DateField,
  MoneyField,
  ScreenHeader,
  ScreenSpinner,
  Sheet,
  TextField,
  type PickerOption,
} from "../components";
import { useApp } from "../context";
import { formatShortDateCompact, fundCodeText, useI18n } from "../i18n";

import "./ledger.css";
function shortTxnLabel(type: TxnType, t: (key: string) => string): string {
  switch (type) {
    case "DEPOSIT":
      return t("Caruman");
    case "WITHDRAWAL":
      return t("Pengeluaran");
    case "ZAKAT_PAYMENT":
      return t("Zakat");
    case "DIVIDEND_REINVEST":
      return t("Dividen");
    case "OPENING_BALANCE":
      return t("Baki Awal");
  }
}

function TxnIcon({ type }: { type: TxnType }) {
  if (type === "DEPOSIT") return <IconPlus size={18} stroke={1.8} aria-hidden="true" />;
  if (type === "WITHDRAWAL") return <IconMinus size={18} stroke={1.8} aria-hidden="true" />;
  if (type === "ZAKAT_PAYMENT") return <IconScale size={18} stroke={1.6} aria-hidden="true" />;
  if (type === "DIVIDEND_REINVEST") return <IconSparkles size={18} stroke={1.6} aria-hidden="true" />;
  return <IconWallet size={18} stroke={1.6} aria-hidden="true" />;
}

export function LedgerDetailScreen({ ledgerId }: { ledgerId: string }) {
  const { profiles, sharedProfiles, navigate, back, toast, refresh } = useApp();
  const { t, lang } = useI18n();

  const ledgerMeta = useMemo(() => {
    for (const profile of [...profiles, ...sharedProfiles]) {
      const found = profile.ledgers.find((ledger) => ledger.id === ledgerId);
      if (found) return found;
    }
    return null;
  }, [profiles, sharedProfiles, ledgerId]);

  const [detail, setDetail] = useState<LedgerDetailResponse | null>(null);
  const [fyEndYear, setFyEndYear] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fyOpen, setFyOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [certDelete, setCertDelete] = useState<{ id: string; label: string } | null>(null);
  const [certValue, setCertValue] = useState("100000");
  const [certLabel, setCertLabel] = useState(t("Sijil ASBF 1"));
  const [certStart, setCertStart] = useState(todayIso());
  const [certError, setCertError] = useState("");
  const [certSaving, setCertSaving] = useState(false);

  const load = async (year?: number) => {
    try {
      setError("");
      const res = await api.getLedgerTransactions(ledgerId, {
        fyEndYear: year ?? fyEndYear,
        // A monthly target opts the ledger into the consistent future-month
        // projection (the behaviour described by the form helper text).
        futureMode:
          (ledgerMeta?.monthlyTargetRm ?? 0) > 0
            ? "CONSISTENT"
            : "CONSERVATIVE",
      });
      setDetail(res);
      if (fyEndYear === undefined) setFyEndYear(res.fyEndYear);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Gagal memuatkan lejar."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ledgerId]);

  const openLedgerForm = () => navigate({ name: "ledger-edit", ledgerId });
  const openRecord = () => navigate({ name: "record-new", ledgerId });
  const openEditTxn = (txn: LedgerTransactionRow) => {
    if (!detail) return;
    navigate({
      name: "record-edit",
      ledgerId,
      txn,
      ledgerLabel: fundCodeText(detail.ledger.fundCode),
      txnDateLabel: formatShortDateCompact(txn.txnDate, lang),
    });
  };

  if (loading) {
    return (
      <div className="ledger-loading">
        <ScreenSpinner label={t("Memuatkan pecahan BMB...")} />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <>
        <ScreenHeader
          title={ledgerMeta ? fundCodeText(ledgerMeta.fundCode) : t("Lejar")}
          subtitle={ledgerMeta?.fundName}
          onBack={back}
        />
        <div className="ledger-loading">
          <p style={{ color: "#b42318", fontSize: 13 }}>{error || t("Lejar tidak dijumpai.")}</p>
        </div>
      </>
    );
  }

  const { ledger, bmb, transactions } = detail;
  const isOwner = ledger.permission === "OWNER";
  const certificates = [...profiles, ...sharedProfiles]
    .flatMap((p) => p.certificates.map((cert) => ({ ...cert, profileId: p.id })))
    .filter((cert) => cert.profileId === ledgerMeta?.profileId);
  const profileCerts = certificates.filter((cert) => cert.fundCode === ledger.fundCode);

  const bmbValues = bmb.months.map((month) => month.minBalance);
  const maxBmb = Math.max(...bmbValues, 1);
  const minBmb = Math.min(...bmbValues, maxBmb);
  // FigCraft's BMB chart uses a 27–61px band: the lowest month still shows a bar.
  const barHeight = (value: number) =>
    Math.round(27 + ((value - minBmb) / Math.max(maxBmb - minBmb, 1)) * 34);

  const monthLabel = (month: number) =>
    ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"][month - 1] ?? "";

  const fyOptions: PickerOption[] = Array.from(
    new Set([
      (fyEndYear ?? detail.fyEndYear) - 2,
      (fyEndYear ?? detail.fyEndYear) - 1,
      fyEndYear ?? detail.fyEndYear,
      (fyEndYear ?? detail.fyEndYear) + 1,
    ]),
  ).map((year) => ({ value: String(year), label: `FY ${year}` }));

  const handleAddCertificate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ledgerMeta) return;
    const value = Number(certValue);
    if (!Number.isFinite(value) || value <= 0) {
      setCertError(t("Masukkan nilai sijil yang sah."));
      return;
    }
    setCertSaving(true);
    setCertError("");
    try {
      await api.createCertificate({
        profileId: ledgerMeta.profileId,
        fundCode: ledger.fundCode,
        label: certLabel.trim() || t("Sijil ASBF 1"),
        certificateValueRm: value,
        startDate: certStart,
        zakatClass: ledger.zakatClass,
      });
      await refresh();
      setCertOpen(false);
      toast(t("Sijil ASBF ditambah."));
    } catch (err) {
      setCertError(err instanceof Error ? err.message : t("Gagal menambah sijil."));
    } finally {
      setCertSaving(false);
    }
  };

  return (
    <>
      <div className="ledger-header">
        <ScreenHeader
          title={fundCodeText(ledger.fundCode)}
        inlineAfter={
          <span className="pill pill--gold ledger-header__title-pill">
            {t("Kelas {kelas}", { kelas: ledger.zakatClass })}
          </span>
        }
          subtitle={ledger.fundName}
          onBack={back}
          right={
            isOwner ? (
              <button
                type="button"
                className="icon-button"
                aria-label={t("Tetapan lejar")}
                onClick={openLedgerForm}
              >
                <IconAdjustments size={20} stroke={1.7} aria-hidden="true" />
              </button>
            ) : undefined
          }
        />
      </div>

      <div className="ledger-balance-block">
        <div className="ledger-balance">{formatRm(bmb.endingBalance)}</div>
      </div>

      <div className="ledger-stats">
        <div className="ledger-stat">
          <div className="ledger-stat__label">{t("Anggaran dividen")}</div>
          <div className="ledger-stat__value ledger-stat__value--mint">
            +{formatRm(bmb.netDividend)}
          </div>
        </div>
        <div className="ledger-stats__divider" aria-hidden="true" />
        <div className="ledger-stat ledger-stat--second">
          <div className="ledger-stat__label">{t("Purata BMB")}</div>
          <div className="ledger-stat__value">{formatRm(bmb.averageBmb)}</div>
        </div>
      </div>

      <div className="rule" style={{ marginTop: 12 }} />

      <section className="ledger-section">
        <div className="ledger-bmb-head">
          <h2 className="section-heading">{t("Baki minimum bulanan")}</h2>
          <button type="button" className="fy-chip" onClick={() => setFyOpen(true)}>
            {`FY ${fyEndYear ?? detail.fyEndYear}`}
            <IconChevronDown size={14} stroke={1.8} aria-hidden="true" />
          </button>
        </div>

        <div className="bmb-chart">
          <div className="bmb-bars" role="img" aria-label={t("Baki minimum bulanan mengikut bulan")}>
            {bmb.months.map((month, index) => (
              <div className="bmb-bar-col" key={month.label}>
                <div
                  className={`bmb-bar ${index === bmb.months.length - 1 ? "bmb-bar--current" : ""}`}
                  style={{ height: barHeight(month.minBalance) }}
                  title={`${month.label}: ${formatRm(month.minBalance)}`}
                />
              </div>
            ))}
          </div>
          <div className="bmb-baseline" aria-hidden="true" />
          <div className="bmb-labels" aria-hidden="true">
            {bmb.months.map((month) => (
              <span className="bmb-label" key={month.label}>
                {monthLabel(month.month)}
              </span>
            ))}
          </div>
        </div>

        {(profileCerts.length > 0 || isOwner) && (
          <button type="button" className="asbf-card" onClick={() => setCertOpen(true)}>
            <span className="asbf-card__icon">
              <IconShieldCheck size={18} stroke={1.7} aria-hidden="true" />
            </span>
            <span className="asbf-card__text">
              <span className="asbf-card__title" style={{ display: "block" }}>
                {t("Sijil ASBF")}
              </span>
              <span className="asbf-card__meta" style={{ display: "block" }}>
                {profileCerts.length > 0
                  ? `${t("Nilai sijil")} · ${formatRm(profileCerts.reduce((sum, cert) => sum + cert.certificateValueRm, 0))}`
                  : t("Tambah sijil ASBF")}
              </span>
            </span>
            <IconChevronDown
              size={18}
              stroke={1.8}
              className="asbf-card__chevron"
              aria-hidden="true"
              style={{ transform: "rotate(-90deg)" }}
            />
          </button>
        )}

        <div className="transactions-head">
          <h2 className="section-heading">{t("Transaksi")}</h2>
          {isOwner && (
            <button type="button" className="btn btn--gold" onClick={openRecord}>
              <IconPlus size={18} stroke={1.9} aria-hidden="true" />
              {t("Rekod")}
            </button>
          )}
        </div>

        <div className="transaction-list">
          {transactions.length === 0 ? (
            <div className="empty-state">{t("Belum ada transaksi direkodkan.")}</div>
          ) : (
            transactions.map((txn) => {
              const positive = isPositiveTxn(txn.txnType);
              return (
                <button
                  key={txn.id}
                  type="button"
                  className="transaction-row"
                  disabled={!isOwner}
                  onClick={() => openEditTxn(txn)}
                >
                  <span
                    className={`transaction-row__icon ${positive ? "transaction-row__icon--mint" : ""}`}
                  >
                    <TxnIcon type={txn.txnType} />
                  </span>
                  <span className="transaction-row__main">
                    <span className="transaction-row__title" style={{ display: "block" }}>
                      {shortTxnLabel(txn.txnType, t)}
                    </span>
                    <span className="transaction-row__meta" style={{ display: "block" }}>
                      {formatShortDateCompact(txn.txnDate, lang)}
                      {txn.notes
                        ? ` · ${txn.notes}`
                        : txn.referenceNo
                          ? ` · ${txn.referenceNo}`
                          : ""}
                    </span>
                  </span>
                  <span
                    className={`transaction-row__amount ${positive ? "transaction-row__amount--positive" : ""}`}
                  >
                    {positive ? "+" : "−"}
                    {formatRm(txn.amountRm)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </section>

      <Sheet
        open={fyOpen}
        onClose={() => setFyOpen(false)}
        title={t("Pilih tahun kewangan")}
      >
        <ul className="picker-list" role="listbox" aria-label={t("Tahun kewangan")}>
          {fyOptions.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={String(fyEndYear ?? detail.fyEndYear) === option.value}
                className="picker-option"
                onClick={() => {
                  const year = Number(option.value);
                  setFyEndYear(year);
                  setFyOpen(false);
                  setLoading(true);
                  void load(year);
                }}
              >
                <span className="picker-option__label">{option.label}</span>
                {String(fyEndYear ?? detail.fyEndYear) === option.value && (
                  <IconCheck size={20} stroke={2} className="gold-text" aria-hidden="true" />
                )}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      <Sheet
        open={certOpen}
        onClose={() => setCertOpen(false)}
        title={t("Sijil ASBF")}
        description={t("Sijil pembiayaan yang dikaitkan dengan lejar ini.")}
      >
        {profileCerts.length > 0 ? (
          <div style={{ paddingBottom: 4 }}>
            {profileCerts.map((cert) => (
              <div
                key={cert.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 0",
                  borderBottom: "1px solid var(--divider)",
                }}
              >
                <span className="asbf-card__icon">
                  <IconShieldCheck size={18} stroke={1.7} aria-hidden="true" />
                </span>
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span className="picker-option__label">{cert.label}</span>
                  <span className="picker-option__sub">
                    {formatRm(cert.certificateValueRm)} · {t("Kelas {kelas}", { kelas: cert.zakatClass })}
                  </span>
                </span>
                {isOwner && (
                  <button
                    type="button"
                    className="icon-button icon-button--bare"
                    aria-label={t("Padam sijil")}
                    onClick={() => setCertDelete({ id: cert.id, label: cert.label })}
                  >
                    <IconTrash size={18} stroke={1.7} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p style={{ color: "var(--text-muted)", fontSize: 13 }}>
            {t("Belum ada sijil ASBF.")}
          </p>
        )}

        {isOwner && (
          <form
            onSubmit={handleAddCertificate}
            style={{ marginTop: 18, paddingBottom: 8 }}
          >
            <h3 className="section-heading section-heading--sm" style={{ marginBottom: 10 }}>
              {t("Tambah sijil ASBF")}
            </h3>
            <div className="form-stack">
              <TextField label={t("Label sijil")} value={certLabel} onChange={setCertLabel} />
              <div className="form-grid">
                <MoneyField
                  label={t("Nilai sijil (RM)")}
                  value={certValue}
                  onChange={setCertValue}
                />
                <DateField
                  label={t("Tarikh mula")}
                  value={certStart}
                  onChange={setCertStart}
                />
              </div>
              {certError && <div className="form-error">{certError}</div>}
              <button
                type="submit"
                className="btn btn--gold btn--block"
                disabled={certSaving}
              >
                {certSaving ? t("Menyimpan...") : t("Tambah sijil")}
              </button>
            </div>
          </form>
        )}
      </Sheet>

      <ConfirmSheet
        open={certDelete !== null}
        title={t("Padam sijil")}
        message={
          certDelete
            ? t("Padam sijil {label}? Tindakan ini tidak boleh dibatalkan.", {
                label: certDelete.label,
              })
            : ""
        }
        confirmLabel={t("Padam")}
        danger
        onClose={() => setCertDelete(null)}
        onConfirm={async () => {
          if (!certDelete) return;
          await api.deleteCertificate(certDelete.id);
          await refresh();
          setCertDelete(null);
          toast(t("Sijil dipadam."));
        }}
      />
    </>
  );
}
