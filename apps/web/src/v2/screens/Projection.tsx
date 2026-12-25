import { useMemo, useState, type CSSProperties } from "react";
import { IconChevronRight } from "@tabler/icons-react";
import { calculateProjection } from "@rimbun/finance-core";
import { useApp } from "../context";
import { useI18n } from "../i18n";
import { Sheet, Switch } from "../components";
import { formatMoneyInput, parseMoneyInput, formatRm } from "../../lib/format";
import "./finance.css";

type ProjectionResult = ReturnType<typeof calculateProjection>;
type SheetKind = "monthly" | "rate";

interface Pt {
  x: number;
  y: number;
}

interface ChartGeometry {
  modalArea: string;
  dividendArea: string;
  modalLine: string;
  totalLine: string;
  endTotal: Pt;
  endModal: Pt;
}

/* Chart boxes in the 350×146 FigCraft chart frame. */
const PLOT_LEFT = 12;
const PLOT_RIGHT = 338;
const PLOT_TOP = 14;
const PLOT_BASE = 116;
const CHART_WIDTH = 350;
const GRID_LINES = [14, 48, 82, 116];

const DEFAULT_MONTHLY = 500;
const DEFAULT_RATE = 6;
const DEFAULT_YEARS = 20;
const MONTHLY_MAX = 1_000_000;
const RATE_MAX = 30;

function linePath(points: Pt[]): string {
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(" ");
}

