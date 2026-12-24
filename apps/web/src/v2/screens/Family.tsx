import { useEffect, useMemo, useState } from "react";
import { IconChevronRight, IconPlus } from "@tabler/icons-react";
import { api } from "../../lib/api";
import { formatRm } from "../../lib/format";
import type { FamilyAccount, ProfileData } from "../../lib/types";
import {
  ActionBar,
  ConfirmSheet,
  PageNote,
  ScreenHeader,
  Sheet,
  getInitials,
} from "../components";
import { useApp } from "../context";
import { useI18n } from "../i18n";
import "./family.css";

const EMAIL_RE = /^\S+@\S+\.\S+$/;

type ShareItem = {
  profileId: string;
  profileName: string;
  userId: string;
  email: string;
  displayName: string;
};

export function FamilyScreen() {
  const { profiles, user, navigate, back, refresh, toast } = useApp();
  const { t } = useI18n();

  const [accounts, setAccounts] = useState<FamilyAccount[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteSuccess, setInviteSuccess] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerEmail, setPickerEmail] = useState("");
  const [pickerError, setPickerError] = useState("");
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ShareItem | null>(null);
  const [revokeError, setRevokeError] = useState("");
  const [revokeBusy, setRevokeBusy] = useState(false);

  useEffect(() => {
    if (user.role !== "ADMIN") {
      setAccounts([]);
      return;
    }
    let cancelled = false;
    api
      .getFamilyAccounts()
      .then((result) => {
        if (!cancelled) setAccounts(result.accounts);
      })
      .catch(() => {
        // The family-account endpoint is optional (admin only); hide it quietly.
        if (!cancelled) setAccounts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [user.id, user.role]);

  const children = useMemo(
    () => profiles.filter((profile) => profile.type === "CHILD"),
    [profiles],
  );

  const childIndexById = useMemo(() => {
    const map = new Map<string, number>();
    children.forEach((profile, index) => map.set(profile.id, index));
    return map;
  }, [children]);

  const shareItems = useMemo<ShareItem[]>(() => {
    const items: ShareItem[] = [];
    for (const profile of profiles) {
      if (profile.permission !== "OWNER") continue;
      for (const share of profile.shares) {
        items.push({
          profileId: profile.id,
          profileName: profile.name,
          userId: share.userId,
          email: share.email,
          displayName: share.displayName,
        });
      }
    }
    return items;
  }, [profiles]);

  const handleInviteSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setInviteSuccess("");
    const email = inviteEmail.trim().toLowerCase();
    if (!email) {
      setInviteError(t("Masukkan emel ahli keluarga."));
      return;
    }
    if (!EMAIL_RE.test(email)) {
      setInviteError(t("Emel tidak sah."));
      return;
    }
    if (children.length === 0) {
      setInviteError(t("Tambah sub-profil dahulu untuk berkongsi akses."));
      return;
    }
    setInviteError("");
    setPickerError("");
    setPickerEmail(email);
    setPickerOpen(true);
  };

  const closePicker = () => {
    if (sharingId !== null) return;
    setPickerOpen(false);
    setPickerError("");
  };

  const handleShare = async (profile: ProfileData) => {
    if (sharingId !== null) return;
    setSharingId(profile.id);
    setPickerError("");
    try {
      await api.shareProfile(profile.id, pickerEmail);
      setPickerOpen(false);
      setInviteEmail("");
      setInviteError("");
      setInviteSuccess(
        t("Akses lihat sahaja diberikan kepada {email}.", { email: pickerEmail }),
      );
      await refresh().catch(() => undefined);
    } catch (error) {
      setPickerError(
        error instanceof Error ? error.message : t("Gagal berkongsi akses."),
      );
    } finally {
      setSharingId(null);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    const target = revokeTarget;
    setRevokeBusy(true);
    setRevokeError("");
    try {
      await api.revokeShare(target.profileId, target.userId);
      await refresh().catch(() => undefined);
      setRevokeTarget(null);
      setInviteError("");
      setInviteSuccess(
        t("Akses lihat sahaja untuk {name} telah dibatalkan.", {
          name: target.displayName,
        }),
      );
      toast(t("Akses lihat sahaja dibatalkan."));
    } catch (error) {
      setRevokeError(
        error instanceof Error ? error.message : t("Gagal membatalkan akses."),
      );
    } finally {
      setRevokeBusy(false);
    }
  };

  const profileCount = profiles.length + accounts.length;

  return (
    <>
      <ScreenHeader
        title={t("Keluarga")}
        subtitle={t("Urus sub-profil dan akses keluarga")}
        onBack={back}
      />

      <div className="family-body">
        <section
          className="family-section"
          aria-labelledby="family-profiles-heading"
        >
          <div className="family-section__head">
            <h2 id="family-profiles-heading" className="section-heading">
              {t("Profil keluarga")}
            </h2>
            <span className="family-count">
              {t("{count} profil", { count: profileCount })}
            </span>
          </div>

          <div className="family-list family-list--members">
            {profiles.map((profile) => {
              const isSelf = profile.type === "SELF";
              const childIndex = childIndexById.get(profile.id) ?? 0;
              const tone = isSelf ? "self" : childIndex % 2 === 0 ? "mint" : "gold";
              const meta = isSelf
                ? t("Akaun utama · {count} lejar", {
                    count: profile.ledgers.length,
                  })
                : t("Sub-profil · {count} lejar", {
                    count: profile.ledgers.length,
                  });
              const content = (
                <>
                  <span
                    className={`family-avatar family-avatar--${tone}`}
                    aria-hidden="true"
                  >
                    {getInitials(profile.name)}
                  </span>
                  <span className="family-row__text">
                    <span className="family-row__name">{profile.name}</span>
                    <span className="family-row__meta">{meta}</span>
                  </span>
                  <span className="family-row__right">
                    <span className="family-row__balance">
                      {formatRm(profile.totalCashBalanceRm)}
                    </span>
                    <IconChevronRight
                      size={18}
                      stroke={1.8}
                      className="family-row__chevron"
                      aria-hidden="true"
                    />
                  </span>
                </>
              );
              // The account owner's own main profile is listed but not editable here.
              return isSelf ? (
                <div key={profile.id} className="family-row">
                  {content}
                </div>
              ) : (
                <button
                  key={profile.id}
                  type="button"
                  className="family-row"
                  onClick={() =>
                    navigate({
                      name: "family-form",
                      mode: "edit",
                      profileId: profile.id,
                    })
                  }
                >
                  {content}
                </button>
              );
            })}

            {accounts.map((account) => (
              <button
                key={`account-${account.id}`}
                type="button"
                className="family-row"
                onClick={() =>
                  navigate({
                    name: "family-form",
                    mode: "edit",
                    accountId: account.id,
                  })
                }
              >
                <span
                  className="family-avatar family-avatar--self"
                  aria-hidden="true"
                >
                  {getInitials(account.displayName)}
                </span>
                <span className="family-row__text">
                  <span className="family-row__name">{account.displayName}</span>
                  <span className="family-row__meta">
                    {account.pending
                      ? t("Akaun utama · Belum log masuk")
                      : t("Akaun utama · Aktif")}
                  </span>
                </span>
                <span className="family-row__right">
                  <span
                    className={`pill pill--lg family-row__status ${
                      account.pending ? "pill--gold" : "pill--mint"
                    }`}
                  >
                    {account.pending ? t("Menunggu") : t("Aktif")}
                  </span>
                  <IconChevronRight
                    size={18}
                    stroke={1.8}
                    className="family-row__chevron"
                    aria-hidden="true"
                  />
                </span>
              </button>
            ))}
          </div>
        </section>

        <section
          className="family-section"
          aria-labelledby="family-access-heading"
        >
          <div className="family-section__head">
            <h2 id="family-access-heading" className="section-heading">
              {t("Akses lihat sahaja")}
            </h2>
          </div>

          {shareItems.length === 0 ? (
            <p className="family-empty">
              {t("Belum ada akses lihat sahaja dikongsi.")}
            </p>
          ) : (
            <div className="family-list family-list--shares">
              {shareItems.map((item) => (
                <button
                  key={`${item.profileId}:${item.userId}`}
                  type="button"
                  className="family-row family-row--share"
                  onClick={() => {
                    setInviteSuccess("");
                    setRevokeError("");
                    setRevokeTarget(item);
                  }}
                >
                  <span
                    className="family-avatar family-avatar--sm family-avatar--mint"
                    aria-hidden="true"
                  >
                    {getInitials(item.displayName).slice(0, 1)}
                  </span>
                  <span className="family-row__text">
                    <span className="family-row__name">{item.displayName}</span>
                    <span className="family-row__meta">
                      {item.email} · {item.profileName}
                    </span>
                  </span>
                  <span className="family-access-pill">{t("Lihat sahaja")}</span>
                </button>
              ))}
            </div>
          )}

          <form className="family-invite" onSubmit={handleInviteSubmit} noValidate>
            <label className="family-invite__label" htmlFor="family-invite-email">
              {t("Kongsi akses baharu")}
            </label>
            <div
              className={`field family-invite__field ${
                inviteError ? "is-invalid" : ""
              }`}
            >
              <input
                id="family-invite-email"
                type="email"
                inputMode="email"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={t("Emel ahli keluarga")}
                value={inviteEmail}
                onChange={(event) => {
                  setInviteEmail(event.target.value);
                  if (inviteError) setInviteError("");
                  if (inviteSuccess) setInviteSuccess("");
                }}
              />
              <button
                type="submit"
                className="family-invite__btn"
                disabled={sharingId !== null}
              >
                {t("Kongsi")}
              </button>
            </div>
            {inviteError && (
              <div className="form-error" role="alert">
                {inviteError}
              </div>
            )}
            {inviteSuccess && (
              <div className="form-success" role="status">
                {inviteSuccess}
              </div>
            )}
          </form>

          <div className="family-note">
            <PageNote
              line1={t("Akses lihat sahaja hanya untuk melihat.")}
              line2={t("Ahli keluarga tidak boleh mengubah data.")}
            />
          </div>
        </section>
      </div>

      <ActionBar>
        <button
          type="button"
          className="btn btn--gold btn--footer"
          onClick={() => navigate({ name: "family-form", mode: "new" })}
        >
          <IconPlus size={18} stroke={2} aria-hidden="true" />
          {t("Tambah ahli keluarga")}
        </button>
      </ActionBar>

      <Sheet
        open={pickerOpen}
        onClose={closePicker}
        title={t("Pilih profil")}
        description={t(
          "Akses lihat sahaja akan diberikan kepada {email}. Pilih profil yang hendak dikongsi.",
          { email: pickerEmail },
        )}
        className="picker-sheet family-picker-sheet"
      >
        {pickerError && (
          <div className="form-error family-picker__error" role="alert">
            {pickerError}
          </div>
        )}
        <ul className="picker-list" role="listbox" aria-label={t("Pilih profil")}>
          {children.map((profile, index) => (
            <li key={profile.id}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                className="picker-option family-picker-option"
                disabled={sharingId !== null}
                onClick={() => void handleShare(profile)}
              >
                <span className="family-picker-option__main">
                  <span
                    className={`family-avatar family-avatar--sm family-avatar--${
                      index % 2 === 0 ? "mint" : "gold"
                    }`}
                    aria-hidden="true"
                  >
                    {getInitials(profile.name)}
                  </span>
                  <span className="family-picker-option__text">
                    <span className="picker-option__label">{profile.name}</span>
                    <span className="picker-option__sub">
                      {t("Sub-profil · {count} lejar", {
                        count: profile.ledgers.length,
                      })}
                    </span>
                  </span>
                </span>
                {sharingId === profile.id ? (
                  <span className="spinner" aria-hidden="true" />
                ) : (
                  <IconChevronRight
                    size={18}
                    stroke={1.8}
                    className="family-picker-option__chevron"
                    aria-hidden="true"
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      <ConfirmSheet
        open={revokeTarget !== null}
        title={t("Batal akses lihat sahaja")}
        message={
          revokeTarget ? (
            <>
              {t(
                "Batal akses lihat sahaja untuk {name} ({email}) pada profil {profile}?",
                {
                  name: revokeTarget.displayName,
                  email: revokeTarget.email,
                  profile: revokeTarget.profileName,
                },
              )}
              {revokeError && (
                <>
                  {" "}
                  <span
                    className="form-error family-confirm-error"
                    role="alert"
                  >
                    {revokeError}
                  </span>
                </>
              )}
            </>
          ) : (
            ""
          )
        }
        confirmLabel={t("Batal akses")}
        danger
        onConfirm={handleRevoke}
        onClose={() => {
          if (revokeBusy) return;
          setRevokeTarget(null);
          setRevokeError("");
        }}
      />
    </>
  );
}
