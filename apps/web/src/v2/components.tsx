import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import {
  IconArrowLeft,
  IconBook2,
  IconCalendar,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconHeartHandshake,
  IconHome,
  IconInfoCircle,
  IconLock,
  IconLogout,
  IconPlus,
  IconSettings,
  IconTrendingUp,
  IconUserCircle,
  IconUsers,
  IconX,
} from "@tabler/icons-react";
import { useApp } from "./context";
import { useI18n } from "./i18n";
import { formatMoneyInput, parseMoneyInput } from "../lib/format";
import { formatShortDate } from "./i18n";
import { profileFirstName, profileInitial, totalLedgerCount } from "./scope";

/* ---------- Brand ---------- */

export function BrandMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <svg
      className={className}
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M12 0L20 0C26.627 0 32 5.373 32 12L32 12L32 20C32 26.627 26.627 32 20 32L20 32L12 32C5.373 32 0 26.627 0 20L0 20L0 12C0 5.373 5.373 0 12 0L12 0Z"
        fill="var(--gold)"
      />
      <g transform="translate(7.667 9.333)">
        <path
          d="M0 4.167C0 8.769 3.731 12.5 8.333 12.5C12.936 12.5 16.667 8.769 16.667 4.167M8.333 12.5C8.333 7.898 12.064 4.167 16.667 4.167M0 4.167C4.602 4.167 8.333 7.898 8.333 12.5M8.333 0C10.033 1.622 10.942 3.904 10.825 6.25M5.842 6.25C5.725 3.904 6.634 1.622 8.333 0"
          fill="none"
          stroke="var(--ink-on-gold)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/* ---------- Shell ---------- */

