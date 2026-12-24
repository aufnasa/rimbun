import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import type {
  AuthUser,
  ProfileData,
  UserSettings,
  ZakatSummaryResponse,
} from "../lib/types";
import { AppProvider, type AppContextValue, type Route, type Tab, type Theme } from "./context";
import { SwUpdateBanner } from "./SwUpdate";
import { BottomNav, TopBar } from "./components";
import { I18nProvider, makeTranslator, type Lang } from "./i18n";
import {
  ChangePasswordScreen,
  InviteScreen,
  LoginScreen,
  SetupScreen,
} from "./screens/Auth";
import { HomeScreen } from "./screens/Home";
import { LejarScreen } from "./screens/Lejar";
import { LedgerDetailScreen } from "./screens/LedgerDetail";
import { RecordFormScreen } from "./screens/RecordForm";
import { LedgerFormScreen } from "./screens/LedgerForm";
import { ProjectionScreen } from "./screens/Projection";
import { ZakatScreen } from "./screens/Zakat";
import { ZakatSettingsScreen } from "./screens/ZakatSettings";
import { SettingsScreen } from "./screens/Settings";
import { FamilyScreen } from "./screens/Family";
import { FamilyFormScreen } from "./screens/FamilyForm";

const THEME_KEY = "rimbun-theme-v2";
const LANGUAGE_KEY = "rimbun-language";
const TAB_ROUTES = new Set(["home", "ledgers", "projection", "zakat"]);

function readTheme(): Theme {
  if (typeof window === "undefined") return "light";
  return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
}

function readLanguage(): Lang {
  if (typeof window === "undefined") return "ms";
  return localStorage.getItem(LANGUAGE_KEY) === "en" ? "en" : "ms";
}

const DEFAULT_SETTINGS = (theme: Theme, language: Lang): UserSettings => ({
  theme,
  language,
  zakatNisabRm: 38748,
  zakatRatePct: 2.5,
  zakatMethod: "HARTA",
});

function BootScreen({ label }: { label: string }) {
  return (
    <div
      className="app"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100dvh",
        gap: 12,
      }}
    >
      <span className="spinner" aria-hidden="true" />
      <span style={{ fontSize: 13, color: "var(--text-muted)" }}>{label}</span>
    </div>
  );
}

export function App() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [language, setLanguage] = useState<Lang>(readLanguage);
  const [booting, setBooting] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);

  const inviteMatch = window.location.pathname.match(/^\/invite\/([^/]+)$/);
  const inviteToken = inviteMatch ? decodeURIComponent(inviteMatch[1]) : null;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    const color = theme === "dark" ? "#07110c" : "#ffffff";
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute("content", color));
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    api
      .authStatus()
      .then((res) => {
        setNeedsSetup(res.needsSetup);
        setUser(res.user);
      })
      .catch(() => {
        setNeedsSetup(false);
        setUser(null);
      })
      .finally(() => setBooting(false));
  }, []);

  const applyLanguage = useCallback((next: Lang) => {
    setLanguage(next);
    localStorage.setItem(LANGUAGE_KEY, next);
  }, []);

  const applyTheme = useCallback((next: Theme) => {
    setTheme(next);
    localStorage.setItem(THEME_KEY, next);
  }, []);

  const handleAuthSuccess = useCallback((nextUser: AuthUser) => {
    setNeedsSetup(false);
    setUser(nextUser);
    if (window.location.pathname !== "/") {
      window.history.replaceState({}, "", "/");
    }
  }, []);

  const handleLogout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    setUser(null);
    setNeedsSetup(false);
    if (window.location.pathname !== "/") {
      window.history.replaceState({}, "", "/");
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    if (user) {
      void api
        .updateSettings({ theme: next })
        .catch(() => undefined);
    }
  }, [theme, user, applyTheme]);

  if (booting) {
    return (
      <I18nProvider lang={language}>
        <BootScreen label={makeTranslator(language)("Memuatkan Rimbun...")} />
      </I18nProvider>
    );
  }

  let content: ReactNode;

  if (inviteToken && !user) {
    content = (
      <InviteScreen token={inviteToken} onSuccess={handleAuthSuccess} />
    );
  } else if (needsSetup) {
    content = <SetupScreen onComplete={handleAuthSuccess} />;
  } else if (!user) {
    content = <LoginScreen onSuccess={handleAuthSuccess} />;
  } else if (user.mustChangePassword) {
    content = (
      <ChangePasswordScreen
        user={user}
        onComplete={(nextUser) => setUser(nextUser)}
        onLogout={() => void handleLogout()}
      />
    );
  } else {
    content = (
      <Workspace
        user={user}
        theme={theme}
        language={language}
        toggleTheme={toggleTheme}
        applyLanguage={applyLanguage}
        logout={handleLogout}
      />
    );
  }

  return (
    <I18nProvider lang={language}>
      {content}
      <SwUpdateBanner />
    </I18nProvider>
  );
}

