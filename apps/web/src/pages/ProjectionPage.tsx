import { useMemo, useState } from "react";
import { IconChevronDown, IconChevronUp, IconDownload } from "@tabler/icons-react";
import { calculateProjection, projectionRowsToCsv, type ZakatClass } from "@rimbun/finance-core";
import { StackedAreaChart } from "../components/StackedAreaChart";
import { Switch } from "../components/ui";
import { downloadCsv, formatRm } from "../lib/format";
import type { ProfileData } from "../lib/types";

const YEAR_PRESETS = [5, 10, 15, 20, 30, 40, 50, 100];

export function ProjectionPage({
  profiles,
  sharedProfiles,
}: {
  profiles: ProfileData[];
  sharedProfiles: ProfileData[];
}) {
  const defaultBalance = useMemo(
    () => profiles.reduce((s, p) => s + p.totalCashBalanceRm, 0),
    [profiles],
  );

  const [scope, setScope] = useState("ALL_OWNED");
  const [initialBalance, setInitialBalance] = useState(String(defaultBalance || 10000));
  const [monthlyContrib, setMonthlyContrib] = useState("500");
  const [firstDay, setFirstDay] = useState(true);
  const [ratePct, setRatePct] = useState("6.00");
  const [years, setYears] = useState(20);
  const [zakatClass, setZakatClass] = useState<ZakatClass>("A");
  const [reinvest, setReinvest] = useState(true);
  const [showTable, setShowTable] = useState(false);

  const applyScopeBalance = (nextScope: string) => {
    setScope(nextScope);
    if (nextScope === "ALL_OWNED") {
      const sum = profiles.reduce((s, p) => s + p.totalCashBalanceRm, 0);
      setInitialBalance(String(Math.round(sum * 100) / 100));
      return;
    }
    const found = [...profiles, ...sharedProfiles].find((p) => p.id === nextScope);
    if (found) {
      setInitialBalance(String(found.totalCashBalanceRm));
    }
  };

  // Pure client-side calculation (0 Cloudflare Worker requests).
  const result = useMemo(
    () =>
      calculateProjection({
        initialBalanceRm: Math.max(0, Number(initialBalance) || 0),
        monthlyContributionRm: Math.max(0, Number(monthlyContrib) || 0),
        contributeOnFirstDay: firstDay,
        annualDividendRatePct: Math.max(0, Number(ratePct) || 0),
        years,
        zakatClass,
        reinvestDividend: reinvest,
      }),
    [initialBalance, monthlyContrib, firstDay, ratePct, years, zakatClass, reinvest],
  );

  return (
    <main className="pb-nav mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 pt-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Unjuran Pertumbuhan (1–100 Tahun)</h2>
          <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
            Dikira terus di pelayar anda. Zakat Kelas A tidak ditolak secara automatik daripada graf.
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadCsv(`rimbun-unjuran-${years}t.csv`, projectionRowsToCsv(result.rows))}
          className="icon-btn icon-btn-bordered"
          aria-label="Eksport CSV"
        >
          <IconDownload size={20} stroke={1.8} />
        </button>
      </div>

      {/* Results KPI */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="card p-3.5 sm:p-4">
          <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
            Baki Akhir (Tahun {result.years})
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
            {formatRm(result.finalBalanceRm, 0)}
          </p>
        </div>
        <div className="card p-3.5 sm:p-4">
          <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
            Jumlah Modal Dicarum
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: "var(--accent-text)" }}>
            {formatRm(result.totalContributedRm, 0)}
          </p>
        </div>
        <div className="card p-3.5 sm:p-4">
          <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
            Dividen Terkumpul
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: "var(--semantic-positive)" }}>
            {formatRm(result.totalDividendRm, 0)}
          </p>
        </div>
      </section>

      {/* Chart */}
      <section className="card p-3 sm:p-4">
        <StackedAreaChart rows={result.rows} />
      </section>

      {/* Controls */}
      <section className="card flex flex-col gap-4 p-4 sm:p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">Tempoh</span>
            <span className="text-xs font-semibold tabular-nums" style={{ color: "var(--accent-text)" }}>
              {years} Tahun
            </span>
          </div>
          <div className="scroll-x mt-2" role="group" aria-label="Preset tempoh">
            {YEAR_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={years === p}
                onClick={() => setYears(p)}
                className="chip min-h-[36px] justify-center px-3 tabular-nums"
              >
                {p}T
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-3">
            <input
              type="range"
              min={1}
              max={100}
              value={years}
              onChange={(e) => setYears(Number(e.target.value))}
              className="w-full"
              aria-label="Tempoh dalam tahun"
            />
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              value={years}
              onChange={(e) => setYears(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
              className="field w-[70px] shrink-0 px-2 text-center text-sm tabular-nums"
              aria-label="Tahun"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Skop Baki
            </span>
            <select
              value={scope}
              onChange={(e) => applyScopeBalance(e.target.value)}
              className="field text-sm"
            >
              <option value="ALL_OWNED">Semua Profil Milik</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              {sharedProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (VIEW ONLY)
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Baki Mula (RM)
            </span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              className="field text-sm tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Caruman Bulanan (RM)
            </span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={monthlyContrib}
              onChange={(e) => setMonthlyContrib(e.target.value)}
              className="field text-sm tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Kadar Dividen (sen/%)
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.05"
              min="0"
              max="30"
              value={ratePct}
              onChange={(e) => setRatePct(e.target.value)}
              className="field text-sm tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Kelas Zakat
            </span>
            <select
              value={zakatClass}
              onChange={(e) => setZakatClass(e.target.value as ZakatClass)}
              className="field text-sm"
            >
              <option value="A">Kelas A (Kasar)</option>
              <option value="B">Kelas B (Bersih -2.57%)</option>
            </select>
          </label>
          <div className="flex flex-col justify-center gap-0.5">
            <Switch checked={firstDay} onChange={setFirstDay} label="Carum pada 1hb" />
            <Switch checked={reinvest} onChange={setReinvest} label="Labur semula 100% dividen" />
          </div>
        </div>
      </section>

      {/* Collapsible table */}
      <section className="card overflow-hidden">
        <button
          type="button"
          aria-expanded={showTable}
          onClick={() => setShowTable((s) => !s)}
          className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-xs font-semibold"
        >
          <span>Jadual Tahun-demi-Tahun ({result.rows.length} baris)</span>
          <span className="inline-flex items-center gap-1" style={{ color: "var(--accent-text)" }}>
            {showTable ? "Tutup" : "Papar"}
            {showTable ? (
              <IconChevronUp size={16} stroke={2} aria-hidden="true" />
            ) : (
              <IconChevronDown size={16} stroke={2} aria-hidden="true" />
            )}
          </span>
        </button>
        {showTable && (
          <>
            <p
              className="border-t px-4 py-2 text-[11px] sm:hidden"
              style={{ borderColor: "var(--border-hairline)", color: "var(--text-secondary)" }}
            >
              Leret jadual ke kiri untuk lihat semua kolum.
            </p>
            <div
              className="max-h-96 overflow-auto overscroll-contain sm:border-t"
              style={{ borderColor: "var(--border-hairline)" }}
            >
            <table className="w-full min-w-[560px] text-left text-xs tabular-nums">
              <thead className="sticky top-0 z-10" style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-secondary)" }}>
                <tr>
                  <th className="px-3 py-2 font-medium">Tahun</th>
                  <th className="px-3 py-2 text-right font-medium">Modal Terkumpul</th>
                  <th className="px-3 py-2 text-right font-medium">Dividen Tahun</th>
                  <th className="px-3 py-2 text-right font-medium">Dividen Terkumpul</th>
                  <th className="px-3 py-2 text-right font-medium">Baki Akhir</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={r.year} className="border-t" style={{ borderColor: "var(--border-hairline)" }}>
                    <td className="px-3 py-2">T{r.year}</td>
                    <td className="px-3 py-2 text-right">{formatRm(r.cumulativeContributionRm, 0)}</td>
                    <td className="px-3 py-2 text-right" style={{ color: "var(--semantic-positive)" }}>
                      {formatRm(r.yearDividendRm, 0)}
                    </td>
                    <td className="px-3 py-2 text-right">{formatRm(r.cumulativeDividendRm, 0)}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatRm(r.endingBalanceRm, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
