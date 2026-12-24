import { useMemo, useState } from "react";
import { IconChevronDown, IconChevronUp, IconDownload } from "@tabler/icons-react";
import { calculateProjection, projectionRowsToCsv, type ZakatClass } from "@rimbun/finance-core";
import { StackedAreaChart } from "../components/StackedAreaChart";
import { MoneyInput, Switch } from "../components/ui";
import { downloadCsv, formatRm } from "../lib/format";
import type { ProfileData } from "../lib/types";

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
          <h2 className="text-lg font-semibold">Unjuran Pertumbuhan</h2>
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
            <label htmlFor="projection-years" className="text-xs font-semibold">
              Tempoh
            </label>
            <output
              htmlFor="projection-years"
              className="text-xs font-semibold tabular-nums"
              style={{ color: "var(--accent-text)" }}
            >
              {years} Tahun
            </output>
          </div>
          <input
            id="projection-years"
            type="range"
            min={1}
            max={100}
            step={1}
            value={years}
            onChange={(e) => setYears(Number(e.target.value))}
            className="mt-2 w-full"
            aria-label="Tempoh dalam tahun"
          />
          <div className="flex justify-between text-[11px] tabular-nums" style={{ color: "var(--text-secondary)" }}>
            <span>1 Tahun</span>
            <span>100 Tahun</span>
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
                  {p.name} (Lihat sahaja)
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Baki Mula (RM)
            </span>
            <MoneyInput
              value={initialBalance}
              onChange={setInitialBalance}
              className="field text-sm tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Caruman Bulanan (RM)
            </span>
            <MoneyInput
              value={monthlyContrib}
              onChange={setMonthlyContrib}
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

      {/* Collapsible yearly table */}
      <section className="card overflow-hidden">
        <button
          type="button"
          aria-expanded={showTable}
          aria-controls="projection-yearly"
          onClick={() => setShowTable((s) => !s)}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold"
        >
          <span className="min-w-0">Jadual Tahun-demi-Tahun</span>
          <span
            className="inline-flex shrink-0 items-center gap-1 text-xs"
            style={{ color: "var(--accent-text)" }}
          >
            {showTable ? "Tutup" : "Papar"}
            {showTable ? (
              <IconChevronUp size={18} stroke={2} aria-hidden="true" />
            ) : (
              <IconChevronDown size={18} stroke={2} aria-hidden="true" />
            )}
          </span>
        </button>
        {showTable && (
          <div
            id="projection-yearly"
            className="border-t"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            {/* Phone: stacked rows, no horizontal scroll. */}
            <ul className="divide-y sm:hidden">
              {result.rows.map((r) => (
                <li
                  key={r.year}
                  className="px-4 py-3"
                  style={{ borderColor: "var(--border-hairline)" }}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-xs font-semibold">Tahun {r.year}</span>
                    <span className="text-sm font-semibold tabular-nums">
                      {formatRm(r.endingBalanceRm, 0)}
                    </span>
                  </div>
                  <dl className="mt-2 grid grid-cols-3 gap-2">
                    <div className="min-w-0">
                      <dt className="text-[10px] leading-tight" style={{ color: "var(--text-secondary)" }}>
                        Modal
                      </dt>
                      <dd className="mt-0.5 text-[11px] leading-tight tabular-nums">
                        {formatRm(r.cumulativeContributionRm, 0)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] leading-tight" style={{ color: "var(--text-secondary)" }}>
                        Dividen Tahun
                      </dt>
                      <dd
                        className="mt-0.5 text-[11px] leading-tight tabular-nums"
                        style={{ color: "var(--semantic-positive)" }}
                      >
                        {formatRm(r.yearDividendRm, 0)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] leading-tight" style={{ color: "var(--text-secondary)" }}>
                        Dividen Terkumpul
                      </dt>
                      <dd className="mt-0.5 text-[11px] leading-tight tabular-nums">
                        {formatRm(r.cumulativeDividendRm, 0)}
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>

            {/* Tablet and desktop: full table with sticky header. */}
            <div className="hidden sm:block sm:max-h-[28rem] sm:overflow-auto sm:overscroll-contain">
              <table className="w-full text-left text-xs tabular-nums">
                <thead
                  className="sticky top-0 z-10"
                  style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-secondary)" }}
                >
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Tahun</th>
                    <th className="px-4 py-2.5 text-right font-medium">Modal Terkumpul</th>
                    <th className="px-4 py-2.5 text-right font-medium">Dividen Tahun</th>
                    <th className="px-4 py-2.5 text-right font-medium">Dividen Terkumpul</th>
                    <th className="px-4 py-2.5 text-right font-medium">Baki Akhir</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((r) => (
                    <tr key={r.year} className="border-t" style={{ borderColor: "var(--border-hairline)" }}>
                      <td className="px-4 py-2.5">Tahun {r.year}</td>
                      <td className="px-4 py-2.5 text-right">{formatRm(r.cumulativeContributionRm, 0)}</td>
                      <td
                        className="px-4 py-2.5 text-right"
                        style={{ color: "var(--semantic-positive)" }}
                      >
                        {formatRm(r.yearDividendRm, 0)}
                      </td>
                      <td className="px-4 py-2.5 text-right">{formatRm(r.cumulativeDividendRm, 0)}</td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {formatRm(r.endingBalanceRm, 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
