import { useEffect, useMemo, useState } from "react";
import {
  IconCamera,
  IconCheck,
  IconChevronRight,
  IconMinus,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import type { TxnType } from "@rimbun/finance-core";
import { api } from "../../lib/api";
import { formatRm, isPositiveTxn, todayIso } from "../../lib/format";
import type { LedgerTransactionRow } from "../../lib/types";
import {
  ActionBar,
  ConfirmSheet,
  DateField,
  MoneyField,
  PageNote,
  PickerField,
  ScreenHeader,
  TextField,
  type PickerOption,
} from "../components";
import { useApp } from "../context";
import { formatShortDate, fundCodeText, txnTypeText, useI18n } from "../i18n";
import { ReceiptScanScreen, type ReceiptScanResult } from "./ReceiptScan";

import "./ledger.css";
type Props =
  | { mode: "new"; ledgerId?: string; startScan?: boolean }
  | {
      mode: "edit";
      ledgerId: string;
      txn: LedgerTransactionRow;
      ledgerLabel: string;
      txnDateLabel: string;
    };

const TXN_TYPES: TxnType[] = [
  "DEPOSIT",
  "WITHDRAWAL",
  "ZAKAT_PAYMENT",
  "DIVIDEND_REINVEST",
  "OPENING_BALANCE",
];

export function RecordFormScreen(props: Props) {
  const { profiles, refresh, back, navigate, toast } = useApp();
  const { t, lang } = useI18n();

  const ownedLedgers = useMemo(
    () =>
      profiles.flatMap((profile) =>
        profile.ledgers.map((ledger) => ({
          ledger,
          profileName: profile.name,
        })),
      ),
    [profiles],
  );

  const fixedEdit = props.mode === "edit";
  const [ledgerId, setLedgerId] = useState(
    fixedEdit ? props.ledgerId : props.ledgerId ?? ownedLedgers[0]?.ledger.id ?? "",
  );
  const [txnType, setTxnType] = useState<TxnType>(
    fixedEdit ? props.txn.txnType : "DEPOSIT",
  );
  const [amount, setAmount] = useState(
    fixedEdit ? props.txn.amountRm.toFixed(2) : "",
  );
  const [txnDate, setTxnDate] = useState(
    fixedEdit ? props.txn.txnDate : todayIso(),
  );
  const [referenceNo, setReferenceNo] = useState(
    fixedEdit ? props.txn.referenceNo ?? "" : "",
  );
  const [notes, setNotes] = useState(fixedEdit ? props.txn.notes ?? "" : "");
  const [receiptId, setReceiptId] = useState<string | null>(
    fixedEdit ? props.txn.receiptId : null,
  );
  const [scanning, setScanning] = useState(
    props.mode === "new" ? Boolean(props.startScan) : false,
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    if (props.mode === "new" && !ownedLedgers.some((item) => item.ledger.id === ledgerId)) {
      setLedgerId(ownedLedgers[0]?.ledger.id ?? "");
    }
  }, [ownedLedgers, ledgerId, props.mode]);

  const ledgerOptions: PickerOption[] = ownedLedgers.map(({ ledger, profileName }) => ({
    value: ledger.id,
    label: fundCodeText(ledger.fundCode),
    sublabel: ledger.fundName,
    meta: profileName,
  }));

  const typeOptions: PickerOption[] = TXN_TYPES.map((type) => ({
    value: type,
    label: txnTypeText(type, t),
  }));

  const handleScanResult = (result: ReceiptScanResult) => {
    setReceiptId(result.receiptId);
    setScanning(false);
    if (result.aiStatus === "SUCCESS" && result.extracted) {
      const extracted = result.extracted;
      if (extracted.amountRm !== null && extracted.amountRm !== undefined) {
        setAmount(String(extracted.amountRm));
      }
      if (extracted.txnType) {
        setTxnType(extracted.txnType);
      }
      if (extracted.txnDate) {
        setTxnDate(extracted.txnDate);
      }
      if (extracted.referenceNo) {
        setReferenceNo(extracted.referenceNo);
      }
      if (extracted.fundCode) {
        const match = ownedLedgers.find(
          (item) => item.ledger.fundCode === extracted.fundCode,
        );
        if (match) setLedgerId(match.ledger.id);
      }
      toast(t("Butiran diisi daripada resit. Sila semak sebelum simpan."));
    } else {
      toast(t("Resit dimuat naik. Sila isi butiran secara manual."));
    }
  };

  const validate = (): string | null => {
    if (!fixedEdit && !ledgerId) return t("Pilih lejar terlebih dahulu.");
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return t("Masukkan jumlah RM yang sah.");
    }
    if (!txnDate) return t("Pilih tarikh transaksi.");
    if (referenceNo.length > 80) return t("No. rujukan terlalu panjang.");
    if (notes.length > 300) return t("Nota terlalu panjang.");
    return null;
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation = validate();
    if (validation) {
      setError(validation);
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (fixedEdit) {
        await api.updateTransaction(props.ledgerId, props.txn.id, {
          txnType,
          amountRm: Number(amount),
          txnDate,
          referenceNo: referenceNo.trim() || null,
          notes: notes.trim() || null,
          receiptId,
        });
        await refresh();
        toast(t("Rekod dikemas kini."));
        back();
      } else {
        await api.createTransaction(ledgerId, {
          txnType,
          amountRm: Number(amount),
          txnDate,
          referenceNo: referenceNo.trim() || null,
          notes: notes.trim() || null,
          receiptId,
        });
        await refresh();
        toast(t("Rekod disimpan."));
        back();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Gagal menyimpan rekod."));
    } finally {
      setSaving(false);
    }
  };

  if (!fixedEdit && ownedLedgers.length === 0) {
    return (
      <div className="form-view">
        <ScreenHeader
          title={t("Tambah Rekod")}
          subtitle={t("Rekod transaksi baharu untuk lejar.")}
          onBack={back}
        />
        <div className="empty-state">
          <p>{t("Belum ada lejar dana ditambah.")}</p>
          <button
            type="button"
            className="btn btn--gold empty-state__action"
            onClick={() => navigate({ name: "ledger-new" })}
          >
            {t("Tambah Lejar")}
          </button>
        </div>
      </div>
    );
  }

  if (scanning) {
    return (
      <div className="form-view">
        <ReceiptScanScreen
          onBack={() => setScanning(false)}
          onExtracted={handleScanResult}
        />
      </div>
    );
  }

  const editPositive = fixedEdit ? isPositiveTxn(props.txn.txnType) : true;

  return (
    <div className="form-view">
      <ScreenHeader
        title={fixedEdit ? t("Edit Rekod") : t("Tambah Rekod")}
        subtitle={
          fixedEdit
            ? t("Kemaskini butiran rekod lejar {code}.", { code: props.ledgerLabel })
            : t("Rekod transaksi baharu untuk lejar.")
        }
        onBack={back}
      />

      <form id="record-form" className="record-form-body" onSubmit={handleSave}>
        {!fixedEdit && (
          <button
            type="button"
            className="record-banner"
            onClick={() => setScanning(true)}
          >
            <span className="record-banner__icon">
              <IconCamera size={18} stroke={1.7} aria-hidden="true" />
            </span>
            <span className="record-banner__text">
              <span className="record-banner__title" style={{ display: "block" }}>
                {t("Imbas resit")}
              </span>
              <span className="record-banner__meta" style={{ display: "block" }}>
                {t("Isi automatik daripada gambar resit")}
              </span>
            </span>
            <IconChevronRight className="record-banner__chevron" size={18} stroke={1.8} aria-hidden="true" />
          </button>
        )}

        {fixedEdit && (
          <div className="edit-context-card">
            <span className="edit-context-card__icon">
              {editPositive ? (
                <IconPlus size={18} stroke={1.8} aria-hidden="true" />
              ) : (
                <IconMinus size={18} stroke={1.8} aria-hidden="true" />
              )}
            </span>
            <span style={{ minWidth: 0 }}>
              <span className="edit-context-card__title" style={{ display: "block" }}>
                {txnTypeText(props.txn.txnType, t)}
              </span>
              <span className="edit-context-card__meta" style={{ display: "block" }}>
                {props.ledgerLabel} · {props.txnDateLabel}
              </span>
            </span>
            <span
              className="edit-context-card__amount"
              style={!editPositive ? { color: "var(--text-primary)" } : undefined}
            >
              {editPositive ? "+" : "−"}
              {formatRm(props.txn.amountRm)}
            </span>
          </div>
        )}

        {!fixedEdit && (
          <PickerField
            label={t("Lejar")}
            value={ledgerId}
            options={ledgerOptions}
            onChange={setLedgerId}
            placeholder={t("Pilih lejar")}
            stacked
            sheetTitle={t("Pilih lejar")}
            disabled={ledgerOptions.length === 0}
          />
        )}

        <PickerField
          label={t("Jenis transaksi")}
          value={txnType}
          options={typeOptions}
          onChange={(value) => setTxnType(value as TxnType)}
          sheetTitle={t("Pilih jenis transaksi")}
        />

        <div className="record-form-grid">
          <MoneyField
            label={t("Jumlah (RM)")}
            value={amount}
            onChange={setAmount}
            placeholder="0.00"
          />
          <DateField label={t("Tarikh")} value={txnDate} onChange={setTxnDate} />
        </div>

        <TextField
          label={t("No. rujukan (pilihan)")}
          value={referenceNo}
          onChange={setReferenceNo}
          placeholder={t("Cth. TRX-ASB-202612")}
        />
        <TextField
          label={t("Nota (pilihan)")}
          value={notes}
          onChange={setNotes}
          placeholder={t("Cth. Caruman bulanan")}
        />

        {fixedEdit && (
          <div className="record-edit-note">
            <PageNote
              line1={t("Perubahan akan mengira semula BMB dan dividen.")}
              line2={t("Rekod lain dalam lejar ini tidak terjejas.")}
            />
          </div>
        )}

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        {fixedEdit && (
          <button
            type="button"
            className="delete-link"
            onClick={() => setDeleteOpen(true)}
          >
            <IconTrash size={16} stroke={1.7} aria-hidden="true" />
            {t("Padam rekod ini")}
          </button>
        )}

      </form>

      <ActionBar>
        <button type="button" className="btn btn--secondary btn--footer" onClick={back}>
          {t("Batal")}
        </button>
        <button
          type="submit"
          form="record-form"
          className="btn btn--gold btn--footer"
          disabled={saving}
        >
          {saving ? (
            t("Menyimpan...")
          ) : (
            <>
              <IconCheck size={18} stroke={1.8} aria-hidden="true" />
              {fixedEdit ? t("Simpan") : t("Simpan Rekod")}
            </>
          )}
        </button>
      </ActionBar>

      <ConfirmSheet
        open={deleteOpen}
        title={t("Padam Rekod")}
        message={t(
          "Padam rekod {type} {date}? BMB dan dividen akan dikira semula.",
          {
            type: fixedEdit ? txnTypeText(props.txn.txnType, t) : t("Rekod"),
            date: fixedEdit ? formatShortDate(props.txn.txnDate, lang) : txnDate,
          },
        )}
        confirmLabel={t("Padam")}
        danger
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          if (!fixedEdit) return;
          await api.deleteTransaction(props.ledgerId, props.txn.id);
          await refresh();
          setDeleteOpen(false);
          toast(t("Rekod dipadam."));
          back();
        }}
      />
    </div>
  );
}
