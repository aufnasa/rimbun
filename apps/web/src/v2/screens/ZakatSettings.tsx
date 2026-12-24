import { useState } from "react";
import { IconCheck } from "@tabler/icons-react";
import type { ZakatMethod } from "@rimbun/finance-core";
import { ApiError, api } from "../../lib/api";
import { formatMoneyInput, parseMoneyInput, formatRm } from "../../lib/format";
import { ActionBar, PageNote, ScreenHeader } from "../components";
import { useApp } from "../context";
import { useI18n } from "../i18n";
import "./finance.css";

const NISAB_MAX = 10_000_000;
const RATE_MIN = 0.1;
const RATE_MAX = 20;

interface FieldErrors {
  nisab?: string;
  rate?: string;
}

export function ZakatSettingsScreen() {
  const { zakat, settings, refresh, back, toast } = useApp();
  const { t } = useI18n();

  const [nisab, setNisab] = useState(() => settings.zakatNisabRm.toFixed(2));
  const [rate, setRate] = useState(() => String(settings.zakatRatePct));
  const [method, setMethod] = useState<ZakatMethod>(() => settings.zakatMethod);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  const summary = zakat?.summary ?? null;
  const nisabValue = Number(nisab);
  const rateValue = Number(rate);

  const validate = (): { nisab: number; rate: number } | null => {
    const nextErrors: FieldErrors = {};
    if (
      nisab.trim() === "" ||
      !Number.isFinite(nisabValue) ||
      nisabValue < 0 ||
      nisabValue > NISAB_MAX
    ) {
      nextErrors.nisab = t("Masukkan nisab yang sah (RM0 – RM10,000,000).");
    }
    if (
      rate.trim() === "" ||
      !Number.isFinite(rateValue) ||
      rateValue < RATE_MIN ||
      rateValue > RATE_MAX
    ) {
      nextErrors.rate = t("Kadar mesti antara 0.1% dan 20%.");
    }
    setErrors(nextErrors);
    return nextErrors.nisab || nextErrors.rate ? null : { nisab: nisabValue, rate: rateValue };
  };

  const handleSave = async () => {
    if (saving) return;
    setSaveError("");
    const values = validate();
    if (!values) return;

    setSaving(true);
    try {
      await api.updateSettings({
        zakatNisabRm: values.nisab,
        zakatRatePct: values.rate,
        zakatMethod: method,
      });
      await refresh();
      back();
      toast(t("Tetapan zakat disimpan."));
    } catch (error) {
      setSaveError(
        error instanceof ApiError ? error.message : t("Gagal menyimpan tetapan zakat."),
      );
      setSaving(false);
    }
  };

  const chooseMethod = (next: ZakatMethod) => {
    setMethod(next);
    setSaveError("");
  };

  return (
    <div className="zs">
      <ScreenHeader
        title={t("Tetapan Zakat")}
        subtitle={t("Nisab, kadar dan kaedah zakat")}
        onBack={back}
      />

      <div className="subpage-body zs-body">
        <section className="card zs-estimate" aria-label={t("Anggaran zakat tahunan")}>
          <div className="zs-estimate__label">{t("Anggaran zakat tahunan")}</div>
          <div className="zs-estimate__value">
            {summary ? formatRm(summary.totalZakatPayableRm) : "—"}
          </div>
          {summary && (
            <span className="zs-estimate__pill">
              <span className="zs-status-pill">
                <span className="zs-status-pill__dot" aria-hidden="true" />
                {summary.meetsNisab ? t("Cukup Nisab") : t("Bawah Nisab")}
              </span>
            </span>
          )}
        </section>

        <h2 className="section-heading zs-heading">{t("Nisab & kadar")}</h2>
        <div className="zs-grid">
          <div className="form-group">
            <label className="field-label" htmlFor="zs-nisab">
              {t("Nisab negeri (RM)")}
            </label>
            <div className={`field zs-field ${errors.nisab ? "is-invalid" : ""}`}>
              <span className="field__prefix">RM</span>
              <input
                id="zs-nisab"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={formatMoneyInput(nisab)}
                aria-invalid={errors.nisab ? true : undefined}
                aria-describedby={errors.nisab ? "zs-nisab-error" : undefined}
                onChange={(event) => {
                  setNisab(parseMoneyInput(event.target.value));
                  setErrors((previous) => ({ ...previous, nisab: undefined }));
                  setSaveError("");
                }}
              />
            </div>
            {errors.nisab && (
              <div id="zs-nisab-error" className="form-error" role="alert">
                {errors.nisab}
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="field-label" htmlFor="zs-rate">
              {t("Kadar (%)")}
            </label>
            <div className={`field zs-field ${errors.rate ? "is-invalid" : ""}`}>
              <input
                id="zs-rate"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={rate}
                aria-invalid={errors.rate ? true : undefined}
                aria-describedby={errors.rate ? "zs-rate-error" : undefined}
                onChange={(event) => {
                  setRate(parseMoneyInput(event.target.value));
                  setErrors((previous) => ({ ...previous, rate: undefined }));
                  setSaveError("");
                }}
              />
              <span className="field__suffix">%</span>
            </div>
            {errors.rate && (
              <div id="zs-rate-error" className="form-error" role="alert">
                {errors.rate}
              </div>
            )}
          </div>
        </div>

        <h2 id="zs-method-heading" className="section-heading zs-heading zs-heading--method">
          {t("Kaedah tunai")}
        </h2>
        <div
          className="zs-methods"
          role="radiogroup"
          aria-labelledby="zs-method-heading"
        >
          <button
            type="button"
            role="radio"
            aria-checked={method === "HARTA"}
            className={`zs-method ${method === "HARTA" ? "is-selected" : ""}`}
            onClick={() => chooseMethod("HARTA")}
          >
            <span className="zs-method__radio" aria-hidden="true">
              {method === "HARTA" && <IconCheck size={12} stroke={1.8} />}
            </span>
            <span className="zs-method__text">
              <span className="zs-method__label">{t("Simpanan / Harta")}</span>
              <span className="zs-method__desc">
                {t("Zakat atas jumlah simpanan dan harta")}
              </span>
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={method === "MUSTAGHALLAT"}
            className={`zs-method ${method === "MUSTAGHALLAT" ? "is-selected" : ""}`}
            onClick={() => chooseMethod("MUSTAGHALLAT")}
          >
            <span className="zs-method__radio" aria-hidden="true">
              {method === "MUSTAGHALLAT" && <IconCheck size={12} stroke={1.8} />}
            </span>
            <span className="zs-method__text">
              <span className="zs-method__label">{t("al-Mustaghallat (Dividen)")}</span>
              <span className="zs-method__desc">{t("Zakat atas dividen sahaja")}</span>
            </span>
          </button>
        </div>

        <div className="zs-note">
          <PageNote
            line1={t("Nisab dan kadar digunakan untuk anggaran tahunan.")}
            line2={t("Kaedah menentukan asas zakat tunai.")}
          />
        </div>

        {saveError && (
          <p className="form-error zs-error" role="alert">
            {saveError}
          </p>
        )}
      </div>

      <ActionBar>
        <button
          type="button"
          className="btn btn--gold btn--footer"
          disabled={saving}
          onClick={() => void handleSave()}
        >
          {saving ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            <IconCheck size={18} stroke={1.8} aria-hidden="true" />
          )}
          {saving ? t("Menyimpan...") : t("Simpan & Kira")}
        </button>
      </ActionBar>
    </div>
  );
}
