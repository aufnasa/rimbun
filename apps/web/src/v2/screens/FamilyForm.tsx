import { useEffect, useState, type ReactNode } from "react";
import { IconCheck, IconUser } from "@tabler/icons-react";
import { api, ApiError } from "../../lib/api";
import { formatRm } from "../../lib/format";
import type { FamilyAccount, ProfileData } from "../../lib/types";
import {
  ActionBar,
  DateField,
  PageNote,
  ScreenHeader,
  ScreenSpinner,
  Segmented,
  TextField,
  getInitials,
} from "../components";
import { useApp } from "../context";
import { useI18n } from "../i18n";
import "./family.css";

export interface FamilyFormScreenProps {
  mode: "new" | "edit";
  profileId?: string;
  accountId?: string;
}

type Role = "child" | "main";

type FieldErrors = {
  name?: string;
  email?: string;
  birthDate?: string;
};

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function FamilyFormMessage({
  title,
  subtitle,
  message,
  onBack,
}: {
  title: string;
  subtitle?: string;
  message: string;
  onBack: () => void;
}) {
  const { t } = useI18n();
  return (
    <>
      <ScreenHeader title={title} subtitle={subtitle} onBack={onBack} />
      <div className="form-view family-form-state" role="alert">
        <p className="family-form-state__message">{message}</p>
      </div>
      <ActionBar>
        <button
          type="button"
          className="btn btn--secondary btn--footer"
          onClick={onBack}
        >
          {t("Kembali")}
        </button>
      </ActionBar>
    </>
  );
}