function Workspace({
  user,
  theme,
  language,
  toggleTheme,
  applyLanguage,
  logout,
}: {
  user: AuthUser;
  theme: Theme;
  language: Lang;
  toggleTheme: () => void;
  applyLanguage: (language: Lang) => void;
  logout: () => Promise<void>;
}) {
  const [loaded, setLoaded] = useState(false);
  const [profiles, setProfiles] = useState<ProfileData[]>([]);
  const [sharedProfiles, setSharedProfiles] = useState<ProfileData[]>([]);
  const [zakat, setZakat] = useState<ZakatSummaryResponse | null>(null);
  const [settings, setSettings] = useState<UserSettings>(() =>
    DEFAULT_SETTINGS(theme, language),
  );
  const [stack, setStack] = useState<Route[]>([{ name: "home" }]);
  const [toastMessage, setToastMessage] = useState("");
  const toastTimer = useRef<number | undefined>(undefined);

  const loadData = useCallback(async () => {
    const [profilesRes, zakatRes, settingsRes] = await Promise.all([
      api.getProfiles(),
      api.getZakatSummary(),
      api.getSettings(),
    ]);
    setProfiles(profilesRes.profiles);
    setSharedProfiles(profilesRes.sharedProfiles);
    setZakat(zakatRes);
    setSettings(settingsRes.settings);
    if (settingsRes.settings.language) {
      applyLanguage(settingsRes.settings.language);
    }
  }, [applyLanguage]);

  useEffect(() => {
    void loadData()
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, [loadData]);

  const refresh = useCallback(async () => {
    await loadData();
  }, [loadData]);

  const toast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMessage(""), 2800);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const route = stack[stack.length - 1];

  const navigate = useCallback((next: Route) => {
    setStack((previous) => [...previous, next]);
  }, []);

  const back = useCallback(() => {
    setStack((previous) =>
      previous.length > 1 ? previous.slice(0, -1) : previous,
    );
  }, []);

  const selectTab = useCallback((tab: Tab) => {
    setStack([{ name: tab }]);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [route]);

  const setLanguage = useCallback(
    async (next: Lang) => {
      const result = await api.updateSettings({ language: next });
      setSettings((previous) => ({ ...previous, ...result.settings }));
      applyLanguage(next);
    },
    [applyLanguage],
  );

  const contextValue = useMemo<AppContextValue>(
    () => ({
      user,
      profiles,
      sharedProfiles,
      allProfiles: [...profiles, ...sharedProfiles],
      zakat,
      settings,
      theme,
      language,
      route,
      navigate,
      back,
      selectTab,
      refresh,
      logout,
      toggleTheme,
      setLanguage,
      toast,
    }),
    [
      user,
      profiles,
      sharedProfiles,
      zakat,
      settings,
      theme,
      language,
      route,
      navigate,
      back,
      selectTab,
      refresh,
      logout,
      toggleTheme,
      setLanguage,
      toast,
    ],
  );

  const isTab = TAB_ROUTES.has(route.name);
  const showTopBar = isTab;
  const showNav = isTab || route.name === "ledger";

  if (!loaded) {
    return (
      <AppProvider value={contextValue}>
        <div className="app">
          <div className={`app-view ${showNav ? "app-view--tab" : "app-view--tabless"}`}>
            {showTopBar && <TopBar />}
            <div style={{ paddingTop: 60 }}>
              <BootScreen label={makeTranslator(language)("Memuatkan Rimbun...")} />
            </div>
          </div>
        </div>
      </AppProvider>
    );
  }

  const renderRoute = () => {
    switch (route.name) {
      case "home":
        return <HomeScreen />;
      case "ledgers":
        return <LejarScreen />;
      case "projection":
        return <ProjectionScreen />;
      case "zakat":
        return <ZakatScreen />;
      case "ledger":
        return <LedgerDetailScreen ledgerId={route.ledgerId} />;
      case "record-new":
        return (
          <RecordFormScreen
            mode="new"
            ledgerId={route.ledgerId}
            startScan={route.startScan}
          />
        );
      case "record-edit":
        return (
          <RecordFormScreen
            mode="edit"
            ledgerId={route.ledgerId}
            txn={route.txn}
            ledgerLabel={route.ledgerLabel}
            txnDateLabel={route.txnDateLabel}
          />
        );
      case "ledger-new":
        return <LedgerFormScreen mode="new" profileId={route.profileId} />;
      case "ledger-edit":
        return <LedgerFormScreen mode="edit" ledgerId={route.ledgerId} />;
      case "family":
        return <FamilyScreen />;
      case "family-form":
        return (
          <FamilyFormScreen
            mode={route.mode}
            profileId={route.profileId}
            accountId={route.accountId}
          />
        );
      case "settings":
        return <SettingsScreen />;
      case "zakat-settings":
        return <ZakatSettingsScreen />;
    }
  };

  return (
    <AppProvider value={contextValue}>
      <div className="app">
        <div className={`app-view ${showNav ? "app-view--tab" : "app-view--tabless"}`}>
          {showTopBar && <TopBar />}
          {renderRoute()}
          {showNav && <BottomNav />}
        </div>
        {toastMessage && (
          <div className="toast" role="status">
            {toastMessage}
          </div>
        )}
      </div>
    </AppProvider>
  );
}
