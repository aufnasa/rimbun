import { useEffect, useState } from "react";
import { IconCamera, IconCheck, IconInfoCircle, IconLoader2 } from "@tabler/icons-react";
import type { TxnType } from "@rimbun/finance-core";
import { api } from "../lib/api";
import { todayIso } from "../lib/format";
import { compressReceiptFile } from "../lib/imageCompress";
import type { ProfileData } from "../lib/types";
import { Sheet } from "./ui";

interface ReceiptModalProps {
  open: boolean;
  profiles: ProfileData[];
  onClose: () => void;
  onSaved: () => void;
}

export function ReceiptModal({ open, profiles, onClose, onSaved }: ReceiptModalProps) {
  const ownedProfiles = profiles.filter((p) => p.permission === "OWNER");
  const allLedgers = ownedProfiles.flatMap((p) =>
    p.ledgers.map((l) => ({
      ...l,
      profileName: p.name,
    })),
  );

  const [fileName, setFileName] = useState("");
  const [compressInfo, setCompressInfo] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [aiStatus, setAiStatus] = useState<"IDLE" | "SUCCESS" | "FAILED">("IDLE");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);

  const [ledgerId, setLedgerId] = useState("");
  const [txnType, setTxnType] = useState<TxnType>("DEPOSIT");
  const [amountRm, setAmountRm] = useState("");
  const [txnDate, setTxnDate] = useState(todayIso());
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setError("");
      if (!ledgerId && allLedgers[0]) {
        setLedgerId(allLedgers[0].id);
      }
    }
  }, [open, allLedgers.length]);

  const isFirstDay = txnDate.endsWith("-01");

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setExtracting(true);
    setAiStatus("IDLE");
    setFileName(file.name);

    try {
      const compressed = await compressReceiptFile(file);
      setCompressInfo(
        `${(file.size / 1024).toFixed(0)}KB → ${(compressed.size / 1024).toFixed(0)}KB`,
      );
      const res = await api.extractReceipt(compressed);
      setReceiptId(res.receiptId);
      setAiStatus(res.aiStatus);

      if (res.aiStatus === "SUCCESS" && res.extracted) {
        setConfidence(res.extracted.confidence);
        if (res.extracted.fund_code) {
          const matched = allLedgers.find((l) => l.fundCode === res.extracted?.fund_code);
          if (matched) setLedgerId(matched.id);
        }
        if (res.extracted.txn_type) {
          setTxnType(res.extracted.txn_type);
        }
        if (res.extracted.amount_rm !== null) {
          setAmountRm(String(res.extracted.amount_rm));
        }
        if (res.extracted.txn_date) {
          setTxnDate(res.extracted.txn_date);
        }
        if (res.extracted.reference_no) {
          setReferenceNo(res.extracted.reference_no);
        }
      }
    } catch (err) {
      setAiStatus("FAILED");
      setError(err instanceof Error ? err.message : "Gagal memuat naik resit.");
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ledgerId) {
      setError("Sila tambah lejar dana terlebih dahulu sebelum merekod transaksi.");
      return;
    }
    const amt = Number(amountRm);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Masukkan jumlah RM yang sah.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await api.createTransaction(ledgerId, {
        txnType,
        amountRm: amt,
        txnDate,
        referenceNo: referenceNo.trim() || null,
        notes: notes.trim() || null,
        receiptId,
      });
      // Reset fields
      setFileName("");
      setCompressInfo("");
      setAiStatus("IDLE");
      setConfidence(null);
      setReceiptId(null);
      setAmountRm("");
      setReferenceNo("");
      setNotes("");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan transaksi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} title="Muat Naik Resit / Rekod Transaksi" onClose={onClose}>
      {/* Receipt upload area */}
      <label
        className="mt-2 flex min-h-[104px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed p-4 text-center transition-transform active:scale-[0.985]"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-hairline)",
        }}
      >
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          capture="environment"
          className="hidden"
          onChange={(e) => void handleFileChange(e.target.files?.[0])}
        />
        {extracting ? (
          <IconLoader2
            size={26}
            stroke={1.8}
            className="animate-spin"
            style={{ color: "var(--accent-text)" }}
            aria-hidden="true"
          />
        ) : (
          <IconCamera size={26} stroke={1.8} style={{ color: "var(--accent-text)" }} aria-hidden="true" />
        )}
        <span className="text-sm font-medium" style={{ color: "var(--accent-text)" }}>
          {extracting ? "Memproses resit dengan Workers AI..." : "Pilih atau tangkap gambar resit"}
        </span>
        <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
          {fileName
            ? `${fileName} ${compressInfo ? `(${compressInfo})` : ""}`
            : "JPEG, PNG, WebP atau PDF · Mampatan automatik < 500KB"}
        </span>
      </label>

      {aiStatus === "SUCCESS" && (
        <div
          className="mt-3 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs"
          style={{
            backgroundColor: "rgba(14, 203, 129, 0.1)",
            borderColor: "rgba(14, 203, 129, 0.4)",
            color: "var(--semantic-positive)",
          }}
        >
          <IconCheck size={16} stroke={2} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Auto-fill AI berjaya{confidence !== null ? ` (${Math.round(confidence * 100)}% keyakinan)` : ""}.
            Sila semak tarikh (1hb vs selepas 1hb) dan jumlah sebelum simpan.
          </span>
        </div>
      )}

      {aiStatus === "FAILED" && (
        <div
          className="mt-3 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs"
          style={{
            backgroundColor: "rgba(252, 213, 53, 0.1)",
            borderColor: "rgba(252, 213, 53, 0.35)",
            color: "var(--accent-text)",
          }}
        >
          <IconInfoCircle size={16} stroke={1.9} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Fail resit disimpan dalam R2. Ekstraksi AI tidak tersedia — sila lengkapkan borang secara manual.
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
        {allLedgers.length === 0 && (
          <p
            className="rounded-lg border px-3 py-2.5 text-xs"
            style={{ borderColor: "var(--semantic-negative)", color: "var(--semantic-negative)" }}
          >
            Tiada lejar dana lagi. Sila cipta sekurang-kurangnya satu lejar di tab <strong>Lejar</strong> terlebih dahulu.
          </p>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Profil &amp; Lejar Dana
          </span>
          <select
            value={ledgerId}
            onChange={(e) => setLedgerId(e.target.value)}
            className="field text-sm"
          >
            {allLedgers.map((l) => (
              <option key={l.id} value={l.id}>
                {l.profileName} · {l.fundCode} (Kelas {l.zakatClass})
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Jenis Transaksi
            </span>
            <select
              value={txnType}
              onChange={(e) => setTxnType(e.target.value as TxnType)}
              className="field text-sm"
            >
              <option value="DEPOSIT">Caruman</option>
              <option value="WITHDRAWAL">Pengeluaran</option>
              <option value="ZAKAT_PAYMENT">Bayaran Zakat</option>
              <option value="OPENING_BALANCE">Baki Awal</option>
              <option value="DIVIDEND_REINVEST">Dividen Dilabur Semula</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Jumlah (RM)
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              required
              placeholder="500.00"
              value={amountRm}
              onChange={(e) => setAmountRm(e.target.value)}
              className="field text-sm tabular-nums"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Tarikh Transaksi
            </span>
            <input
              type="date"
              required
              value={txnDate}
              onChange={(e) => setTxnDate(e.target.value)}
              className="field text-sm tabular-nums"
            />
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              No. Rujukan (Pilihan)
            </span>
            <input
              type="text"
              placeholder="REF..."
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              className="field text-sm"
            />
          </label>
        </div>

        {txnType === "DEPOSIT" && (
          <p className="text-[11px]" style={{ color: isFirstDay ? "var(--semantic-positive)" : "var(--text-secondary)" }}>
            {isFirstDay
              ? "Tarikh 1hb: Caruman ini menaikkan BMB bulan semasa serta-merta."
              : "Selepas 1hb: Caruman ini hanya menaikkan BMB bermula bulan berikutnya."}
          </p>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Nota (Pilihan)
          </span>
          <input
            type="text"
            placeholder="Cth. Caruman gaji bulanan"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="field text-sm"
          />
        </label>

        {error && (
          <p className="text-xs" style={{ color: "var(--semantic-negative)" }}>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving || extracting || allLedgers.length === 0}
          className="btn btn-primary mt-1 w-full"
        >
          {saving ? "Menyimpan..." : "Simpan Transaksi"}
        </button>
      </form>
    </Sheet>
  );
}