function FamilyFormContent({
  profile,
  account,
  onBack,
}: {
  profile?: ProfileData;
  account?: FamilyAccount;
  onBack: () => void;
}) {
  const { profiles, refresh, toast, user } = useApp();
  const { t } = useI18n();
  const canCreateMain = user.role === "ADMIN";

  const editingProfile = Boolean(profile);
  const editingAccount = Boolean(account);
  const isEdit = editingProfile || editingAccount;

  const [role, setRole] = useState<Role>(
    editingProfile ? "child" : canCreateMain ? "main" : "child",
  );
  const [name, setName] = useState(profile?.name ?? account?.displayName ?? "");
  const [email, setEmail] = useState(account?.email ?? "");
  const [birthDate, setBirthDate] = useState(
    profile?.birthDate ?? account?.birthDate ?? "",
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const showEmail = role === "main";

  const clearFieldError = (field: keyof FieldErrors) => {
    setErrors((previous) =>
      previous[field] ? { ...previous, [field]: undefined } : previous,
    );
    if (formError) setFormError("");
  };

  const handleRoleChange = (next: Role) => {
    setRole(next);
    setErrors({});
    setFormError("");
  };

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    const trimmedName = name.trim();
    if (!trimmedName) {
      next.name = t("Nama penuh diperlukan.");
    } else if (showEmail && trimmedName.length < 2) {
      next.name = t("Nama penuh minimum 2 aksara.");
    } else if (trimmedName.length > 80) {
      next.name = t("Nama penuh maksimum 80 aksara.");
    }
    if (showEmail) {
      const trimmedEmail = email.trim();
      if (!trimmedEmail) {
        next.email = t("Emel diperlukan.");
      } else if (!EMAIL_RE.test(trimmedEmail)) {
        next.email = t("Emel tidak sah.");
      }
    }
    if (birthDate && !DATE_RE.test(birthDate)) {
      next.birthDate = t("Tarikh lahir tidak sah.");
    }
    return next;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const nextErrors = validate();
    if (nextErrors.name || nextErrors.email || nextErrors.birthDate) {
      setErrors(nextErrors);
      setFormError("");
      return;
    }
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const normalizedBirthDate = birthDate || null;
    setErrors({});
    setFormError("");
    setSaving(true);
    try {
      if (editingProfile && profile) {
        await api.updateProfile(profile.id, {
          name: trimmedName,
          birthDate: normalizedBirthDate,
        });
        await refresh().catch(() => undefined);
        onBack();
        toast(t("Profil {name} dikemas kini.", { name: trimmedName }));
      } else if (editingAccount && account) {
        await api.updateFamilyAccount(account.id, {
          displayName: trimmedName,
          email: trimmedEmail,
          birthDate: normalizedBirthDate,
        });
        await refresh().catch(() => undefined);
        onBack();
        toast(t("Akaun {name} dikemas kini.", { name: trimmedName }));
      } else if (role === "main") {
        await api.createFamilyAccount({
          displayName: trimmedName,
          email: trimmedEmail,
          birthDate: normalizedBirthDate,
        });
        await refresh().catch(() => undefined);
        onBack();
        toast(t("Akaun utama {name} ditambah.", { name: trimmedName }));
      } else {
        await api.createProfile({
          name: trimmedName,
          birthDate: normalizedBirthDate,
        });
        await refresh().catch(() => undefined);
        onBack();
        toast(t("Sub-profil {name} ditambah.", { name: trimmedName }));
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : t("Gagal menyimpan. Cuba lagi.");
      if (error instanceof ApiError && error.status === 409 && showEmail) {
        setErrors((previous) => ({ ...previous, email: message }));
      } else {
        setFormError(message);
      }
    } finally {
      setSaving(false);
    }
  };

  let avatarTone = "mint";
  if (profile) {
    const index = profiles
      .filter((item) => item.type === "CHILD")
      .findIndex((item) => item.id === profile.id);
    avatarTone = index % 2 === 1 ? "gold" : "mint";
  }

  let card: ReactNode;
  if (editingProfile && profile) {
    card = (
      <div className="family-form-card family-form-card--member">
        <span
          className={`family-avatar family-avatar--${avatarTone}`}
          aria-hidden="true"
        >
          {getInitials(profile.name)}
        </span>
        <div className="family-form-card__text">
          <div className="family-form-card__name">{profile.name}</div>
          <div className="family-form-card__subrow">
            <span className="family-form-card__meta">
              {t("Sub-profil anak · {count} lejar", {
                count: profile.ledgers.length,
              })}
            </span>
            <span className="family-form-card__balance">
              {formatRm(profile.totalCashBalanceRm)}
            </span>
          </div>
        </div>
      </div>
    );
  } else if (editingAccount && account) {
    card = (
      <div className="family-form-card family-form-card--member">
        <span
          className="family-avatar family-avatar--self"
          aria-hidden="true"
        >
          {getInitials(account.displayName)}
        </span>
        <div className="family-form-card__text">
          <div className="family-form-card__name">{account.displayName}</div>
          <div className="family-form-card__subrow">
            <span className="family-form-card__meta">
              {t("Akaun utama")}
            </span>
            <span
              className={`pill pill--lg family-form-card__pill ${
                account.pending ? "pill--gold" : "pill--mint"
              }`}
            >
              {account.pending ? t("Menunggu") : t("Aktif")}
            </span>
          </div>
        </div>
      </div>
    );
  } else {
    card = (
      <div className="family-form-card family-form-card--context">
        <span className="family-form-card__icon" aria-hidden="true">
          <IconUser size={18} stroke={1.7} />
        </span>
        <div className="family-form-card__text">
          <div className="family-form-card__name">
            {role === "main" ? t("Akaun utama baharu") : t("Sub-profil baharu")}
          </div>
          <div className="family-form-card__meta">
            {role === "main"
              ? t("Boleh log masuk dengan emel")
              : t("Tidak perlu emel untuk log masuk")}
          </div>
        </div>
      </div>
    );
  }

  const note = editingProfile
    ? {
        line1: t("Nama dan tarikh lahir digunakan pada semua paparan."),
        line2: t("Akses perkongsian sedia ada dikekalkan."),
      }
    : editingAccount
      ? {
          line1: t("Akaun utama menggunakan emel ini untuk log masuk."),
          line2: t("Perubahan nama dikemas kini pada semua paparan."),
        }
      : role === "main"
        ? {
            line1: t("Akaun utama akan log masuk dengan emel ini."),
            line2: t("Kata laluan ditetapkan semasa log masuk pertama."),
          }
        : {
            line1: t("Sub-profil untuk ahli keluarga di bawah jagaan anda."),
            line2: t("Nama dan tarikh lahir digunakan pada semua paparan."),
          };

  const roleOptions: { value: Role; label: string }[] = [
    { value: "child", label: t("Sub-profil") },
    ...(canCreateMain ? [{ value: "main" as const, label: t("Akaun utama") }] : []),
  ];

  return (
    <form
      className={`form-view family-form ${isEdit ? "family-form--edit" : ""}`}
      onSubmit={handleSubmit}
      noValidate
    >
      <div className="family-form-body">
        {card}

        <section
          className="family-form-section"
          aria-labelledby="family-details-heading"
        >
          <h2
            id="family-details-heading"
            className="section-heading family-form-section__title"
          >
            {t("Butiran profil")}
          </h2>
          <div className="family-form-fields">
            <div className="form-group">
              <span className="field-label">{t("Peranan")}</span>
              <Segmented
                options={roleOptions}
                value={role}
                onChange={handleRoleChange}
                ariaLabel={t("Peranan")}
                disabled={isEdit}
              />
            </div>

            <TextField
              label={t("Nama penuh")}
              value={name}
              autoComplete="name"
              onChange={(next) => {
                setName(next);
                clearFieldError("name");
              }}
              error={errors.name}
            />

            {showEmail && (
              <TextField
                label={t("Emel")}
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(next) => {
                  setEmail(next);
                  clearFieldError("email");
                }}
                error={errors.email}
              />
            )}

            <DateField
              label={t("Tarikh lahir")}
              value={birthDate}
              onChange={(next) => {
                setBirthDate(next);
                clearFieldError("birthDate");
              }}
              error={errors.birthDate}
            />
          </div>
        </section>

        <div className="family-form-note">
          <PageNote line1={note.line1} line2={note.line2} />
        </div>

        {formError && (
          <div className="form-error family-form__error" role="alert">
            {formError}
          </div>
        )}
      </div>

      <ActionBar>
        <button
          type="button"
          className="btn btn--secondary btn--footer"
          onClick={onBack}
          disabled={saving}
        >
          {t("Batal")}
        </button>
        <button
          type="submit"
          className="btn btn--gold btn--footer"
          disabled={saving}
        >
          {saving ? (
            t("Menyimpan...")
          ) : (
            <>
              <IconCheck size={18} stroke={2} aria-hidden="true" />
              {t("Simpan")}
            </>
          )}
        </button>
      </ActionBar>
    </form>
  );
}

