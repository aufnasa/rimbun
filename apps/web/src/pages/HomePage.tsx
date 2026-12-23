import { useState } from "react";
import {
  IconBook2,
  IconChevronRight,
  IconLock,
  IconTrendingUp,
  IconUpload,
} from "@tabler/icons-react";
import { formatRm } from "../lib/format";
import type { ProfileData } from "../lib/types";

interface HomePageProps {
  profiles: ProfileData[];
  sharedProfiles: ProfileData[];
  zakatPayableRm: number;
  onOpenLedger: (ledgerId: string) => void;
  onNavigate: (tab: "ledgers" | "projection" | "settings") => void;
  onOpenReceipt: () => void;
}

export function HomePage({
  profiles,
  sharedProfiles,
  zakatPayableRm,
  onOpenLedger,
  onNavigate,
  onOpenReceipt,
}: HomePageProps) {
  const [scope, setScope] = useState<string>("ALL_OWNED");

  const visibleProfiles =
    scope === "ALL_OWNED"
      ? profiles
      : [...profiles, ...sharedProfiles].filter((p) => p.id === scope);

  const totalCash = visibleProfiles.reduce((s, p) => s + p.totalCashBalanceRm, 0);
  const totalCert = visibleProfiles.reduce((s, p) => s + p.totalCertValueRm, 0);
  const totalDividend = visibleProfiles.reduce((s, p) => s + p.estimatedDividendRm, 0);
  const allLedgers = visibleProfiles.flatMap((p) =>
    p.ledgers.map((l) => ({ ...l, profileName: p.name, permission: p.permission })),
  );
  // A shared (VIEW_ONLY) and read-only scope: hide write actions.
  const isSharedScope = sharedProfiles.some((p) => p.id === scope);

  return (
    <main className="pb-nav mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 pt-4">
      {/* Profile selector */}
      <div className="scroll-x" role="group" aria-label="Pilih profil">
        <button
          type="button"
          aria-pressed={scope === "ALL_OWNED"}
          onClick={() => setScope("ALL_OWNED")}
          className="chip"
        >
          Semua Profil Milik
        </button>
        {profiles.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={scope === p.id}
            onClick={() => setScope(p.id)}
            className="chip"
          >
            {p.name}
            {p.type === "CHILD" && (
              <span className="opacity-70">· Anak</span>
            )}
          </button>
        ))}
        {sharedProfiles.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={scope === p.id}
            onClick={() => setScope(p.id)}
            className="chip"
          >
            <IconLock size={14} stroke={1.8} aria-hidden="true" />
            {p.name}
          </button>
        ))}
      </div>

      {/* Hero KPI card */}
      <section className="card p-4 sm:p-5">
        <p className="text-[11px] font-medium uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
          Jumlah Baki Tunai Dana Harga Tetap
        </p>
        <h2 className="mt-1.5 text-[2rem] font-semibold leading-tight tracking-tight tabular-nums sm:text-3xl">
          {formatRm(totalCash)}
        </h2>
        <div
          className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums"
          style={{
            backgroundColor: "color-mix(in srgb, var(--semantic-positive) 12%, transparent)",
            color: "var(--semantic-positive)",
          }}
        >
          <IconTrendingUp size={14} stroke={2} aria-hidden="true" />
          +{formatRm(totalDividend)} anggaran dividen/FY
        </div>

        <div className={`mt-4 grid gap-2 ${isSharedScope ? "grid-cols-2" : "grid-cols-3"}`}>
          <MiniStat label="Sijil ASBF" value={formatRm(totalCert)} />
          <MiniStat label="Lejar Aktif" value={String(allLedgers.length)} />
          {!isSharedScope && (
            <MiniStat label="Zakat Kelas A" value={formatRm(zakatPayableRm)} accent />
          )}
        </div>
        {isSharedScope && (
          <p className="mt-2 text-[11px]" style={{ color: "var(--text-secondary)" }}>
            Zakat Kelas A dikira untuk profil milik sendiri sahaja. Skop ini ialah akses lihat sahaja.
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {!isSharedScope && (
            <>
              <button type="button" onClick={onOpenReceipt} className="btn btn-primary flex-1 basis-40">
                <IconUpload size={18} stroke={2} aria-hidden="true" />
                Muat Naik Resit
              </button>
              <button type="button" onClick={() => onNavigate("ledgers")} className="btn btn-secondary flex-1 basis-32">
                <IconBook2 size={18} stroke={1.8} aria-hidden="true" />
                Urus Lejar
              </button>
            </>
          )}
          {isSharedScope && (
            <button type="button" onClick={() => onNavigate("ledgers")} className="btn btn-secondary flex-1 basis-32">
              <IconBook2 size={18} stroke={1.8} aria-hidden="true" />
              Lihat Lejar
            </button>
          )}
          <button type="button" onClick={() => onNavigate("projection")} className="btn btn-secondary flex-1 basis-32">
            <IconTrendingUp size={18} stroke={1.8} aria-hidden="true" />
            Simulasi 1–100T
          </button>
        </div>
      </section>

      {/* Ledgers overview */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Pegangan Dana Semasa</h3>
          <button
            type="button"
            onClick={() => onNavigate("ledgers")}
            className="inline-flex min-h-[44px] items-center gap-0.5 text-xs font-semibold"
            style={{ color: "var(--accent-text)" }}
          >
            Lihat Semua
            <IconChevronRight size={16} stroke={2} aria-hidden="true" />
          </button>
        </div>

        {allLedgers.length === 0 ? (
          <div className="card p-6 text-center">
            <p className="text-sm font-medium">Belum ada lejar dana ditambah.</p>
            <p className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>
              Tambah mana-mana daripada 6 dana harga tetap (ASB, ASB2, ASB3 Didik, ASM, ASM2, ASM3).
            </p>
            <button
              type="button"
              onClick={() => onNavigate("ledgers")}
              className="btn btn-primary mt-4"
            >
              Tambah Lejar Pertama
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {allLedgers.map((l) => {
              const sharePct = totalCash > 0 ? (l.currentBalanceRm / totalCash) * 100 : 0;
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => onOpenLedger(l.id)}
                  className="card card-press p-4 text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: "var(--bg-elevated)",
                            color: "var(--accent-text)",
                          }}
                        >
                          {l.fundCode}
                        </span>
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: "var(--bg-elevated)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          Kelas {l.zakatClass}
                        </span>
                        {l.permission === "VIEW_ONLY" && (
                          <span
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            <IconLock size={11} stroke={2} aria-hidden="true" />
                            View only
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 truncate text-xs" style={{ color: "var(--text-secondary)" }}>
                        {l.profileName} · FY{l.fyEndYear}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="text-right tabular-nums">
                        <p className="text-base font-semibold">{formatRm(l.currentBalanceRm)}</p>
                        <p className="text-xs" style={{ color: "var(--semantic-positive)" }}>
                          +{formatRm(l.estimatedNetDividendRm)}
                        </p>
                      </div>
                      <IconChevronRight
                        size={18}
                        stroke={1.8}
                        style={{ color: "var(--text-secondary)" }}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                  <div
                    className="mt-3 h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--bg-elevated)" }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(sharePct, 0))}%`,
                        backgroundColor: "var(--semantic-positive)",
                      }}
                    />
                  </div>
                  <div
                    className="mt-1.5 flex justify-between text-[11px] tabular-nums"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <span>BMB Purata: {formatRm(l.averageBmbRm)}</span>
                    <span>{l.effectiveDividendRate.toFixed(2)} sen</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

function MiniStat({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div
      className="min-w-0 rounded-xl px-2.5 py-2.5"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <p className="truncate text-[10px] leading-tight" style={{ color: "var(--text-secondary)" }}>
        {label}
      </p>
      <p
        className="mt-1 text-[13px] font-semibold leading-tight tabular-nums"
        style={{ color: accent ? "var(--accent-text)" : "var(--text-primary)" }}
      >
        {value}
      </p>
    </div>
  );
}
