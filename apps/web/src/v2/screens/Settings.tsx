import { useEffect, useState } from "react";
import { IconCheck } from "@tabler/icons-react";
import { api } from "../../lib/api";
import type { SystemVersionResponse } from "../../lib/types";
import { ActionBar, ScreenHeader, Switch, getInitials } from "../components";
import { useApp } from "../context";
import { roleText, useI18n, type Lang } from "../i18n";
import "./finance.css";

const LANGUAGE_OPTIONS: Array<{ value: Lang; label: string; descriptionKey: string }> = [
  { value: "ms", label: "Bahasa Melayu", descriptionKey: "Bahasa utama" },
  { value: "en", label: "English", descriptionKey: "Bahasa Inggeris" },
];

function formatVersion(version: string): string {
  return `v${version.replace(/^v/i, "")}`;
}

export function SettingsScreen() {
  const { user, theme, language, toggleTheme, setLanguage, logout, toast, back } = useApp();
  const { t } = useI18n();

  const [version, setVersion] = useState<SystemVersionResponse | null>(null);
  const [languageBusy, setLanguageBusy] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .getSystemVersion()
      .then((response) => {
        if (alive) setVersion(response);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const chooseLanguage = async (next: Lang) => {
    if (next === language || languageBusy) return;
    setLanguageBusy(true);
    try {
      await setLanguage(next);
    } catch {
      toast(t("Gagal menukar bahasa. Sila cuba lagi."));
    } finally {
      setLanguageBusy(false);
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      setLoggingOut(false);
      toast(t("Gagal log keluar. Sila cuba lagi."));
    }
  };

  const updateAvailable = Boolean(version?.updateAvailable);

  return (
    <div className="prefs">
      <ScreenHeader
        title={t("Tetapan")}
        subtitle={t("Akaun, bahasa dan paparan")}
        onBack={back}
      />

      <div className="subpage-body prefs-body">
        <section className="card prefs-account" aria-label={t("Akaun")}>
          <span className="prefs-avatar" aria-hidden="true">
            {getInitials(user.displayName)}
          </span>
          <div className="prefs-account__text">
            <div className="prefs-account__name">{user.displayName}</div>
            <div className="prefs-account__meta">
              {user.email} · {roleText(user.role, t)}
            </div>
          </div>
        </section>

        <h2 className="section-heading prefs-heading">{t("Bahasa")}</h2>
        <div
          className="prefs-langs"
          role="radiogroup"
          aria-label={t("Bahasa")}
          aria-busy={languageBusy || undefined}
        >
          {LANGUAGE_OPTIONS.map((option) => {
            const selected = language === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`prefs-lang ${selected ? "is-selected" : ""}`}
                onClick={() => void chooseLanguage(option.value)}
              >
                <span className="prefs-lang__radio" aria-hidden="true">
                  {selected && <IconCheck size={12} stroke={1.8} />}
                </span>
                <span className="prefs-lang__text">
                  <span className="prefs-lang__label">{option.label}</span>
                  <span className="prefs-lang__desc">{t(option.descriptionKey)}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="prefs-helper">{t("Tukar bahasa untuk semua skrin")}</p>

        <h2 className="section-heading prefs-heading prefs-heading--appearance">
          {t("Paparan")}
        </h2>
        <div className="prefs-toggle-row">
          <span className="prefs-toggle-label">{t("Mod gelap")}</span>
          <Switch
            checked={theme === "dark"}
            onChange={() => toggleTheme()}
            label={t("Mod gelap")}
          />
        </div>
        <div className="rule prefs-rule" />

        <h2 className="section-heading prefs-heading prefs-heading--system">
          {t("Sistem")}
        </h2>
        <div className="prefs-version-row">
          <span className="prefs-version-label">{t("Versi Rimbun")}</span>
          <span className="prefs-version-value">
            {version ? formatVersion(version.currentVersion) : "—"}
          </span>
          {version &&
            (updateAvailable ? (
              version.releaseUrl ? (
                <a
                  className="pill pill--lg pill--gold prefs-version-pill"
                  href={version.releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("Kemaskini")}
                </a>
              ) : (
                <span className="pill pill--lg pill--gold prefs-version-pill">
                  {t("Kemaskini")}
                </span>
              )
            ) : (
              <span className="pill pill--lg pill--mint prefs-version-pill">
                {t("Terkini")}
              </span>
            ))}
        </div>
      </div>

      <ActionBar>
        <button
          type="button"
          className="btn btn--secondary btn--footer"
          disabled={loggingOut}
          onClick={() => void handleLogout()}
        >
          {loggingOut && <span className="spinner" aria-hidden="true" />}
          {t("Log keluar")}
        </button>
      </ActionBar>
    </div>
  );
}