export function FamilyFormScreen({
  mode,
  profileId,
  accountId,
}: FamilyFormScreenProps) {
  const { profiles, user, back } = useApp();
  const { t } = useI18n();

  const editingProfile = mode === "edit" && Boolean(profileId);
  const editingAccount =
    mode === "edit" && !editingProfile && Boolean(accountId);

  const profile = editingProfile
    ? profiles.find((item) => item.id === profileId)
    : undefined;

  const [accounts, setAccounts] = useState<FamilyAccount[] | null>(null);
  const [accountsError, setAccountsError] = useState(false);

  useEffect(() => {
    if (!editingAccount) return;
    let cancelled = false;
    setAccounts(null);
    setAccountsError(false);
    if (user.role !== "ADMIN") {
      setAccounts([]);
      setAccountsError(true);
      return;
    }
    api
      .getFamilyAccounts()
      .then((result) => {
        if (!cancelled) setAccounts(result.accounts);
      })
      .catch(() => {
        if (!cancelled) {
          setAccounts([]);
          setAccountsError(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [editingAccount, accountId, user.role]);

  const account = editingAccount
    ? accounts?.find((item) => item.id === accountId)
    : undefined;

  const title =
    mode === "new" ? t("Tambah Ahli Keluarga") : t("Edit Ahli Keluarga");

  let subtitle: string | undefined;
  if (mode === "new") {
    subtitle = t("Daftar akaun utama atau sub-profil keluarga");
  } else if (editingProfile) {
    subtitle = profile
      ? t("Kemaskini profil {name}", { name: profile.name })
      : t("Kemaskini profil");
  } else if (editingAccount) {
    subtitle = account
      ? t("Kemaskini akaun {name}", { name: account.displayName })
      : t("Kemaskini akaun keluarga");
  }

  if (mode === "new") {
    return (
      <>
        <ScreenHeader title={title} subtitle={subtitle} onBack={back} />
        <FamilyFormContent onBack={back} />
      </>
    );
  }

  if (editingProfile) {
    if (!profile) {
      return (
        <FamilyFormMessage
          title={title}
          message={t("Profil tidak dijumpai.")}
          onBack={back}
        />
      );
    }
    if (profile.type === "SELF") {
      return (
        <FamilyFormMessage
          title={title}
          subtitle={t("Kemaskini profil")}
          message={t("Akaun utama anda tidak boleh disunting di sini.")}
          onBack={back}
        />
      );
    }
    return (
      <>
        <ScreenHeader title={title} subtitle={subtitle} onBack={back} />
        <FamilyFormContent key={profile.id} profile={profile} onBack={back} />
      </>
    );
  }

  if (editingAccount) {
    if (accounts === null) {
      return (
        <>
          <ScreenHeader
            title={title}
            subtitle={t("Kemaskini akaun keluarga")}
            onBack={back}
          />
          <ScreenSpinner label={t("Memuatkan akaun keluarga...")} />
        </>
      );
    }
    if (accountsError) {
      return (
        <FamilyFormMessage
          title={title}
          subtitle={t("Kemaskini akaun keluarga")}
          message={t("Akaun keluarga tidak dapat dimuatkan. Cuba lagi.")}
          onBack={back}
        />
      );
    }
    if (!account) {
      return (
        <FamilyFormMessage
          title={title}
          subtitle={t("Kemaskini akaun keluarga")}
          message={t("Akaun keluarga tidak dijumpai.")}
          onBack={back}
        />
      );
    }
    return (
      <>
        <ScreenHeader title={title} subtitle={subtitle} onBack={back} />
        <FamilyFormContent key={account.id} account={account} onBack={back} />
      </>
    );
  }

  return (
    <FamilyFormMessage
      title={title}
      message={t("Profil atau akaun tidak dijumpai.")}
      onBack={back}
    />
  );
}
