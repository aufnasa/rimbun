import { useEffect, useRef, useState } from "react";
import {
  IconCheck,
  IconChevronRight,
  IconUsers,
} from "@tabler/icons-react";
import { api, ApiError } from "../../lib/api";
import type { AuthUser } from "../../lib/types";
import {
  BrandMark,
  PageNote,
  Sheet,
  TextField,
  getInitials,
} from "../components";
import { useI18n } from "../i18n";
import "./auth.css";

interface AuthSuccessProps {
  onSuccess: (user: AuthUser) => void;
}

function AuthBrand() {
  return (
    <div className="auth-brand-row">
      <BrandMark />
      <span className="auth-brand-word">Rimbun</span>
    </div>
  );
}

function AuthDisclaimer() {
  const { t } = useI18n();
  return (
    <p className="auth-disclaimer">
      {t(
        "Rimbun ialah alat pengurusan kewangan peribadi bebas (self-hosted) dan tidak berafiliasi dengan ASNB atau PNB.",
      )}
    </p>
  );
}

export function LoginScreen({ onSuccess }: AuthSuccessProps) {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sheet, setSheet] = useState<
    | { mode: "new" | "reset" | "ready"; email: string; displayName?: string }
    | null
  >(null);

  const handleContinue = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setError(t("Masukkan emel anda."));
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
      setError(t("Emel tidak sah."));
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await api.lookupAccount(trimmed);
      if (result.state === "none") {
        setError(
          t(
            "Emel ini belum didaftarkan. Minta pentadbir keluarga menambah akaun anda.",
          ),
        );
        return;
      }
      setSheet({
        mode: result.state,
        email: trimmed,
        displayName: result.displayName,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Semakan emel gagal."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-screen">
      <AuthBrand />
      <h1 className="auth-title">{t("Log masuk")}</h1>
      <p className="auth-subtitle">
        {t("Masukkan emel yang didaftarkan oleh pentadbir keluarga anda.")}
      </p>

      <form className="auth-form" onSubmit={handleContinue} noValidate>
        <label className="field-label" htmlFor="login-email">
          {t("Emel")}
        </label>
        <div className={`field ${error ? "is-invalid" : ""}`}>
          <input
            id="login-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            placeholder={t("nama@emel.com")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        {error && <div className="auth-form__error">{error}</div>}
        <button type="submit" className="btn btn--gold btn--lg btn--block" disabled={loading}>
          {loading ? t("Menyemak...") : t("Teruskan")}
          {!loading && <IconChevronRight size={18} stroke={1.8} aria-hidden="true" />}
        </button>
      </form>

      <div className="auth-info-note">
        <PageNote
          line1={t("Akaun baharu akan diminta menetapkan kata laluan.")}
          line2={t("Akaun sedia ada akan diminta kata laluan.")}
        />
      </div>

      <button
        type="button"
        className="auth-help-card"
        style={{ textAlign: "left" }}
        onClick={() => {
          setEmail("");
          setError("");
          document.getElementById("login-email")?.focus();
        }}
      >
        <span className="auth-help-card__icon">
          <IconUsers size={18} stroke={1.7} aria-hidden="true" />
        </span>
        <span>
          <span className="auth-help-card__title">{t("Belum ada akaun?")}</span>
          <span className="auth-help-card__meta" style={{ display: "block" }}>
            {t("Minta pentadbir keluarga menambah emel anda.")}
          </span>
        </span>
      </button>

      <AuthDisclaimer />

      <AccountSheet
        state={sheet}
        onClose={() => setSheet(null)}
        onSuccess={onSuccess}
      />
    </div>
  );
}

