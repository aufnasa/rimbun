import { useEffect, type ReactNode } from "react";
import { IconX } from "@tabler/icons-react";
import { formatMoneyInput, parseMoneyInput } from "../lib/format";

interface SheetProps {
  open: boolean;
  title: string;
  onClose?: () => void;
  children: ReactNode;
}

export function Sheet({ open, title, onClose, children }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-handle" aria-hidden="true" />
        <div
          className="sticky top-0 z-10 flex items-center justify-between gap-2 px-5 pb-2 pt-2"
          style={{ backgroundColor: "var(--bg-surface)" }}
        >
          <h2 className="text-base font-semibold">{title}</h2>
          {onClose && (
            <button type="button" onClick={onClose} className="icon-btn" aria-label="Tutup">
              <IconX size={20} stroke={1.8} />
            </button>
          )}
        </div>
        <div className="px-5">{children}</div>
      </div>
    </div>
  );
}

export function MoneyInput({
  value,
  onChange,
  className = "field tabular-nums",
  placeholder,
  required,
  ariaLabel,
}: {
  value: string;
  onChange: (next: string) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
  ariaLabel?: string;
}) {
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      required={required}
      placeholder={placeholder}
      aria-label={ariaLabel}
      value={formatMoneyInput(value)}
      onChange={(e) => onChange(parseMoneyInput(e.target.value))}
      className={className}
    />
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Padam",
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
        {message}
      </p>
      <div className="mt-4 flex gap-2 pb-3">
        <button type="button" onClick={onClose} className="btn btn-secondary flex-1">
          Batal
        </button>
        <button
          type="button"
          onClick={() => void onConfirm()}
          className="btn btn-danger-solid flex-1"
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="switch"
      />
    </div>
  );
}