export function TopBar() {
  const {
    user,
    navigate,
    selectTab,
    logout,
    allProfiles,
    activeScope,
    setScope,
    route,
  } = useApp();
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);

  // Navigating away closes transient account surfaces (also covers browser Back).
  useEffect(() => {
    setMenuOpen(false);
    setProfileSheetOpen(false);
  }, [route]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const activeProfile =
    activeScope === "ALL_OWNED"
      ? null
      : allProfiles.find((profile) => profile.id === activeScope) ?? null;
  const profileLabel = activeProfile ? profileFirstName(activeProfile.name) : t("Semua profil");
  const profileMeta = activeProfile
    ? activeProfile.permission === "VIEW_ONLY"
      ? `${t("Dikongsi")} · ${t("{count} lejar", { count: activeProfile.ledgers.length })}`
      : `${t(activeProfile.type === "SELF" ? "Akaun utama" : "Sub-profil")} · ${t("{count} lejar", {
          count: activeProfile.ledgers.length,
        })}`
    : `${t("{count} profil", { count: allProfiles.length + 1 })} · ${t("{count} lejar", {
        count: totalLedgerCount(allProfiles),
      })}`;

  const profileOptions = [
    {
      id: "ALL_OWNED",
      label: t("Semua profil"),
      meta: t("Gabungan semua profil"),
      shared: false,
      all: true,
      initial: "",
    },
    ...allProfiles.map((profile) => ({
      id: profile.id,
      label: profileFirstName(profile.name),
      meta:
        profile.permission === "VIEW_ONLY"
          ? `${t("Dikongsi")} · ${t("{count} lejar", { count: profile.ledgers.length })}`
          : `${t(profile.type === "SELF" ? "Akaun utama" : "Sub-profil")} · ${t("{count} lejar", {
              count: profile.ledgers.length,
            })}`,
      shared: profile.permission === "VIEW_ONLY",
      all: false,
      initial: profileInitial(profile.name),
    })),
  ];

  const openProfileSheet = () => {
    setMenuOpen(false);
    setProfileSheetOpen(true);
  };

  return (
    <>
      <header className="topbar">
        <button
          type="button"
          className="topbar__brand"
          aria-label={t("Rimbun — ke Ringkasan")}
          onClick={() => selectTab("home")}
        >
          <BrandMark />
        </button>
        <button
          type="button"
          className="avatar-button"
          aria-label={t("Menu akaun")}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {getInitials(user.displayName)}
        </button>
      </header>

      {createPortal(
        <AnimatePresence>
          {menuOpen && (
            <>
              <motion.button
                type="button"
                className="avatar-menu-scrim"
                aria-label={t("Tutup menu akaun")}
                onClick={() => setMenuOpen(false)}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
              />
              <motion.div
                className="avatar-menu"
                role="menu"
                aria-label={t("Menu akaun")}
                style={{ transformOrigin: "top right" }}
                initial={{ opacity: 0, scale: 0.96, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: -4 }}
                transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
              >
              <div className="avatar-menu__head">
                <span className="avatar-menu__avatar" aria-hidden="true">
                  {getInitials(user.displayName)}
                </span>
                <div className="avatar-menu__account">
                  <div className="avatar-menu__name">{user.displayName}</div>
                  <div className="avatar-menu__email">{user.email}</div>
                </div>
              </div>
              <div className="avatar-menu__divider" />

              <div className="avatar-menu__section-label">{t("Profil aktif")}</div>
              <button
                type="button"
                role="menuitem"
                className="avatar-menu__profile"
                aria-haspopup="dialog"
                onClick={openProfileSheet}
              >
                <span className="avatar-menu__profile-icon" aria-hidden="true">
                  {activeProfile ? (
                    profileInitial(activeProfile.name)
                  ) : (
                    <IconUserCircle size={22} stroke={1.7} />
                  )}
                </span>
                <span className="avatar-menu__profile-text">
                  <span className="avatar-menu__profile-label">{profileLabel}</span>
                  <span className="avatar-menu__profile-meta">{profileMeta}</span>
                </span>
                <span className="avatar-menu__profile-action">{t("Tukar")}</span>
                <IconChevronRight
                  size={20}
                  stroke={1.5}
                  className="avatar-menu__profile-chevron"
                  aria-hidden="true"
                />
              </button>

              <div className="avatar-menu__section-label">{t("Akaun")}</div>
              <button
                type="button"
                role="menuitem"
                className="avatar-menu__item"
                onClick={() => {
                  setMenuOpen(false);
                  navigate({ name: "family" });
                }}
              >
                <IconUsers size={24} stroke={1.6} aria-hidden="true" />
                <span className="avatar-menu__item-text">
                  <span className="avatar-menu__item-label">{t("Keluarga")}</span>
                  <span className="avatar-menu__item-meta">{t("Ahli keluarga & akses")}</span>
                </span>
                <IconChevronRight
                  size={20}
                  stroke={1.5}
                  className="avatar-menu__chevron"
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                role="menuitem"
                className="avatar-menu__item"
                onClick={() => {
                  setMenuOpen(false);
                  navigate({ name: "settings" });
                }}
              >
                <IconSettings size={24} stroke={1.6} aria-hidden="true" />
                <span className="avatar-menu__item-text">
                  <span className="avatar-menu__item-label">{t("Tetapan")}</span>
                  <span className="avatar-menu__item-meta">{t("Bahasa, tema & akaun")}</span>
                </span>
                <IconChevronRight
                  size={20}
                  stroke={1.5}
                  className="avatar-menu__chevron"
                  aria-hidden="true"
                />
              </button>

              <div className="avatar-menu__divider avatar-menu__divider--logout" />
              <button
                type="button"
                role="menuitem"
                className="avatar-menu__item avatar-menu__item--logout"
                onClick={() => {
                  setMenuOpen(false);
                  void logout();
                }}
              >
                <IconLogout size={24} stroke={1.6} aria-hidden="true" />
                <span className="avatar-menu__item-label">{t("Log keluar")}</span>
              </button>
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}

      <Sheet
        open={profileSheetOpen}
        onClose={() => setProfileSheetOpen(false)}
        title={t("Tukar profil")}
        description={t("Data pada Ringkasan, Lejar, Unjuran dan Zakat akan mengikut profil ini.")}
        className="profile-sheet"
      >
        <div className="profile-options" role="radiogroup" aria-label={t("Pilih profil")}>
          {profileOptions.map((option) => {
            const selected = activeScope === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`profile-option${selected ? " profile-option--selected" : ""}`}
                onClick={() => {
                  setScope(option.id);
                  setProfileSheetOpen(false);
                }}
              >
                <span className="profile-option__avatar" aria-hidden="true">
                  {option.all ? (
                    <IconUsers size={22} stroke={1.7} />
                  ) : (
                    option.initial
                  )}
                </span>
                <span className="profile-option__text">
                  <span className="profile-option__label">{option.label}</span>
                  <span className="profile-option__meta">{option.meta}</span>
                </span>
                {selected ? (
                  <IconCheck
                    size={26}
                    stroke={1.8}
                    className="profile-option__check"
                    aria-hidden="true"
                  />
                ) : option.shared ? (
                  <IconLock
                    size={16}
                    stroke={1.8}
                    className="profile-option__lock"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}

const NAV_ITEMS = [
  { id: "home", label: "Ringkasan", icon: IconHome },
  { id: "ledgers", label: "Lejar", icon: IconBook2 },
  { id: "projection", label: "Unjuran", icon: IconTrendingUp },
  { id: "zakat", label: "Zakat", icon: IconHeartHandshake },
] as const;

export function BottomNav() {
  const { route, selectTab, navigate } = useApp();
  const { t } = useI18n();
  const activeTab =
    route.name === "ledger"
      ? "ledgers"
      : route.name === "home" ||
          route.name === "ledgers" ||
          route.name === "projection" ||
          route.name === "zakat"
        ? route.name
        : null;

  return (
    <div className="bottom-nav-wrap" data-swipe-ignore>
      <nav className="bottom-nav" aria-label={t("Navigasi utama")}>
        {NAV_ITEMS.slice(0, 2).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className="nav-tab"
              aria-current={activeTab === item.id ? "page" : undefined}
              onClick={() => selectTab(item.id)}
            >
              <span className="nav-tab__icon">
                <Icon
                  size={24}
                  stroke={activeTab === item.id ? 1.7 : 1.5}
                  aria-hidden="true"
                />
              </span>
              <span>{t(item.label)}</span>
              {activeTab === item.id && (
                <motion.span
                  layoutId="nav-tab-indicator"
                  className="nav-tab__indicator"
                  aria-hidden="true"
                  transition={{ type: "spring", stiffness: 520, damping: 42 }}
                />
              )}
            </button>
          );
        })}

        <button
          type="button"
          className="nav-record"
          aria-label={t("Tambah rekod")}
          onClick={() => navigate({ name: "record-new" })}
        >
          <span className="nav-record__button">
            <IconPlus size={24} stroke={2.2} aria-hidden="true" />
          </span>
          <span className="nav-record__label">{t("Rekod")}</span>
        </button>

        {NAV_ITEMS.slice(2).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className="nav-tab"
              aria-current={activeTab === item.id ? "page" : undefined}
              onClick={() => selectTab(item.id)}
            >
              <span className="nav-tab__icon">
                <Icon
                  size={24}
                  stroke={activeTab === item.id ? 1.7 : 1.5}
                  aria-hidden="true"
                />
              </span>
              <span>{t(item.label)}</span>
              {activeTab === item.id && (
                <motion.span
                  layoutId="nav-tab-indicator"
                  className="nav-tab__indicator"
                  aria-hidden="true"
                  transition={{ type: "spring", stiffness: 520, damping: 42 }}
                />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export function ScreenHeader({
  title,
  inlineAfter,
  subtitle,
  right,
  onBack,
}: {
  title: ReactNode;
  inlineAfter?: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onBack: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="subpage-head">
      <div className="subpage-head__row">
        <button
          type="button"
          className="back-button"
          aria-label={t("Kembali")}
          onClick={onBack}
        >
          <IconArrowLeft size={20} stroke={1.8} aria-hidden="true" />
        </button>
        <div className="subpage-head__title-wrap">
          <h1 className="subpage-head__title">{title}</h1>
          {inlineAfter}
        </div>
        {right && <div className="subpage-head__right">{right}</div>}
      </div>
      {subtitle && <p className="subpage-subtitle">{subtitle}</p>}
    </div>
  );
}

export function PageNote({
  line1,
  line2,
  icon = "info",
  tone = "gold",
}: {
  line1: ReactNode;
  line2?: ReactNode;
  icon?: "info" | "mint" | "none";
  tone?: "gold" | "mint";
}) {
  return (
    <div className={`note ${tone === "mint" ? "note--mint" : ""}`}>
      {icon !== "none" && (
        <span className="note__icon">
          <IconInfoCircle size={18} stroke={1.7} aria-hidden="true" />
        </span>
      )}
      <div style={{ minWidth: 0 }}>
        <div className="note__title">{line1}</div>
        {line2 && <div className="note__sub">{line2}</div>}
      </div>
    </div>
  );
}

/* ---------- Sheet ---------- */

export function Sheet({
  open,
  onClose,
  title,
  eyebrow,
  description,
  children,
  className = "",
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const sheetRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dragControls = useDragControls();

  const startSheetDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("button, a, input, textarea, select, [role='button']")) return;
    dragControls.start(event);
  };

  useEffect(() => {
    if (!open) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const sheet = sheetRef.current;
      if (!sheet) return;
      const focusable = Array.from(
        sheet.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) {
        e.preventDefault();
        sheet.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => sheetRef.current?.focus(), 30);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      previousFocus?.focus?.();
    };
  }, [open]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="sheet-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.section
            ref={sheetRef}
            tabIndex={-1}
            className={`sheet ${className}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 420, damping: 38, mass: 0.9 }}
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.85 }}
            dragMomentum={false}
            dragTransition={{ bounceStiffness: 520, bounceDamping: 40 }}
            onDragEnd={(_, info) => {
              const height = sheetRef.current?.getBoundingClientRect().height ?? 480;
              const offset = info.offset.y;
              const shouldClose =
                offset > Math.min(140, height * 0.3) ||
                (info.velocity.y > 700 && offset > 24);
              if (shouldClose) onCloseRef.current();
            }}
          >
        <div
          className="sheet__handle"
          aria-hidden="true"
          onPointerDown={startSheetDrag}
        />
        <div
          className={`sheet__head${eyebrow ? " sheet__head--eyebrow" : ""}`}
          onPointerDown={startSheetDrag}
        >
          <div style={{ minWidth: 0 }}>
            {eyebrow && <div style={{ marginBottom: 8 }}>{eyebrow}</div>}
            {title && (
              <h2 className="sheet__title" id={titleId}>
                {title}
              </h2>
            )}
          </div>
          <button
            type="button"
            className="sheet__close"
            aria-label={t("Tutup")}
            onClick={onClose}
          >
            <IconX size={20} stroke={1.7} aria-hidden="true" />
          </button>
        </div>
        <div className="sheet__body">
          {description && (
            <p className="sheet__description">{description}</p>
          )}
          {children}
        </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function ConfirmSheet({
  open,
  title,
  message,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (open) setError("");
  }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p style={{ fontSize: 14, lineHeight: "20px", color: "var(--text-muted)" }}>{message}</p>
      {error && (
        <p className="form-error" role="alert" style={{ marginTop: 12 }}>
          {error}
        </p>
      )}
      <div className="sheet__actions">
        <button type="button" className="btn btn--secondary" onClick={onClose}>
          {t("Batal")}
        </button>
        <button
          type="button"
          className={danger ? "btn btn--danger" : "btn btn--gold"}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await onConfirm();
            } catch (err) {
              setError(
                err instanceof Error && err.message
                  ? err.message
                  : t("Gagal. Cuba lagi."),
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

/* ---------- Form inputs ---------- */

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  autoComplete,
  inputMode,
  disabled,
  readOnly,
  error,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
  inputMode?: "text" | "email" | "numeric" | "decimal" | "search" | "tel" | "url";
  disabled?: boolean;
  readOnly?: boolean;
  error?: string;
}) {
  const inputId = useId();
  return (
    <div className="form-group">
      <label className="field-label" htmlFor={inputId}>{label}</label>
      <div className={`field ${error ? "is-invalid" : ""} ${disabled || readOnly ? "field--readonly" : ""}`}>
        <input
          id={inputId}
          type={type}
          value={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          inputMode={inputMode}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={error ? true : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {error && <div className="form-error">{error}</div>}
    </div>
  );
}

export function MoneyField({
  label,
  value,
  onChange,
  placeholder = "0.00",
  required,
  error,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
}) {
  const inputId = useId();
  return (
    <div className="form-group">
      <label className="field-label" htmlFor={inputId}>{label}</label>
      <div className={`field ${error ? "is-invalid" : ""}`}>
        <span className="field__prefix">RM</span>
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required={required}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          value={formatMoneyInput(value)}
          onChange={(e) => onChange(parseMoneyInput(e.target.value))}
        />
      </div>
      {error && <div className="form-error">{error}</div>}
    </div>
  );
}

export function DateField({
  label,
  value,
  onChange,
  required,
  error,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  error?: string;
}) {
  const { lang } = useI18n();
  const inputId = useId();
  return (
    <div className="form-group">
      <label className="field-label" htmlFor={inputId}>{label}</label>
      <div className={`field field--date ${error ? "is-invalid" : ""}`}>
        <span className="field__date-value">{value ? formatShortDate(value, lang) : "—"}</span>
        <IconCalendar size={20} stroke={1.7} className="field__icon" aria-hidden="true" />
        <input
          id={inputId}
          type="date"
          className="date-native"
          value={value}
          required={required}
          aria-invalid={error ? true : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {error && <div className="form-error">{error}</div>}
    </div>
  );
}

export type PickerOption = {
  value: string;
  label: string;
  sublabel?: string;
  meta?: string;
  disabled?: boolean;
};

export function PickerField({
  label,
  value,
  options,
  onChange,
  placeholder,
  stacked = false,
  sheetTitle,
  disabled,
  error,
}: {
  label?: string;
  value: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  stacked?: boolean;
  sheetTitle: string;
  disabled?: boolean;
  error?: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <>
      <div className="form-group">
        {label && <label className="field-label">{label}</label>}
        <button
          type="button"
          className={`field picker-field ${stacked ? "picker-field--stacked" : ""} ${disabled ? "field--readonly" : ""} ${error ? "is-invalid" : ""}`}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-label={label ?? sheetTitle}
          onClick={() => setOpen(true)}
        >
          <span className="picker-field__text">
            <span className={stacked ? "field__main" : "picker-field__single"}>
              {selected?.label ?? placeholder ?? t("Pilih")}
            </span>
            {stacked && (
              <span className="field__sub">
                {selected?.sublabel ?? (selected?.meta || "")}
              </span>
            )}
          </span>
          <IconChevronDown size={20} stroke={1.7} className="picker-field__chevron" aria-hidden="true" />
        </button>
        {error && <div className="form-error">{error}</div>}
      </div>

      <Sheet
        open={open}
        onClose={() => {
          setOpen(false);
          return undefined;
        }}
        title={sheetTitle}
        className="picker-sheet"
      >
        <ul className="picker-list" role="listbox" aria-label={sheetTitle}>
          {options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                disabled={option.disabled}
                className="picker-option"
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                <span style={{ minWidth: 0 }}>
                  <span className="picker-option__label">{option.label}</span>
                  {(option.sublabel || option.meta) && (
                    <span className="picker-option__sub">
                      {[option.sublabel, option.meta].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </span>
                {option.value === value && (
                  <IconCheck size={20} stroke={2} className="gold-text" aria-hidden="true" />
                )}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled,
}: {
  options: { value: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <div className="segmented" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          disabled={disabled || option.disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      onClick={() => onChange(!checked)}
    />
  );
}

export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="action-foot">
      <div className="action-foot__inner">{children}</div>
    </div>
  );
}

export function ScreenSpinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        padding: "80px 20px",
        color: "var(--text-muted)",
      }}
    >
      <span className="spinner spinner--lg" aria-hidden="true" />
      <span style={{ fontSize: 13 }}>{label ?? t("Memuatkan...")}</span>
    </div>
  );
}

export function HoldingRow({
  code,
  name,
  balance,
  growth,
  pillLabel,
  pillTone = "gold",
  onClick,
  ariaLabel,
}: {
  code: string;
  name: string;
  balance: string;
  growth?: string;
  pillLabel?: string;
  pillTone?: "gold" | "mint" | "muted";
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const content = (
    <>
      <span className="holding-row__left">
        <span className="holding-row__top">
          <span className="holding-row__code">{code}</span>
          {pillLabel && (
            <span className={`pill pill--${pillTone}`}>{pillLabel}</span>
          )}
        </span>
        <span className="holding-row__name" style={{ display: "block" }}>
          {name}
        </span>
      </span>
      <span className="holding-row__right">
        <span className="holding-row__balance" style={{ display: "block" }}>
          {balance}
        </span>
        {growth && (
          <span className="holding-row__growth" style={{ display: "block" }}>
            {growth}
          </span>
        )}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className="holding-row"
        aria-label={ariaLabel}
        onClick={onClick}
      >
        {content}
      </button>
    );
  }

  return <div className="holding-row">{content}</div>;
}
