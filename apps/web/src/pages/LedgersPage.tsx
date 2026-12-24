import { useEffect, useState } from "react";
import {
  IconAdjustmentsHorizontal,
  IconArrowLeft,
  IconCertificate,
  IconChevronRight,
  IconLock,
  IconPlus,
  IconReceipt,
  IconSwitchHorizontal,
  IconTrash,
} from "@tabler/icons-react";
import { FUND_CATALOG, type FundCode, type FutureProjectionMode, type TxnType, type ZakatClass } from "@rimbun/finance-core";
import { api } from "../lib/api";
import { formatRm, isPositiveTxn, todayIso, txnTypeLabel } from "../lib/format";
import type { LedgerDetailResponse, ProfileData } from "../lib/types";
import { ConfirmDialog, MoneyInput, Sheet } from "../components/ui";

interface LedgersPageProps {
  profiles: ProfileData[];
  sharedProfiles: ProfileData[];
  selectedLedgerId: string | null;
  onSelectLedger: (id: string | null) => void;
  onRefresh: () => void;
}

export function LedgersPage({
  profiles,
  sharedProfiles,
  selectedLedgerId,
  onSelectLedger,
  onRefresh,
}: LedgersPageProps) {
  const allProfiles = [...profiles, ...sharedProfiles];
  const [activeProfileId, setActiveProfileId] = useState<string>(allProfiles[0]?.id ?? "");
  const [certToDelete, setCertToDelete] = useState<{ id: string; label: string } | null>(null);

  useEffect(() => {
    if (!activeProfileId && allProfiles[0]) {
      setActiveProfileId(allProfiles[0].id);
    }
  }, [allProfiles.length]);

  if (selectedLedgerId) {
    return (
      <LedgerDetailView
        ledgerId={selectedLedgerId}
        onBack={() => {
          onSelectLedger(null);
          onRefresh();
        }}
        onUpdated={onRefresh}
      />
    );
  }

  const activeProfile = allProfiles.find((p) => p.id === activeProfileId) ?? allProfiles[0];
  const isOwner = activeProfile?.permission === "OWNER";

  return (
    <main className="pb-nav mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 pt-4">
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Lejar &amp; Sijil ASBF</h2>
        <div className="scroll-x" role="group" aria-label="Pilih profil">
          {allProfiles.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={activeProfile?.id === p.id}
              onClick={() => setActiveProfileId(p.id)}
              className="chip"
            >
              {p.permission === "VIEW_ONLY" && (
                <IconLock size={14} stroke={1.8} aria-hidden="true" />
              )}
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {activeProfile && !isOwner && (
        <div
          className="flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-hairline)",
            color: "var(--text-secondary)",
          }}
        >
          <IconLock size={16} stroke={1.8} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Anda sedang melihat sub-profil kongsi <strong>{activeProfile.name}</strong> dalam mod{" "}
            <strong>lihat sahaja</strong>.
          </span>
        </div>
      )}

      {activeProfile && (
        <>
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Lejar Dana Harga Tetap</h3>
              {isOwner && (
                <AddLedgerForm
                  profileId={activeProfile.id}
                  existingFunds={activeProfile.ledgers.map((l) => l.fundCode)}
                  onCreated={onRefresh}
                />
              )}
            </div>

            {activeProfile.ledgers.length === 0 ? (
              <p
                className="card p-5 text-center text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                Tiada lejar lagi pada profil ini.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {activeProfile.ledgers.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => onSelectLedger(l.id)}
                    className="card card-press p-4 text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span
                          className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                          style={{ backgroundColor: "var(--bg-elevated)", color: "var(--accent-text)" }}
                        >
                          {l.fundCode}
                        </span>
                        <p className="mt-1.5 truncate text-sm font-medium">{l.fundName}</p>
                        <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                          Kelas {l.zakatClass} · {l.effectiveDividendRate.toFixed(2)} sen · Tamat {l.fyEndDay}/{l.fyEndMonth}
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
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Sijil Pembiayaan (ASBF)</h3>
              {isOwner && <AddCertificateForm profileId={activeProfile.id} onCreated={onRefresh} />}
            </div>

            {activeProfile.certificates.length === 0 ? (
              <p className="card p-5 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                Tiada sijil pembiayaan direkodkan.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {activeProfile.certificates.map((cert) => (
                  <article key={cert.id} className="card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span
                          className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                          style={{ backgroundColor: "var(--bg-elevated)", color: "var(--accent-text)" }}
                        >
                          {cert.fundCode} · ASBF
                        </span>
                        <p className="mt-1.5 truncate text-sm font-medium">{cert.label}</p>
                        <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                          Kelas {cert.zakatClass} · Mula {cert.startDate}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="text-base font-semibold">{formatRm(cert.certificateValueRm, 0)}</p>
                        <p className="text-xs" style={{ color: "var(--semantic-positive)" }}>
                          +{formatRm(cert.estimatedNetDividendRm)}/FY
                        </p>
                      </div>
                    </div>
                    {isOwner && (
                      <div
                        className="mt-2 flex justify-end border-t pt-1"
                        style={{ borderColor: "var(--border-hairline)" }}
                      >
                        <button
                          type="button"
                          onClick={() => setCertToDelete({ id: cert.id, label: cert.label })}
                          className="icon-btn icon-btn-danger"
                          aria-label={`Padam sijil ${cert.label}`}
                        >
                          <IconTrash size={18} stroke={1.8} />
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={certToDelete !== null}
        title="Padam Sijil"
        message={certToDelete ? `Padam sijil "${certToDelete.label}"? Tindakan ini kekal.` : ""}
        onClose={() => setCertToDelete(null)}
        onConfirm={async () => {
          if (!certToDelete) return;
          const target = certToDelete;
          setCertToDelete(null);
          await api.deleteCertificate(target.id);
          onRefresh();
        }}
      />
    </main>
  );
}

function AddLedgerForm({
  profileId,
  existingFunds,
  onCreated,
}: {
  profileId: string;
  existingFunds: FundCode[];
  onCreated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const available = FUND_CATALOG.filter((f) => !existingFunds.includes(f.code));
  const [fundCode, setFundCode] = useState<FundCode>(available[0]?.code ?? "ASB");
  const [zakatClass, setZakatClass] = useState<ZakatClass>("A");
  const [monthlyTargetRm, setMonthlyTargetRm] = useState("0");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (available.length === 0) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.createLedger(profileId, {
        fundCode,
        zakatClass,
        monthlyTargetRm: Number(monthlyTargetRm) || 0,
      });
      setOpen(false);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mencipta lejar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFundCode(available[0].code);
          setOpen(true);
        }}
        className="btn btn-primary min-h-[40px] px-3 text-xs"
      >
        <IconPlus size={16} stroke={2.2} aria-hidden="true" />
        Tambah Lejar
      </button>

      <Sheet open={open} title="Tambah Lejar Dana" onClose={() => setOpen(false)}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 pt-1">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Dana
            </span>
            <select
              value={fundCode}
              onChange={(e) => setFundCode(e.target.value as FundCode)}
              className="field"
            >
              {available.map((f) => (
                <option key={f.code} value={f.code}>
                  {f.code} — {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Kelas Zakat
            </span>
            <select
              value={zakatClass}
              onChange={(e) => setZakatClass(e.target.value as ZakatClass)}
              className="field"
            >
              <option value="A">Kelas A (Kasar — urus zakat sendiri)</option>
              <option value="B">Kelas B (Bersih — zakat dividen -2.57%)</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Sasaran caruman bulanan (RM)
            </span>
            <MoneyInput
              placeholder="0"
              value={monthlyTargetRm}
              onChange={setMonthlyTargetRm}
              className="field tabular-nums"
            />
          </label>
          {error && (
            <p className="text-xs" style={{ color: "var(--semantic-negative)" }}>
              {error}
            </p>
          )}
          <div className="mt-1 flex gap-2">
            <button type="button" onClick={() => setOpen(false)} className="btn btn-secondary flex-1">
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary flex-1">
              {saving ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </Sheet>
    </>
  );
}

function AddCertificateForm({ profileId, onCreated }: { profileId: string; onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [fundCode, setFundCode] = useState<FundCode>("ASB");
  const [label, setLabel] = useState("Sijil ASBF 1");
  const [valueRm, setValueRm] = useState("100000");
  const [startDate, setStartDate] = useState(todayIso());
  const [zakatClass, setZakatClass] = useState<ZakatClass>("A");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.createCertificate({
        profileId,
        fundCode,
        label,
        certificateValueRm: Number(valueRm),
        startDate,
        zakatClass,
      });
      setOpen(false);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambah sijil.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-secondary min-h-[40px] px-3 text-xs"
      >
        <IconCertificate size={16} stroke={1.9} aria-hidden="true" />
        Sijil ASBF
      </button>

      <Sheet open={open} title="Tambah Sijil Pembiayaan (ASBF)" onClose={() => setOpen(false)}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 pt-1">
          <input
            type="text"
            required
            placeholder="Label sijil"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="field"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={fundCode}
              onChange={(e) => setFundCode(e.target.value as FundCode)}
              className="field"
              aria-label="Dana"
            >
              {FUND_CATALOG.map((f) => (
                <option key={f.code} value={f.code}>
                  {f.code}
                </option>
              ))}
            </select>
            <select
              value={zakatClass}
              onChange={(e) => setZakatClass(e.target.value as ZakatClass)}
              className="field"
              aria-label="Kelas Zakat"
            >
              <option value="A">Kelas A</option>
              <option value="B">Kelas B</option>
            </select>
          </div>
          <MoneyInput
            required
            placeholder="Nilai Sijil (RM)"
            value={valueRm}
            onChange={setValueRm}
            className="field tabular-nums"
          />
          <input
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="field tabular-nums"
            aria-label="Tarikh mula"
          />
          {error && (
            <p className="text-xs" style={{ color: "var(--semantic-negative)" }}>
              {error}
            </p>
          )}
          <div className="mt-1 flex gap-2">
            <button type="button" onClick={() => setOpen(false)} className="btn btn-secondary flex-1">
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary flex-1">
              {saving ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </Sheet>
    </>
  );
}

function LedgerDetailView({
  ledgerId,
  onBack,
  onUpdated,
}: {
  ledgerId: string;
  onBack: () => void;
  onUpdated: () => void;
}) {
  const [detail, setDetail] = useState<LedgerDetailResponse | null>(null);
  const [fyEndYear, setFyEndYear] = useState<number | undefined>(undefined);
  const [futureMode, setFutureMode] = useState<FutureProjectionMode>("CONSERVATIVE");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [error, setError] = useState("");
  const [txnToDelete, setTxnToDelete] = useState<{ id: string; label: string } | null>(null);

  // Quick txn form
  const [txnType, setTxnType] = useState<TxnType>("DEPOSIT");
  const [amountRm, setAmountRm] = useState("");
  const [txnDate, setTxnDate] = useState(todayIso());
  const [notes, setNotes] = useState("");

  const load = async (yearOverride?: number, modeOverride?: FutureProjectionMode) => {
    try {
      const res = await api.getLedgerTransactions(ledgerId, {
        fyEndYear: yearOverride ?? fyEndYear,
        futureMode: modeOverride ?? futureMode,
      });
      setDetail(res);
      if (fyEndYear === undefined) setFyEndYear(res.fyEndYear);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuatkan lejar.");
    }
  };

  useEffect(() => {
    void load();
  }, [ledgerId]);

  if (error) {
    return (
      <main className="pb-nav mx-auto max-w-4xl px-4 pt-4">
        <button type="button" onClick={onBack} className="btn btn-ghost -ml-2 px-2 text-xs">
          <IconArrowLeft size={18} stroke={1.9} aria-hidden="true" />
          Kembali ke Lejar
        </button>
        <p className="mt-4 text-sm" style={{ color: "var(--semantic-negative)" }}>
          {error}
        </p>
      </main>
    );
  }

  if (!detail) {
    return (
      <main
        className="pb-nav mx-auto max-w-4xl px-4 pt-5 text-sm"
        style={{ color: "var(--text-secondary)" }}
      >
        Memuatkan pecahan BMB...
      </main>
    );
  }

  const { ledger, bmb, transactions } = detail;
  const isOwner = ledger.permission === "OWNER";

  const handleAddTxn = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createTransaction(ledgerId, {
      txnType,
      amountRm: Number(amountRm),
      txnDate,
      notes: notes.trim() || null,
    });
    setAmountRm("");
    setNotes("");
    await load();
    onUpdated();
  };

  const handleToggleClass = async () => {
    const nextClass: ZakatClass = ledger.zakatClass === "A" ? "B" : "A";
    await api.updateLedger(ledgerId, { zakatClass: nextClass });
    await load();
    onUpdated();
  };

  return (
    <main className="pb-nav mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 pt-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="btn btn-ghost -ml-2 px-2 text-xs">
          <IconArrowLeft size={18} stroke={1.9} aria-hidden="true" />
          Kembali
        </button>
        <div className="flex items-center gap-1.5">
          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="icon-btn icon-btn-bordered"
                aria-label="Tetapan lejar (kadar dividen & sasaran bulanan)"
              >
                <IconAdjustmentsHorizontal size={18} stroke={1.8} />
              </button>
              <button
                type="button"
                onClick={() => void handleToggleClass()}
                className="icon-btn icon-btn-bordered"
                aria-label={`Tukar ke Kelas ${ledger.zakatClass === "A" ? "B" : "A"}`}
              >
                <IconSwitchHorizontal size={18} stroke={1.8} />
              </button>
            </>
          )}
          <span
            className="rounded-lg px-2.5 py-1 text-xs font-semibold"
            style={{ backgroundColor: "var(--bg-elevated)", color: "var(--accent-text)" }}
          >
            {ledger.fundCode} · Kelas {ledger.zakatClass}
          </span>
        </div>
      </div>

      {/* Summary header */}
      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              {ledger.fundName} · Tetingkap FY {bmb.fyStartLabel} → {bmb.fyEndLabel}
            </p>
            <h2 className="mt-1 text-2xl font-semibold tabular-nums">{formatRm(bmb.endingBalance)}</h2>
          </div>
          <div className="text-right tabular-nums">
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Anggaran Dividen Bersih ({ledger.effectiveDividendRate.toFixed(2)} sen)
            </p>
            <p className="text-xl font-semibold" style={{ color: "var(--semantic-positive)" }}>
              {formatRm(bmb.netDividend)}
            </p>
            {ledger.zakatClass === "B" && (
              <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                Kasar: {formatRm(bmb.grossDividend)} · Potongan -2.57%: {formatRm(bmb.zakatDeductedAutomatically)}
              </p>
            )}
          </div>
        </div>

        <div
          className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3 text-xs"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <span style={{ color: "var(--text-secondary)" }}>
            Purata BMB:{" "}
            <strong className="tabular-nums" style={{ color: "var(--text-primary)" }}>
              {formatRm(bmb.averageBmb)}
            </strong>
          </span>
          <span className="mx-1 h-4 w-px" style={{ backgroundColor: "var(--border-hairline)" }} aria-hidden="true" />
          <select
            value={fyEndYear ?? detail.fyEndYear}
            onChange={(e) => {
              const yr = Number(e.target.value);
              setFyEndYear(yr);
              void load(yr, futureMode);
            }}
            className="field min-h-[36px] w-auto py-1 text-xs tabular-nums"
            aria-label="Tahun kewangan"
          >
            {[detail.fyEndYear - 2, detail.fyEndYear - 1, detail.fyEndYear, detail.fyEndYear + 1].map((yr) => (
              <option key={yr} value={yr}>
                FY {yr}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              const next: FutureProjectionMode = futureMode === "CONSERVATIVE" ? "CONSISTENT" : "CONSERVATIVE";
              setFutureMode(next);
              void load(fyEndYear, next);
            }}
            className="btn btn-secondary min-h-[36px] px-2.5 text-xs"
          >
            Mod: {futureMode === "CONSERVATIVE" ? "Konservatif" : `Konsisten (+${formatRm(ledger.monthlyTargetRm, 0)}/bln)`}
          </button>
        </div>
      </section>

      {/* Quick Add Transaction (Owner only) */}
      {isOwner && (
        <form
          onSubmit={handleAddTxn}
          className="card grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-5"
        >
          <select
            value={txnType}
            onChange={(e) => setTxnType(e.target.value as TxnType)}
            className="field col-span-2 text-sm sm:col-span-1"
            aria-label="Jenis transaksi"
          >
            <option value="DEPOSIT">Caruman</option>
            <option value="WITHDRAWAL">Pengeluaran</option>
            <option value="ZAKAT_PAYMENT">Bayaran Zakat</option>
            <option value="OPENING_BALANCE">Baki Awal</option>
            <option value="DIVIDEND_REINVEST">Dividen</option>
          </select>
          <MoneyInput
            required
            placeholder="RM"
            value={amountRm}
            onChange={setAmountRm}
            ariaLabel="Jumlah RM"
          />
          <input
            type="date"
            required
            value={txnDate}
            onChange={(e) => setTxnDate(e.target.value)}
            className="field col-span-1 tabular-nums"
            aria-label="Tarikh transaksi"
          />
          <input
            type="text"
            placeholder="Nota"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="field col-span-1 sm:col-span-1"
            aria-label="Nota"
          />
          <button type="submit" className="btn btn-primary col-span-2 sm:col-span-1">
            <IconPlus size={18} stroke={2.2} aria-hidden="true" />
            Rekod
          </button>
        </form>
      )}

      {isOwner && (
        <LedgerSettingsSheet
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          ledgerId={ledgerId}
          defaultRate={ledger.defaultDividendRate}
          customRate={ledger.customDividendRate}
          monthlyTargetRm={ledger.monthlyTargetRm}
          onSaved={async () => {
            await load();
            onUpdated();
          }}
        />
      )}

      {/* 12-month BMB table */}
      <section className="card overflow-hidden">
        <div
          className="border-b px-4 py-3"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <h3 className="text-sm font-semibold">Pecahan Baki Minimum Bulanan (12 Bulan)</h3>
          <p className="mt-1 text-[11px] sm:hidden" style={{ color: "var(--text-secondary)" }}>
            Leret jadual ke kiri untuk lihat semua kolum.
          </p>
        </div>
        <div className="overflow-x-auto overscroll-contain">
          <table className="w-full text-left text-xs tabular-nums">
            <thead style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-secondary)" }}>
              <tr>
                <th className="px-4 py-2 font-medium">Bulan</th>
                <th className="px-4 py-2 text-right font-medium">Baki Mula</th>
                <th className="px-4 py-2 text-right font-medium">BMB</th>
                <th className="px-4 py-2 text-right font-medium">Baki Akhir</th>
              </tr>
            </thead>
            <tbody>
              {bmb.months.map((m) => (
                <tr key={m.label} className="border-t" style={{ borderColor: "var(--border-hairline)" }}>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    {m.label}
                    {m.isProjected && (
                      <span className="ml-1.5 text-[10px]" style={{ color: "var(--text-secondary)" }}>
                        Unjuran
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right" style={{ color: "var(--text-secondary)" }}>
                    {formatRm(m.openingBalance)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold" style={{ color: "var(--accent-text)" }}>
                    {formatRm(m.minBalance)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right">{formatRm(m.closingBalance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Transactions history */}
      <section className="card overflow-hidden">
        <div
          className="border-b px-4 py-3"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <h3 className="text-sm font-semibold">Sejarah Transaksi ({transactions.length})</h3>
        </div>
        {transactions.length === 0 ? (
          <p className="p-4 text-xs" style={{ color: "var(--text-secondary)" }}>
            Belum ada transaksi direkodkan.
          </p>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--border-hairline)" }}>
            {transactions.map((t) => {
              const pos = isPositiveTxn(t.txnType);
              const amountColor = pos ? "var(--semantic-positive)" : "var(--semantic-negative)";
              return (
                <div key={t.id} className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {txnTypeLabel(t.txnType)}
                      {t.referenceNo && (
                        <span className="ml-2 font-normal" style={{ color: "var(--text-secondary)" }}>
                          #{t.referenceNo}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 truncate tabular-nums" style={{ color: "var(--text-secondary)" }}>
                      {t.txnDate}
                      {t.notes ? ` · ${t.notes}` : ""}
                    </p>
                    {t.receiptUrl && (
                      <a
                        href={t.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 font-medium"
                        style={{ color: "var(--accent-text)" }}
                      >
                        <IconReceipt size={14} stroke={1.8} aria-hidden="true" />
                        Lihat resit
                      </a>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="font-semibold tabular-nums" style={{ color: amountColor }}>
                      {pos ? "+" : "-"}
                      {formatRm(t.amountRm)}
                    </span>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() =>
                          setTxnToDelete({
                            id: t.id,
                            label: `${txnTypeLabel(t.txnType)} ${t.txnDate} (${formatRm(t.amountRm)})`,
                          })
                        }
                        className="icon-btn icon-btn-danger h-10 w-10"
                        aria-label={`Padam transaksi ${txnTypeLabel(t.txnType)} ${t.txnDate}`}
                      >
                        <IconTrash size={17} stroke={1.8} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={txnToDelete !== null}
        title="Padam Transaksi"
        message={txnToDelete ? `Padam transaksi ${txnToDelete.label}? Tindakan ini kekal.` : ""}
        onClose={() => setTxnToDelete(null)}
        onConfirm={async () => {
          if (!txnToDelete) return;
          const target = txnToDelete;
          setTxnToDelete(null);
          await api.deleteTransaction(ledgerId, target.id);
          await load();
          onUpdated();
        }}
      />
    </main>
  );
}

function LedgerSettingsSheet({
  open,
  onClose,
  ledgerId,
  defaultRate,
  customRate,
  monthlyTargetRm,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  ledgerId: string;
  defaultRate: number;
  customRate: number | null;
  monthlyTargetRm: number;
  onSaved: () => Promise<void> | void;
}) {
  const [rate, setRate] = useState("");
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setRate(customRate !== null ? String(customRate) : "");
      setTarget(String(monthlyTargetRm));
      setError("");
    }
  }, [open, customRate, monthlyTargetRm]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRate = rate.trim() === "" ? null : Number(rate);
    const parsedTarget = Number(target);
    if (parsedRate !== null && (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 50)) {
      setError("Kadar dividen mesti antara 0 dan 50.");
      return;
    }
    if (!Number.isFinite(parsedTarget) || parsedTarget < 0) {
      setError("Sasaran bulanan mesti 0 atau lebih.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api.updateLedger(ledgerId, {
        customDividendRate: parsedRate,
        monthlyTargetRm: parsedTarget,
      });
      onClose();
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan tetapan lejar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} title="Tetapan Lejar" onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 pt-1">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Kadar dividen tersuai (sen/%). Kosongkan untuk guna kadar default {defaultRate.toFixed(2)}%.
          </span>
          <input
            type="number"
            inputMode="decimal"
            step="0.05"
            min="0"
            max="50"
            placeholder={defaultRate.toFixed(2)}
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            className="field tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Sasaran caruman bulanan (RM) untuk mod Konsisten
          </span>
          <MoneyInput
            value={target}
            onChange={setTarget}
            className="field tabular-nums"
          />
        </label>
        {error && (
          <p className="text-xs" style={{ color: "var(--semantic-negative)" }}>
            {error}
          </p>
        )}
        <div className="mt-1 flex gap-2">
          <button type="button" onClick={onClose} className="btn btn-secondary flex-1">
            Batal
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary flex-1">
            {saving ? "Menyimpan..." : "Simpan"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
