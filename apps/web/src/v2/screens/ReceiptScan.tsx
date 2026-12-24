import { useRef, useState } from "react";
import {
  IconCamera,
  IconInfoCircle,
  IconSparkles,
  IconUpload,
} from "@tabler/icons-react";
import { api } from "../../lib/api";
import { compressReceiptFile } from "../../lib/imageCompress";
import type { FundCode } from "@rimbun/finance-core";
import { ActionBar, PageNote, ScreenHeader } from "../components";
import { useI18n } from "../i18n";

import "./ledger.css";
export interface ReceiptScanResult {
  receiptId: string;
  aiStatus: "SUCCESS" | "FAILED";
  previewUrl?: string;
  extracted?: {
    fundCode?: FundCode | null;
    txnType?: "DEPOSIT" | "WITHDRAWAL" | null;
    amountRm?: number | null;
    txnDate?: string | null;
    referenceNo?: string | null;
  };
}

const BARCODE_BARS = Array.from({ length: 28 }, (_, index) => ({
  width: [1, 2, 1, 3, 1, 2, 1, 1][index % 8],
  height: index % 3 === 0 ? 10 : 8,
}));

function ReceiptIllustration() {
  const { t } = useI18n();
  return (
    <div className="scanner-receipt">
      <div className="scanner-receipt__bar" />
      <div className="scanner-receipt__fund">ASB</div>
      <div className="scanner-receipt__fundname">Amanah Saham Bumiputera</div>
      <div className="scanner-receipt__rule" />
      <div className="scanner-receipt__type">{t("CARUMAN")}</div>
      <div className="scanner-receipt__amount">RM1,500.00</div>
      <div className="scanner-receipt__rule" style={{ marginTop: 8 }} />
      <div className="scanner-receipt__label" style={{ marginTop: 12 }}>
        {t("Tarikh")}
      </div>
      <div className="scanner-receipt__value">{t("01 Dis 2026")}</div>
      <div className="scanner-receipt__label" style={{ marginTop: 8 }}>
        {t("Rujukan")}
      </div>
      <div className="scanner-receipt__value">TRX-ASB-202612</div>
      <div className="scanner-receipt__barcode" aria-hidden="true">
        {BARCODE_BARS.map((bar, index) => (
          <span
            key={index}
            style={{ width: bar.width, height: bar.height }}
          />
        ))}
      </div>
    </div>
  );
}

export function ReceiptScanScreen({
  onBack,
  onExtracted,
}: {
  onBack: () => void;
  onExtracted: (result: ReceiptScanResult) => void;
}) {
  const { t } = useI18n();
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    if (file.size > 5 * 1024 * 1024) {
      setError(t("Saiz fail terlalu besar. Maksimum 5MB."));
      return;
    }
    setProcessing(true);
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(file.type.startsWith("image/") ? objectUrl : null);
    try {
      const compressed = await compressReceiptFile(file);
      if (compressed.size > 5 * 1024 * 1024) {
        setError(t("Saiz fail terlalu besar. Maksimum 5MB."));
        return;
      }
      const result = await api.extractReceipt(compressed);
      onExtracted({
        receiptId: result.receiptId,
        aiStatus: result.aiStatus,
        previewUrl: file.type.startsWith("image/") ? objectUrl : undefined,
        extracted: result.extracted
          ? {
              fundCode: result.extracted.fund_code,
              txnType: result.extracted.txn_type,
              amountRm: result.extracted.amount_rm,
              txnDate: result.extracted.txn_date,
              referenceNo: result.extracted.reference_no,
            }
          : undefined,
      });
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      setPreviewUrl(null);
      setError(err instanceof Error ? err.message : t("Gagal memuat naik resit."));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <>
      <ScreenHeader
        title={t("Imbas Resit")}
        subtitle={t("Isi butiran transaksi daripada resit.")}
        onBack={onBack}
      />

      <div className="scan-body">
        <div className="scanner-panel">
          <div className="scanner-status">
            <IconSparkles size={14} stroke={1.8} aria-hidden="true" />
            <span>{processing ? t("AI memproses...") : t("AI sedia")}</span>
          </div>

          {previewUrl ? (
            <img
              className="scanner-photo-preview"
              src={previewUrl}
              alt={t("Pratonton resit")}
            />
          ) : (
            <>
              <div className="scanner-receipt-wrap">
                <div className="scanner-receipt-shadow" aria-hidden="true" />
                <ReceiptIllustration />
              </div>
              <div className="scanner-halo" aria-hidden="true" />
              <div className="scanner-line" aria-hidden="true" />
            </>
          )}

          <span className="scanner-corner scanner-corner--tl" aria-hidden="true" />
          <span className="scanner-corner scanner-corner--tr" aria-hidden="true" />
          <span className="scanner-corner scanner-corner--bl" aria-hidden="true" />
          <span className="scanner-corner scanner-corner--br" aria-hidden="true" />

          <div className="scanner-instruction">
            {t("Letakkan resit di dalam bingkai")}
          </div>
          <div className="scanner-hint">
            {t("Pastikan jumlah dan tarikh kelihatan jelas.")}
          </div>
        </div>

        {error && (
          <div className="form-error" style={{ marginTop: 12 }} role="alert">
            {error}
          </div>
        )}

        <div className="scan-note">
          <PageNote
            line1={t("AI akan mengisi jumlah, tarikh dan jenis transaksi.")}
            line2={t("Semak butiran sebelum menyimpan rekod.")}
          />
        </div>

        <div className="scan-format-hint">
          <IconInfoCircle size={18} stroke={1.7} aria-hidden="true" />
          <span>{t("JPEG, PNG, WebP atau PDF · maksimum 500KB.")}</span>
        </div>
      </div>

      <ActionBar>
        <button
          type="button"
          className="btn btn--secondary btn--footer"
          disabled={processing}
          onClick={() => uploadRef.current?.click()}
        >
          <IconUpload size={20} stroke={1.8} aria-hidden="true" />
          {t("Muat naik")}
        </button>
        <button
          type="button"
          className="btn btn--gold btn--footer"
          disabled={processing}
          onClick={() => cameraRef.current?.click()}
        >
          <IconCamera size={20} stroke={1.8} aria-hidden="true" />
          {t("Tangkap Resit")}
        </button>
      </ActionBar>

      <input
        ref={uploadRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.currentTarget.value = "";
          void handleFile(file);
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.currentTarget.value = "";
          void handleFile(file);
        }}
      />
    </>
  );
}