function AccountSheet({
  state,
  onClose,
  onSuccess,
}: {
  state: { mode: "new" | "reset" | "ready"; email: string; displayName?: string } | null;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}) {
  const { t } = useI18n();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPassword("");
    setConfirm("");
    setError("");
  }, [state?.mode, state?.email]);

  const isNew = state?.mode === "new";
  const isReset = state?.mode === "reset";
  const needsPasswordSetup = isNew || isReset;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!state) return;
    if (password.length < 8) {
      setError(t("Kata laluan minimum 8 aksara."));
      return;
    }
    if (needsPasswordSetup && password !== confirm) {
      setError(t("Kata laluan tidak sepadan."));
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (needsPasswordSetup) {
        const result = await api.setupAccount({ email: state.email, password });
        onSuccess(result.user);
      } else {
        const result = await api.login({ email: state.email, password });
        onSuccess(result.user);
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (needsPasswordSetup && err.status === 409) {
          setError(t("Akaun ini sudah aktif. Sila masukkan kata laluan anda."));
        } else {
          setError(err.message || t("Log masuk gagal."));
        }
      } else {
        setError(t("Log masuk gagal."));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={state !== null}
      onClose={onClose}
      title={
        isNew
          ? t("Tetapkan kata laluan")
          : isReset
            ? t("Tetapkan semula kata laluan")
            : t("Log masuk")
      }
      eyebrow={
        isNew ? (
          <span className="sheet-eyebrow">{t("Akaun baharu dikesan")}</span>
        ) : (
          <span className="sheet-eyebrow">{t("Akaun sedia ada")}</span>
        )
      }
      description={
        isNew
          ? t(
              "Emel ini didaftarkan oleh pentadbir keluarga. Tetapkan kata laluan untuk aktifkan akaun.",
            )
          : isReset
            ? t("Akaun ini belum mempunyai kata laluan. Tetapkan kata laluan baharu untuk meneruskan.")
            : t("Masukkan kata laluan untuk akaun ini.")
      }
      className="auth-sheet"
    >
      {state && (
        <div className="auth-identity">
          <span className="auth-identity__avatar">
            {getInitials(state.displayName || state.email)}
          </span>
          <span className="auth-identity__text">
            <span className="auth-identity__name" style={{ display: "block" }}>
              {state.displayName || t("Ahli keluarga")}
            </span>
            <span className="auth-identity__email" style={{ display: "block" }}>
              {state.email}
            </span>
          </span>
          <span className="auth-identity__pill">
            <span className="pill pill--gold">
              {isNew ? t("Akaun baharu") : t("Akaun sedia ada")}
            </span>
          </span>
        </div>
      )}

      <form className="auth-sheet-form" onSubmit={handleSubmit}>
        <input
          type="email"
          name="username"
          value={state?.email ?? ""}
          autoComplete="username"
          readOnly
          hidden
        />
        <TextField
          label={
            needsPasswordSetup
              ? t("Kata laluan baharu (min. 8 aksara)")
              : t("Kata laluan")
          }
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete={needsPasswordSetup ? "new-password" : "current-password"}
        />
        {needsPasswordSetup && (
          <TextField
            label={t("Sahkan kata laluan")}
            type="password"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
          />
        )}
        {error && <div className="form-error">{error}</div>}
        <button
          type="submit"
          className="btn btn--gold btn--footer btn--block"
          disabled={saving}
        >
          {saving ? (
            t("Menyimpan...")
          ) : needsPasswordSetup ? (
            <>
              <IconCheck size={18} stroke={1.8} aria-hidden="true" />
              {isReset ? t("Tetapkan semula & Log Masuk") : t("Tetapkan & Log Masuk")}
            </>
          ) : (
            t("Log masuk")
          )}
        </button>
      </form>
    </Sheet>
  );
}

export function SetupScreen({ onComplete }: { onComplete: (user: AuthUser) => void }) {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await api.setupAdmin({ displayName, email, password });
      onComplete(result.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Gagal mencipta akaun pentadbir."),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="auth-screen">
      <AuthBrand />
      <h1 className="auth-title">{t("Persediaan awal Rimbun")}</h1>
      <p className="auth-subtitle">
        {t("Cipta akaun pentadbir pertama. Pendaftaran awam dikunci selepas langkah ini.")}
      </p>

      <form className="auth-form" onSubmit={handleSubmit}>
        <input
          type="email"
          name="username"
          value={email}
          autoComplete="username"
          readOnly
          hidden
        />
        <div className="form-group">
          <TextField
            label={t("Nama paparan")}
            value={displayName}
            onChange={setDisplayName}
            autoComplete="name"
            placeholder={t("Cth. Ahmad")}
          />
        </div>
        <div className="form-group" style={{ marginTop: 16 }}>
          <TextField
            label={t("Emel pentadbir")}
            type="email"
            value={email}
            onChange={setEmail}
            autoComplete="email"
            inputMode="email"
            placeholder="admin@domain.com"
          />
        </div>
        <div className="form-group" style={{ marginTop: 16 }}>
          <TextField
            label={t("Kata laluan (min. 8 aksara)")}
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
          />
        </div>
        <div className="form-error" style={{ marginTop: 12, marginBottom: -8 }}>
          {error}
        </div>
        <button
          type="submit"
          className="btn btn--gold btn--lg btn--block"
          disabled={saving}
          style={{ marginTop: 20 }}
        >
          {saving ? t("Menyediakan...") : t("Cipta Akaun Pentadbir")}
        </button>
      </form>

      <AuthDisclaimer />
    </div>
  );
}

