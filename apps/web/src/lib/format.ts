import type { TxnType } from "@rimbun/finance-core";

export function formatRm(value: number, digits = 2): string {
  return `RM${value.toLocaleString("en-MY", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function formatCompactRm(value: number): string {
  if (value >= 1_000_000) {
    return `RM${(value / 1_000_000).toFixed(2)}J`;
  }
  if (value >= 1_000) {
    return `RM${(value / 1_000).toFixed(1)}k`;
  }
  return `RM${value.toFixed(0)}`;
}

export function formatMoneyInput(value: string): string {
  if (!value) return "";
  const dot = value.indexOf(".");
  const intPart = dot === -1 ? value : value.slice(0, dot);
  const decPart = dot === -1 ? null : value.slice(dot + 1);
  const digits = intPart.replace(/\D/g, "");
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decPart === null ? grouped : `${grouped}.${decPart}`;
}

export function parseMoneyInput(value: string): string {
  const cleaned = value.replace(/,/g, "").replace(/[^\d.]/g, "");
  const dot = cleaned.indexOf(".");
  const single =
    dot === -1 ? cleaned : cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, "");
  return single.startsWith(".") ? `0${single}` : single;
}

export function todayIso(): string {
  const now = new Date();
  const offset = now.getTime() + 8 * 60 * 60 * 1000;
  return new Date(offset).toISOString().slice(0, 10);
}

export function isPositiveTxn(type: TxnType): boolean {
  return type === "DEPOSIT" || type === "OPENING_BALANCE" || type === "DIVIDEND_REINVEST";
}

export function txnTypeLabel(type: TxnType): string {
  switch (type) {
    case "DEPOSIT":
      return "Caruman";
    case "WITHDRAWAL":
      return "Pengeluaran";
    case "ZAKAT_PAYMENT":
      return "Bayaran Zakat";
    case "DIVIDEND_REINVEST":
      return "Dividen Dilabur Semula";
    case "OPENING_BALANCE":
      return "Baki Awal";
  }
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
