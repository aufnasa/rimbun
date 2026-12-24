import { useEffect, useMemo, useState } from "react";
import {
  IconBook2,
  IconCheck,
  IconPlus,
} from "@tabler/icons-react";
import {
  FUND_CATALOG,
  type FundCode,
  type ZakatClass,
} from "@rimbun/finance-core";
import { api } from "../../lib/api";
import { formatRm } from "../../lib/format";
import type { LedgerSummary, ProfileData } from "../../lib/types";
import {
  ActionBar,
  MoneyField,
  PageNote,
  PickerField,
  ScreenHeader,
  Segmented,
  type PickerOption,
} from "../components";
import { useApp } from "../context";
import { fundCodeText, useI18n } from "../i18n";

import "./ledger.css";
type Props =
  | { mode: "new"; profileId?: string }
  | { mode: "edit"; ledgerId: string };

const CLASS_HELPER =
  "Kelas A: urus zakat sendiri. Kelas B: zakat dividen ditolak 2.57%.";

export function LedgerFormScreen(props: Props) {
  const { profiles, refresh, back, toast } = useApp();
  const { t } = useI18n();
  const isEdit = props.mode === "edit";

  const ledgerMeta = useMemo(() => {
    if (!isEdit) return null;
    for (const profile of profiles) {
      const found = profile.ledgers.find((ledger) => ledger.id === props.ledgerId);
      if (found) return { ledger: found, profile };
    }
    return null;
  }, [isEdit, profiles, isEdit ? props.ledgerId : ""]);

  const [profileId, setProfileId] = useState(
    !isEdit
      ? props.profileId && profiles.some((p) => p.id === props.profileId)
        ? props.profileId
        : profiles[0]?.id ?? ""
      : ledgerMeta?.profile.id ?? "",
  );
  const selectedProfile: ProfileData | undefined = profiles.find((p) => p.id === profileId);

  const availableFunds = useMemo(() => {
    const used = new Set(selectedProfile?.ledgers.map((ledger) => ledger.fundCode) ?? []);
    return FUND_CATALOG.filter((fund) => !used.has(fund.code));
  }, [selectedProfile]);

  const [fundCode, setFundCode] = useState<FundCode>(
    isEdit ? (ledgerMeta?.ledger.fundCode ?? "ASB") : (availableFunds[0]?.code as FundCode) ?? "ASB",
  );
  const [zakatClass, setZakatClass] = useState<ZakatClass>(
    isEdit ? (ledgerMeta?.ledger.zakatClass ?? "A") : "A",
  );
  const [target, setTarget] = useState(
    isEdit ? (ledgerMeta?.ledger.monthlyTargetRm ?? 0).toFixed(2) : "0.00",
  );
  const [customRate, setCustomRate] = useState(
    isEdit && ledgerMeta?.ledger.customDividendRate !== null && ledgerMeta?.ledger.customDividendRate !== undefined
      ? String(ledgerMeta.ledger.customDividendRate)
      : "",
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetchedLedger, setFetchedLedger] = useState<{ ledger: LedgerSummary; profileName: string; defaultRate: number } | null>(null);

  useEffect(() => {
    if (!isEdit) return;
    if (ledgerMeta || fetchedLedger) return;
    setLoading(true);
    api
      .getLedgerTransactions(props.ledgerId)
      .then((res) => {
        setFetchedLedger({
          ledger: res.ledger,
          profileName: "",
          defaultRate: res.ledger.defaultDividendRate,
        });
        setZakatClass(res.ledger.zakatClass);
        setTarget(res.ledger.monthlyTargetRm.toFixed(2));
        setCustomRate(res.ledger.customDividendRate !== null ? String(res.ledger.customDividendRate) : "");
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : t("Gagal memuatkan lejar.")),
      )
      .finally(() => setLoading(false));
  }, [isEdit, ledgerMeta, fetchedLedger, props]);

  useEffect(() => {
    if (isEdit) return;
    if (!availableFunds.some((fund) => fund.code === fundCode)) {
      setFundCode((availableFunds[0]?.code as FundCode) ?? "ASB");
    }
  }, [availableFunds, fundCode, isEdit]);

  const profileOptions: PickerOption[] = profiles.map((profile) => ({
    value: profile.id,
    label: profile.name,
    sublabel: profile.type === "SELF" ? t("Akaun utama") : t("Sub-profil"),
  }));

  const fundOptions: PickerOption[] = availableFunds.map((fund) => ({
    value: fund.code,
    label: fundCodeText(fund.code),
    sublabel: fund.name,
  }));

  const currentLedger = ledgerMeta?.ledger ?? fetchedLedger?.ledger ?? null;
  const defaultRate = currentLedger?.defaultDividendRate ?? 6;

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!isEdit && !profileId) {
      setError(t("Pilih profil terlebih dahulu."));
      return;
    }
    if (!isEdit && !availableFunds.some((fund) => fund.code === fundCode)) {
      setError(t("Pilih dana yang tersedia."));
      return;
    }
    const parsedTarget = Number(target);
    if (!Number.isFinite(parsedTarget) || parsedTarget < 0) {
      setError(t("Sasaran caruman bulanan mesti 0 atau lebih."));
      return;
    }
    let parsedRate: number | null = null;
    if (isEdit && customRate.trim() !== "") {
      parsedRate = Number(customRate);
      if (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 50) {
        setError(t("Kadar dividen mesti antara 0 dan 50."));
        return;
      }
    }
    setSaving(true);
    try {
      if (isEdit) {
        await api.updateLedger(props.ledgerId, {
          zakatClass,
          customDividendRate: parsedRate,
          monthlyTargetRm: parsedTarget,
        });
        await refresh();
        toast(t("Tetapan lejar disimpan."));
      } else {
        await api.createLedger(profileId, {
          fundCode,
          zakatClass,
          monthlyTargetRm: parsedTarget,
        });
        await refresh();
        toast(t("Lejar ditambah."));
      }
      back();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Gagal menyimpan lejar."));
    } finally {
      setSaving(false);
    }
  };

  if (isEdit && loading) {
    return (
      <div className="form-view">
        <ScreenHeader title={t("Edit Lejar")} onBack={back} />
        <div className="empty-state">{t("Memuatkan...")}</div>
      </div>
    );
  }

  return (
    <div className={`form-view ledger-form ${isEdit ? "ledger-form--edit" : "ledger-form--add"}`}>
      <ScreenHeader
        title={isEdit ? t("Edit Lejar") : t("Tambah Lejar")}
        subtitle={
          isEdit
            ? t("Kemaskini tetapan lejar {code}.", {
                code: currentLedger ? fundCodeText(currentLedger.fundCode) : "",
              })
            : t("Daftarkan lejar dana harga tetap untuk profil.")
        }
        onBack={back}
      />

      <form id="ledger-form" className="ledger-form-body" onSubmit={handleSave}>
        {isEdit && currentLedger && (
          <div className="edit-ledger-card">
            <span className="edit-ledger-card__icon">
              <IconBook2 size={18} stroke={1.7} aria-hidden="true" />
            </span>
            <span style={{ minWidth: 0 }}>
              <span className="edit-ledger-card__title" style={{ display: "block" }}>
                {fundCodeText(currentLedger.fundCode)}
              </span>
              <span className="edit-ledger-card__meta" style={{ display: "block" }}>
                {currentLedger.fundName}
              </span>
            </span>
            <span className="edit-ledger-card__right">
              <span className="edit-ledger-card__class">
                <span className={`pill pill--${currentLedger.zakatClass === "B" ? "mint" : "gold"}`}>
                  {t("Kelas {kelas}", { kelas: currentLedger.zakatClass })}
                </span>
              </span>
              <span className="edit-ledger-card__balance" style={{ display: "block" }}>
                {formatRm(currentLedger.currentBalanceRm)}
              </span>
            </span>
          </div>
        )}

        {!isEdit && (
          <h2 className="section-heading ledger-form-section-title">{t("Butiran lejar")}</h2>
        )}

        <div className="ledger-form-stack">
          {!isEdit && (
            <>
              <PickerField
                label={t("Profil")}
                value={profileId}
                options={profileOptions}
                onChange={setProfileId}
                sheetTitle={t("Pilih profil")}
              />
              <PickerField
                label={t("Dana")}
                value={fundCode}
                options={fundOptions}
                onChange={(value) => setFundCode(value as FundCode)}
                stacked
                sheetTitle={t("Pilih dana")}
                disabled={fundOptions.length === 0}
              />
            </>
          )}

          <div>
            <label className="field-label">{t("Kelas zakat")}</label>
            <Segmented
              ariaLabel={t("Kelas zakat")}
              value={zakatClass}
              onChange={setZakatClass}
              options={[
                { value: "A", label: t("Kelas A") },
                { value: "B", label: t("Kelas B") },
              ]}
            />
            <p className="segmented-helper">{t(CLASS_HELPER)}</p>
          </div>

          {isEdit && (
            <div>
              <label className="field-label" htmlFor="custom-rate">
                {t("Kadar dividen tersuai")}
              </label>
              <div className="field">
                <input
                  id="custom-rate"
                  type="number"
                  inputMode="decimal"
                  step="0.05"
                  min={0}
                  max={50}
                  placeholder={defaultRate.toFixed(2)}
                  value={customRate}
                  onChange={(e) => setCustomRate(e.target.value)}
                  style={{ fontWeight: 600 }}
                />
                <span className="field__suffix">%</span>
              </div>
              <p className="form-help">
                {t("Kosongkan untuk guna kadar lalai {rate}%.", {
                  rate: defaultRate.toFixed(2),
                })}
              </p>
            </div>
          )}

          <div>
            <MoneyField
              label={t("Sasaran caruman bulanan")}
              value={target}
              onChange={setTarget}
            />
            <p className="form-help">
              {isEdit
                ? t("Digunakan untuk mod Konsisten dalam unjuran.")
                : t("Untuk mod Konsisten dalam unjuran.")}
            </p>
          </div>

          <PageNote
            line1={
              isEdit
                ? t("Perubahan tetapan hanya terpakai pada lejar ini.")
                : t("Satu lejar bagi setiap dana dalam setiap profil.")
            }
            line2={
              isEdit
                ? t("Kelas zakat mempengaruhi kiraan zakat tahunan.")
                : t("Baki awal dan transaksi boleh ditambah selepas ini.")
            }
          />

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
        </div>

        <button type="submit" className="sr-only" tabIndex={-1}>
          {t("Simpan")}
        </button>
      </form>

      <ActionBar>
        <button type="button" className="btn btn--secondary btn--footer" onClick={back}>
          {t("Batal")}
        </button>
        <button
          type="submit"
          form="ledger-form"
          className="btn btn--gold btn--footer"
          disabled={saving || (isEdit && !currentLedger)}
        >
          {saving ? (
            t("Menyimpan...")
          ) : isEdit ? (
            <>
              <IconCheck size={18} stroke={1.8} aria-hidden="true" />
              {t("Simpan")}
            </>
          ) : (
            <>
              <IconPlus size={18} stroke={1.9} aria-hidden="true" />
              {t("Tambah Lejar")}
            </>
          )}
        </button>
      </ActionBar>
    </div>
  );
}