function buildChart(result: ProjectionResult, initialBalanceRm: number): ChartGeometry {
  const years = result.years;
  const last = result.rows[result.rows.length - 1];
  const finalModal = last ? last.cumulativeContributionRm : initialBalanceRm;
  const finalDividend = last ? last.cumulativeDividendRm : 0;
  const maxValue = Math.max(finalModal + finalDividend, 1);
  const x = (year: number) => PLOT_LEFT + ((PLOT_RIGHT - PLOT_LEFT) * year) / years;
  const y = (value: number) =>
    PLOT_BASE - (Math.max(value, 0) / maxValue) * (PLOT_BASE - PLOT_TOP);

  const modal: Pt[] = [{ x: x(0), y: y(initialBalanceRm) }];
  const total: Pt[] = [{ x: x(0), y: y(initialBalanceRm) }];
  for (const row of result.rows) {
    modal.push({ x: x(row.year), y: y(row.cumulativeContributionRm) });
    total.push({
      x: x(row.year),
      y: y(row.cumulativeContributionRm + row.cumulativeDividendRm),
    });
  }

  const modalLine = linePath(modal);
  const totalLine = linePath(total);
  const baseY = PLOT_BASE.toFixed(2);
  const modalArea = `${modalLine} L ${PLOT_RIGHT.toFixed(2)} ${baseY} L ${PLOT_LEFT.toFixed(2)} ${baseY} Z`;
  const backAlongModal = modal
    .slice()
    .reverse()
    .map((point) => `L ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(" ");
  const dividendArea = `${totalLine} ${backAlongModal} Z`;

  return {
    modalArea,
    dividendArea,
    modalLine,
    totalLine,
    endTotal: total[total.length - 1],
    endModal: modal[modal.length - 1],
  };
}

/** Up to five evenly spaced year ticks (0, 5, 10, 15, 20 for the default horizon). */
function chartTicks(years: number): number[] {
  const count = Math.min(years + 1, 5);
  const ticks = new Set<number>();
  for (let index = 0; index < count; index += 1) {
    ticks.add(Math.round((years * index) / (count - 1)));
  }
  return [...ticks];
}

function ProjectionChart({
  geometry,
  ticks,
  years,
  label,
}: {
  geometry: ChartGeometry;
  ticks: number[];
  years: number;
  label: string;
}) {
  const fraction = (tick: number) =>
    (PLOT_LEFT + ((PLOT_RIGHT - PLOT_LEFT) * tick) / years) / CHART_WIDTH;

  return (
    <figure className="proj-chart" role="img" aria-label={label}>
      <svg
        className="proj-chart__svg"
        viewBox="0 0 350 146"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        {GRID_LINES.map((gridY) => (
          <line
            key={gridY}
            x1={PLOT_LEFT}
            y1={gridY}
            x2={PLOT_RIGHT}
            y2={gridY}
            stroke="var(--border-soft)"
            strokeWidth="1"
          />
        ))}
        <path d={geometry.dividendArea} fill="var(--mint-text)" fillOpacity="0.2" />
        <path d={geometry.modalArea} fill="var(--gold)" fillOpacity="0.3" />
        <path
          d={geometry.modalLine}
          fill="none"
          stroke="var(--gold-text)"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={geometry.totalLine}
          fill="none"
          stroke="var(--mint-text)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={geometry.endTotal.x}
          cy={geometry.endTotal.y}
          r="3"
          fill="var(--mint-text)"
        />
        <circle
          cx={geometry.endModal.x}
          cy={geometry.endModal.y}
          r="3"
          fill="var(--gold-text)"
        />
      </svg>
      {ticks.map((tick) => (
        <span
          key={tick}
          className="proj-chart__tick"
          aria-hidden="true"
          style={{ left: `${fraction(tick) * 100}%` }}
        >
          {tick}
        </span>
      ))}
    </figure>
  );
}

export function ProjectionScreen() {
  const { visibleProfiles } = useApp();
  const { t } = useI18n();

  /* Defaults mirror the FigCraft screen: active-profile cash total, RM500/month, 6%, 20 years. */
  const initialBalanceRm = useMemo(
    () => visibleProfiles.reduce((sum, profile) => sum + profile.totalCashBalanceRm, 0),
    [visibleProfiles],
  );

  const [monthly, setMonthly] = useState(DEFAULT_MONTHLY);
  const [rate, setRate] = useState(DEFAULT_RATE);
  const [years, setYears] = useState(DEFAULT_YEARS);
  const [reinvest, setReinvest] = useState(true);

  const result = useMemo(
    () =>
      calculateProjection({
        initialBalanceRm,
        monthlyContributionRm: monthly,
        contributeOnFirstDay: true,
        annualDividendRatePct: rate,
        years,
        zakatClass: "A",
        reinvestDividend: reinvest,
      }),
    [initialBalanceRm, monthly, rate, years, reinvest],
  );

  /* The headline and the stacked chart are modal + accumulated dividends, matching the legend. */
  const totalValue = result.totalContributedRm + result.totalDividendRm;
  const geometry = useMemo(() => buildChart(result, initialBalanceRm), [result, initialBalanceRm]);
  const ticks = useMemo(() => chartTicks(years), [years]);
  const chartLabel = t("Graf unjuran: nilai akhir {total} dalam {years} tahun", {
    total: formatRm(totalValue, 0),
    years,
  });
  const horizonLabel = t("{years} tahun", { years });

  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [monthlyDraft, setMonthlyDraft] = useState(String(DEFAULT_MONTHLY));
  const [rateDraft, setRateDraft] = useState(DEFAULT_RATE.toFixed(2));
  const [sheetError, setSheetError] = useState("");

  const openSheet = (kind: SheetKind) => {
    setSheetError("");
    if (kind === "monthly") {
      setMonthlyDraft(String(monthly));
    } else {
      setRateDraft(rate.toFixed(2));
    }
    setSheet(kind);
  };

  const closeSheet = () => {
    setSheet(null);
    setSheetError("");
  };

  const clearError = () => {
    if (sheetError) setSheetError("");
  };

  const applyMonthly = () => {
    if (monthlyDraft.trim() === "") {
      setSheetError(t("Masukkan jumlah caruman yang sah."));
      return;
    }
    const value = Number(monthlyDraft);
    if (!Number.isFinite(value) || value < 0) {
      setSheetError(t("Masukkan jumlah caruman yang sah."));
      return;
    }
    if (value > MONTHLY_MAX) {
      setSheetError(t("Caruman bulanan tidak boleh melebihi RM1,000,000."));
      return;
    }
    setMonthly(Math.round(value * 100) / 100);
    closeSheet();
  };

  const applyRate = () => {
    if (rateDraft.trim() === "") {
      setSheetError(t("Masukkan kadar dividen yang sah."));
      return;
    }
    const value = Number(rateDraft);
    if (!Number.isFinite(value) || value < 0 || value > RATE_MAX) {
      setSheetError(t("Kadar dividen mesti antara 0% dan 30%."));
      return;
    }
    setRate(Math.round(value * 100) / 100);
    closeSheet();
  };

  return (
    <div className="proj">
      <header className="fin-tab-head">
        <h1 className="page-title page-title--plain">{t("Unjuran")}</h1>
        <p className="page-subtitle">{t("Simulasi pertumbuhan 1–100 tahun")}</p>
      </header>

      <div className="proj-body">
        <section className="proj-summary" aria-label={t("Ringkasan unjuran")}>
          <div className="fin-eyebrow">
            <span className="fin-eyebrow__label">{t("Anggaran nilai akhir")}</span>
            <span className="fin-eyebrow__end">
              <span className="proj-horizon">{horizonLabel}</span>
            </span>
          </div>
          <div className="fin-total proj-total">{formatRm(totalValue, 0)}</div>

          <div className="proj-legend">
            <div className="proj-legend__item">
              <div className="proj-legend__head">
                <span
                  className="proj-legend__dot proj-legend__dot--modal"
                  aria-hidden="true"
                />
                <span className="proj-legend__label">{t("Modal dicarum")}</span>
              </div>
              <div className="proj-legend__value">
                {formatRm(result.totalContributedRm, 0)}
              </div>
            </div>
            <div className="proj-legend__item">
              <div className="proj-legend__head">
                <span
                  className="proj-legend__dot proj-legend__dot--dividend"
                  aria-hidden="true"
                />
                <span className="proj-legend__label">{t("Dividen terkumpul")}</span>
              </div>
              <div className="proj-legend__value proj-legend__value--dividend">
                {formatRm(result.totalDividendRm, 0)}
              </div>
            </div>
          </div>

          <ProjectionChart
            geometry={geometry}
            ticks={ticks}
            years={years}
            label={chartLabel}
          />
        </section>

        <div className="rule rule--bleed proj-section-rule" />

        <section className="proj-assumptions" aria-labelledby="proj-assumptions-heading">
          <h2 id="proj-assumptions-heading" className="section-heading proj-heading">
            {t("Andaian")}
          </h2>

          <div className="proj-horizon-row">
            <label htmlFor="proj-years" className="proj-horizon-row__label">
              {t("Tempoh")}
            </label>
            <output htmlFor="proj-years" className="proj-horizon-row__value">
              {horizonLabel}
            </output>
          </div>
          <div className="proj-slider">
            <input
              id="proj-years"
              className="proj-slider__input"
              type="range"
              min={1}
              max={100}
              step={1}
              value={years}
              aria-valuetext={horizonLabel}
              onChange={(event) => setYears(Number(event.target.value))}
              style={{ "--frac": (years - 1) / 99 } as CSSProperties}
            />
          </div>
          <div className="proj-scale" aria-hidden="true">
            <span>1</span>
            <span>100</span>
          </div>

          <div className="proj-rows">
            <button
              type="button"
              className="proj-row"
              aria-haspopup="dialog"
              onClick={() => openSheet("monthly")}
            >
              <span className="proj-row__label">{t("Caruman bulanan")}</span>
              <span className="proj-row__value">
                {formatRm(monthly, Number.isInteger(monthly) ? 0 : 2)}
              </span>
              <IconChevronRight
                size={20}
                stroke={1.5}
                className="proj-row__chevron"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              className="proj-row"
              aria-haspopup="dialog"
              onClick={() => openSheet("rate")}
            >
              <span className="proj-row__label">{t("Kadar dividen")}</span>
              <span className="proj-row__value">{rate.toFixed(2)}%</span>
              <IconChevronRight
                size={20}
                stroke={1.5}
                className="proj-row__chevron"
                aria-hidden="true"
              />
            </button>
            <div className="proj-row proj-row--switch">
              <span className="proj-row__label">{t("Labur semula dividen")}</span>
              <Switch
                checked={reinvest}
                onChange={setReinvest}
                label={t("Labur semula dividen")}
              />
            </div>
          </div>
        </section>
      </div>

      <Sheet
        open={sheet === "monthly"}
        onClose={closeSheet}
        title={t("Caruman bulanan")}
        description={t("Jumlah yang dicarum setiap bulan.")}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            applyMonthly();
          }}
        >
          <div className="form-group">
            <label className="field-label" htmlFor="proj-monthly-input">
              {t("Caruman bulanan (RM)")}
            </label>
            <div className={`field ${sheetError ? "is-invalid" : ""}`}>
              <span className="field__prefix">RM</span>
              <input
                id="proj-monthly-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={formatMoneyInput(monthlyDraft)}
                onChange={(event) => {
                  setMonthlyDraft(parseMoneyInput(event.target.value));
                  clearError();
                }}
              />
            </div>
            {sheetError && (
              <div className="form-error" role="alert">
                {sheetError}
              </div>
            )}
          </div>
          <div className="sheet__actions">
            <button type="button" className="btn btn--secondary" onClick={closeSheet}>
              {t("Batal")}
            </button>
            <button type="submit" className="btn btn--gold">
              {t("Simpan")}
            </button>
          </div>
        </form>
      </Sheet>

      <Sheet
        open={sheet === "rate"}
        onClose={closeSheet}
        title={t("Kadar dividen")}
        description={t("Anggaran pulangan dividen tahunan.")}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            applyRate();
          }}
        >
          <div className="form-group">
            <label className="field-label" htmlFor="proj-rate-input">
              {t("Kadar dividen (%)")}
            </label>
            <div className={`field ${sheetError ? "is-invalid" : ""}`}>
              <input
                id="proj-rate-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={rateDraft}
                onChange={(event) => {
                  setRateDraft(parseMoneyInput(event.target.value));
                  clearError();
                }}
              />
              <span className="field__suffix">%</span>
            </div>
            {sheetError && (
              <div className="form-error" role="alert">
                {sheetError}
              </div>
            )}
          </div>
          <div className="sheet__actions">
            <button type="button" className="btn btn--secondary" onClick={closeSheet}>
              {t("Batal")}
            </button>
            <button type="submit" className="btn btn--gold">
              {t("Simpan")}
            </button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