export function InviteScreen({
  token,
  onSuccess,
}: AuthSuccessProps & { token: string }) {
  const { t } = useI18n();
  const [info, setInfo] = useState<{ email: string; displayName: string } | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const attempted = useRef(false);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;
    api
      .getInvite(token)
      .then((result) => setInfo({ email: result.email, displayName: result.displayName }))
      .catch((err) =>
        setError(err instanceof Error ? err.message : t("Jemputan tidak sah.")),
      )
      .finally(() => setLoading(false));
  }, [token, t]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await api.acceptInvite({ token, password });
      onSuccess(result.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Gagal mengaktifkan akaun."),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="auth-screen">
      <AuthBrand />
      <h1 className="auth-title">{t("Terima jemputan")}</h1>
      <p className="auth-subtitle">
        {t("Tetapkan kata laluan untuk akaun Rimbun baharu anda.")}
      </p>

      {loading ? (
        <p style={{ marginTop: 36, color: "var(--text-muted)", fontSize: 14 }}>
          {t("Menyemak pautan jemputan...")}
        </p>
      ) : !info ? (
        <p className="auth-form__error" style={{ marginTop: 36 }}>
          {error || t("Pautan jemputan tidak sah atau telah tamat tempoh.")}
        </p>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-identity" style={{ marginTop: 0, marginBottom: 20 }}>
            <span className="auth-identity__avatar">{getInitials(info.displayName)}</span>
            <span style={{ minWidth: 0 }}>
              <span className="auth-identity__name" style={{ display: "block" }}>
                {info.displayName}
              </span>
              <span className="auth-identity__email" style={{ display: "block" }}>
                {info.email}
              </span>
            </span>
          </div>
          <div className="form-group">
            <TextField
              label={t("Kata laluan baharu (min. 8 aksara)")}
              type="password"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
            />
          </div>
          {error && <div className="form-error">{error}</div>}
          <button
            type="submit"
            className="btn btn--gold btn--lg btn--block"
            disabled={saving}
            style={{ marginTop: 20 }}
          >
            {saving ? t("Menyimpan...") : t("Aktifkan akaun")}
          </button>
        </form>
      )}
      <AuthDisclaimer />
    </div>
  );
}


export function ChangePasswordScreen({
  user,
  onComplete,
  onLogout,
}: {
  user: AuthUser;
  onComplete: (user: AuthUser) => void;
  onLogout: () => void;
}) {
  const { t } = useI18n();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.changePassword({ currentPassword, newPassword });
      onComplete({ ...user, mustChangePassword: false });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Gagal menukar kata laluan."),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="auth-screen">
      <AuthBrand />
      <h1 className="auth-title">{t("Tukar kata laluan")}</h1>
      <p className="auth-subtitle">
        {t("Anda log masuk menggunakan kata laluan sementara. Tetapkan kata laluan baharu untuk meneruskan.")}
      </p>
      <form className="auth-form" onSubmit={handleSubmit}>
        <input
          type="email"
          name="username"
          value={user.email}
          autoComplete="username"
          readOnly
          hidden
        />
        <div className="form-group">
          <TextField
            label={t("Kata laluan semasa")}
            type="password"
            value={currentPassword}
            onChange={setCurrentPassword}
            autoComplete="current-password"
          />
        </div>
        <div className="form-group" style={{ marginTop: 16 }}>
          <TextField
            label={t("Kata laluan baharu (min. 8 aksara)")}
            type="password"
            value={newPassword}
            onChange={setNewPassword}
            autoComplete="new-password"
          />
        </div>
        {error && <div className="form-error">{error}</div>}
        <button
          type="submit"
          className="btn btn--gold btn--lg btn--block"
          disabled={saving}
          style={{ marginTop: 20 }}
        >
          {saving ? t("Menyimpan...") : t("Simpan kata laluan baharu")}
        </button>
        <button
          type="button"
          className="btn btn--secondary btn--block"
          style={{ marginTop: 12 }}
          onClick={onLogout}
        >
          {t("Log keluar")}
        </button>
      </form>
      <AuthDisclaimer />
    </div>
  );
}
