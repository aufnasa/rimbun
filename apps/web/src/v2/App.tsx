import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../lib/api";
import type {
  AuthUser,
  ProfileData,
  UserSettings,
  ZakatSummaryResponse,
} from "../lib/types";
import { AppProvider, type AppContextValue, type Route, type Tab, type Theme } from "./context";
import { SwUpdateBanner } from "./SwUpdate";
import { DeviceChrome } from "./DeviceChrome";
import { BottomNav, ScreenSpinner, TopBar } from "./components";
import { I18nProvider, makeTranslator, type Lang } from "./i18n";
import { HomeScreen } from "./screens/Home";
import { LejarScreen } from "./screens/Lejar";
import { ProjectionScreen } from "./screens/Projection";
import { ZakatScreen } from "./screens/Zakat";
import {
  resolveActiveScope,
  visibleProfilesForScope,
  zakatForScope,
} from "./scope";
/**
 * Lazy screen wrapper whose module can be warmed ahead of time. Once preloaded,
 * the screen renders immediately on its first visit with no Suspense fallback.
 */
function lazyScreen<T extends ComponentType<any>>(loader: () => Promise<{ default: T }>) {
  type Props = ComponentProps<T>;
  let Ready: T | null = null;
  let pending: Promise<{ default: T }> | null = null;
  const load = () => {
    if (!pending) {
      pending = loader()
        .then((module) => {
          Ready = module.default;
          return module;
        })
        .catch((error) => {
          pending = null;
          throw error;
        });
    }
    return pending;
  };
  const LazyFallback = lazy(load) as unknown as ComponentType<Props>;
  function Screen(props: Props) {
    if (Ready) {
      const Loaded = Ready as unknown as ComponentType<Props>;
      return <Loaded {...props} />;
    }
    return <LazyFallback {...props} />;
  }
  return Object.assign(Screen, { preload: load });
}

const LoginScreen = lazyScreen(() =>
  import("./screens/Auth").then((module) => ({ default: module.LoginScreen })),
);
const SetupScreen = lazyScreen(() =>
  import("./screens/Auth").then((module) => ({ default: module.SetupScreen })),
);
const InviteScreen = lazyScreen(() =>
  import("./screens/Auth").then((module) => ({ default: module.InviteScreen })),
);
const ChangePasswordScreen = lazyScreen(() =>
  import("./screens/Auth").then((module) => ({ default: module.ChangePasswordScreen })),
);
// Main tabs load with the shell, so switching tabs never waits for a chunk.
const LedgerDetailScreen = lazyScreen(() =>
  import("./screens/LedgerDetail").then((module) => ({ default: module.LedgerDetailScreen })),
);
const RecordFormScreen = lazyScreen(() =>
  import("./screens/RecordForm").then((module) => ({ default: module.RecordFormScreen })),
);
const LedgerFormScreen = lazyScreen(() =>
  import("./screens/LedgerForm").then((module) => ({ default: module.LedgerFormScreen })),
);
const ZakatSettingsScreen = lazyScreen(() =>
  import("./screens/ZakatSettings").then((module) => ({ default: module.ZakatSettingsScreen })),
);
const SettingsScreen = lazyScreen(() =>
  import("./screens/Settings").then((module) => ({ default: module.SettingsScreen })),
);
const FamilyScreen = lazyScreen(() =>
  import("./screens/Family").then((module) => ({ default: module.FamilyScreen })),
);
const FamilyFormScreen = lazyScreen(() =>
  import("./screens/FamilyForm").then((module) => ({ default: module.FamilyFormScreen })),
);

// Warm secondary screens right after the first screen paints; opening one then feels instant.
const prefetchSecondaryScreens = () => {
  void LedgerDetailScreen.preload();
  void RecordFormScreen.preload();
  void LedgerFormScreen.preload();
  void ZakatSettingsScreen.preload();
  void SettingsScreen.preload();
  void FamilyScreen.preload();
  void FamilyFormScreen.preload();
};

const THEME_KEY = "rimbun-theme-v2";
const LANGUAGE_KEY = "rimbun-language";
const scopeStorageKey = (userId: string) => `rimbun-profile-scope:${userId}`;
const TAB_ROUTES = new Set(["home", "ledgers", "projection", "zakat"]);
const TAB_ORDER: Tab[] = ["home", "ledgers", "projection", "zakat"];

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

type SwipeState = {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  lastX: number;
  lastTime: number;
  axis: "h" | "v" | null;
  edgeBack: boolean;
  offset: number;
};

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function canStartSwipe(target: EventTarget | null, root: HTMLElement): boolean {
  if (!(target instanceof Element)) return true;
  if (
    target.closest(
      "input, textarea, select, [contenteditable='true'], [data-swipe-ignore], [role='slider']",
    )
  ) {
    return false;
  }
  let node: Element | null = target;
  while (node && node !== root) {
    const style = window.getComputedStyle(node);
    if (
      (style.overflowX === "auto" || style.overflowX === "scroll") &&
      node.scrollWidth > node.clientWidth + 4
    ) {
      return false;
    }
    node = node.parentElement;
  }
  return true;
}

/**
 * Touch gestures: swipe between main tabs and from the left edge to go back.
 * The current screen follows the finger, then snaps back or commits.
 */
function useSwipeGestures({
  tab,
  canGoBack,
  selectTab,
  back,
  dragRef,
  previewRef,
  setPreviewTab,
}: {
  tab: Tab | null;
  canGoBack: boolean;
  selectTab: (tab: Tab) => void;
  back: () => void;
  dragRef: { current: HTMLDivElement | null };
  previewRef: { current: HTMLDivElement | null };
  setPreviewTab: (tab: Tab | null) => void;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<SwipeState | null>(null);
  const previewTabRef = useRef<Tab | null>(null);
  const clickTimerRef = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    },
    [],
  );

  const suppressNextClick = () => {
    const onClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("click", onClick, { capture: true, once: true });
    if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    clickTimerRef.current = window.setTimeout(() => {
      window.removeEventListener("click", onClick, true);
    }, 400);
  };

  const applyDrag = (offset: number) => {
    const el = dragRef.current;
    if (!el || prefersReducedMotion()) return;
    el.style.transform = offset === 0 ? "" : `translate3d(${offset}px, 0, 0)`;
  };

  const showPreview = (nextTab: Tab | null, x: number) => {
    const el = previewRef.current;
    if (el) el.style.transform = `translate3d(${x}px, 0, 0)`;
    if (previewTabRef.current !== nextTab) {
      previewTabRef.current = nextTab;
      setPreviewTab(nextTab);
    }
  };

  const clearPreview = () => showPreview(null, 0);

  const settleDrag = (from: number) => {
    const el = dragRef.current;
    if (!el) return;
    if (from === 0 || prefersReducedMotion() || typeof el.animate !== "function") {
      el.style.transform = "";
      return;
    }
    const animation = el.animate(
      [{ transform: `translate3d(${from}px, 0, 0)` }, { transform: "translate3d(0px, 0, 0)" }],
      { duration: 280, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
    const clear = () => {
      if (el.isConnected) el.style.transform = "";
    };
    animation.onfinish = clear;
    animation.oncancel = clear;
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    stateRef.current = null;
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    const root = rootRef.current;
    if (!root || !canStartSwipe(event.target, root)) return;
    const edgeBack = !tab && canGoBack && event.clientX <= 28;
    if (!tab && !edgeBack) return;
    stateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: event.timeStamp,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      axis: null,
      edgeBack,
      offset: 0,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = stateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (!state.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        stateRef.current = null;
        return;
      }
      state.axis = "h";
      try {
        rootRef.current?.setPointerCapture(event.pointerId);
      } catch {
        // Capture can fail if the pointer already ended; dragging still works inside the view.
      }
    }
    state.lastX = event.clientX;
    state.lastTime = event.timeStamp;
    if (state.edgeBack && dx <= 0) {
      state.offset = 0;
      applyDrag(0);
      return;
    }
    const width = rootRef.current?.clientWidth || window.innerWidth;
    if (state.edgeBack) {
      state.offset = Math.min(dx * 0.9, width);
      showPreview(null, 0);
    } else if (tab) {
      const index = TAB_ORDER.indexOf(tab);
      const nextTab = TAB_ORDER[index + (dx < 0 ? 1 : -1)] ?? null;
      const hasTarget = Boolean(nextTab);
      const raw = dx * (hasTarget ? 0.9 : 0.22);
      const limit = width * (hasTarget ? 0.92 : 0.12);
      state.offset = Math.max(-limit, Math.min(limit, raw));
      if (nextTab) {
        // Reveal the next/previous tab in the gap beside the dragged screen.
        showPreview(nextTab, dx < 0 ? width + state.offset : state.offset - width);
      } else {
        clearPreview();
      }
    }
    applyDrag(state.offset);
  };

  const releasePointer = (pointerId: number) => {
    try {
      if (rootRef.current?.hasPointerCapture(pointerId)) {
        rootRef.current.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore capture release failures.
    }
  };

  const finishSwipe = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = stateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    stateRef.current = null;
    releasePointer(event.pointerId);
    clearPreview();
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (state.axis !== "h") {
      if (state.offset) settleDrag(state.offset);
      return;
    }
    const elapsed = Math.max(1, event.timeStamp - state.startTime);
    const velocity = dx / elapsed;
    const isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.2;
    const dist = Math.abs(dx);
    const flick = Math.abs(velocity) > 0.5 && dist > 28;
    const wantsSwitch = isHorizontal && (dist >= 64 || flick);
    if (dist > 8) suppressNextClick();

    if (state.edgeBack) {
      if (wantsSwitch && dx > 0) {
        back();
      } else {
        settleDrag(state.offset);
      }
      return;
    }
    if (!tab) {
      settleDrag(state.offset);
      return;
    }
    const index = TAB_ORDER.indexOf(tab);
    const next = TAB_ORDER[index + (dx < 0 ? 1 : -1)];
    if (wantsSwitch && next) {
      // Leave the dragged screen at its offset while it fades out; the next screen slides in.
      selectTab(next);
    } else {
      settleDrag(state.offset);
    }
  };

  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (stateRef.current?.pointerId !== event.pointerId) return;
    const state = stateRef.current;
    stateRef.current = null;
    releasePointer(event.pointerId);
    clearPreview();
    if (state.offset) settleDrag(state.offset);
  };

  return {
    ref: rootRef,
    onPointerDown,
    onPointerMove,
    onPointerUp: finishSwipe,
    onPointerCancel,
  };
}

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
  let authScreenKey: string | null = null;

  if (inviteToken && !user) {
    authScreenKey = "invite";
    content = (
      <InviteScreen token={inviteToken} onSuccess={handleAuthSuccess} />
    );
  } else if (needsSetup) {
    authScreenKey = "setup";
    content = <SetupScreen onComplete={handleAuthSuccess} />;
  } else if (!user) {
    authScreenKey = "login";
    content = <LoginScreen onSuccess={handleAuthSuccess} />;
  } else if (user.mustChangePassword) {
    authScreenKey = "change-password";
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
        applyTheme={applyTheme}
        applyLanguage={applyLanguage}
        logout={handleLogout}
      />
    );
  }

  return (
    <I18nProvider lang={language}>
      {authScreenKey ? (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={authScreenKey}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <Suspense
              fallback={
                <BootScreen label={makeTranslator(language)("Memuatkan Rimbun...")} />
              }
            >
              {content}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      ) : (
        content
      )}
      <DeviceChrome />
      <SwUpdateBanner />
    </I18nProvider>
  );
}

function RouteScroll({
  routeKey,
  positions,
  children,
}: {
  routeKey: string;
  positions: { current: Record<string, number> };
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    window.scrollTo({ top: positions.current[routeKey] ?? 0, behavior: "auto" });
  }, [routeKey, positions]);
  return <>{children}</>;
}

const ROUTE_NAMES = new Set([
  "home",
  "ledgers",
  "projection",
  "zakat",
  "ledger",
  "record-new",
  "record-edit",
  "ledger-new",
  "ledger-edit",
  "family",
  "family-form",
  "settings",
  "zakat-settings",
]);

/** Restore the in-app route after a reload using the History API state. */
function initialRouteStack(userId: string): Route[] {
  const saved = window.history.state?.rimbunStack;
  if (
    window.history.state?.rimbunUser === userId &&
    Array.isArray(saved) &&
    saved.length > 0 &&
    saved.every(
      (item: unknown) =>
        item !== null &&
        typeof item === "object" &&
        typeof (item as { name?: unknown }).name === "string" &&
        ROUTE_NAMES.has((item as { name: string }).name),
    )
  ) {
    return saved as Route[];
  }
  return [{ name: "home" }];
}

function Workspace({
  user,
  theme,
  language,
  toggleTheme,
  applyTheme,
  applyLanguage,
  logout,
}: {
  user: AuthUser;
  theme: Theme;
  language: Lang;
  toggleTheme: () => void;
  applyTheme: (theme: Theme) => void;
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
  const [stack, setStack] = useState<Route[]>(() => initialRouteStack(user.id));
  const [scope, setScopeState] = useState(() => {
    try {
      return localStorage.getItem(scopeStorageKey(user.id)) || "ALL_OWNED";
    } catch {
      return "ALL_OWNED";
    }
  });
  const setScope = useCallback(
    (next: string) => {
      setScopeState(next);
      try {
        localStorage.setItem(scopeStorageKey(user.id), next);
      } catch {
        // Storage can be unavailable in private browsing; the in-memory scope still works.
      }
    },
    [user.id],
  );
  const [toastMessage, setToastMessage] = useState("");
  const toastTimer = useRef<number | undefined>(undefined);
  const stackRef = useRef<Route[]>(stack);
  stackRef.current = stack;
  const scrollPositionsRef = useRef<Record<string, number>>({});
  const routeKeyRef = useRef("");
  const swipeDragRef = useRef<HTMLDivElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const [previewTab, setPreviewTab] = useState<Tab | null>(null);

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
    if (settingsRes.settings.theme === "dark" || settingsRes.settings.theme === "light") {
      applyTheme(settingsRes.settings.theme);
    }
  }, [applyLanguage, applyTheme]);

  useEffect(() => {
    void loadData()
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, [loadData]);

  // Warm secondary screens right after the first screen paints; opening one then feels instant.
  useEffect(() => {
    if (!loaded) return;
    const timeoutId = window.setTimeout(prefetchSecondaryScreens, 120);
    return () => window.clearTimeout(timeoutId);
  }, [loaded]);

  // Remember the scroll offset of each route so Back and tab switches restore it.
  useEffect(() => {
    const saveScroll = () => {
      if (document.body.style.overflow === "hidden") return;
      scrollPositionsRef.current[routeKeyRef.current] = window.scrollY;
    };
    window.addEventListener("scroll", saveScroll, { passive: true });
    return () => window.removeEventListener("scroll", saveScroll);
  }, []);

  // Refresh shared balances/shares when the app returns to the foreground.
  useEffect(() => {
    let last = Date.now();
    const refreshOnWake = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - last < 10_000) return;
      last = now;
      void loadData().catch(() => undefined);
    };
    window.addEventListener("focus", refreshOnWake);
    window.addEventListener("online", refreshOnWake);
    document.addEventListener("visibilitychange", refreshOnWake);
    return () => {
      window.removeEventListener("focus", refreshOnWake);
      window.removeEventListener("online", refreshOnWake);
      document.removeEventListener("visibilitychange", refreshOnWake);
    };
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
  const routeKey = JSON.stringify(route);
  routeKeyRef.current = routeKey;

  // Keep the internal route stack in sync with the browser history so the
  // platform back gesture/button (and Android hardware back) walk the same
  // hierarchy as the in-app back buttons.
  useEffect(() => {
    window.history.replaceState(
      { ...(window.history.state ?? {}), rimbunStack: stackRef.current, rimbunUser: user.id },
      "",
    );
    const onPopState = (event: PopStateEvent) => {
      const next = event.state?.rimbunStack;
      if (event.state?.rimbunUser === user.id && Array.isArray(next) && next.length > 0) {
        stackRef.current = next;
        setStack(next);
      } else {
        const home: Route[] = [{ name: "home" }];
        stackRef.current = home;
        setStack(home);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [user.id]);

  const navigate = useCallback((next: Route) => {
    const nextStack = [...stackRef.current, next];
    stackRef.current = nextStack;
    window.history.pushState({ rimbunStack: nextStack, rimbunUser: user.id }, "");
    setStack(nextStack);
  }, [user.id]);

  const back = useCallback(() => {
    if (stackRef.current.length <= 1) return;
    if (Array.isArray(window.history.state?.rimbunStack)) {
      window.history.back();
      return;
    }
    const nextStack = stackRef.current.slice(0, -1);
    stackRef.current = nextStack;
    setStack(nextStack);
  }, []);

  const selectTab = useCallback((tab: Tab) => {
    const current = stackRef.current[stackRef.current.length - 1];
    if (current?.name === tab && stackRef.current.length === 1) {
      // Tapping the active tab returns to the top, like native tab bars.
      scrollPositionsRef.current[routeKeyRef.current] = 0;
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
      return;
    }
    const nextStack: Route[] = [{ name: tab }];
    stackRef.current = nextStack;
    window.history.replaceState(
      { ...(window.history.state ?? {}), rimbunStack: nextStack, rimbunUser: user.id },
      "",
    );
    setStack(nextStack);
  }, [user.id]);

  const setLanguage = useCallback(
    async (next: Lang) => {
      const result = await api.updateSettings({ language: next });
      setSettings((previous) => ({ ...previous, ...result.settings }));
      applyLanguage(next);
    },
    [applyLanguage],
  );

  const allProfiles = useMemo(
    () => [...profiles, ...sharedProfiles],
    [profiles, sharedProfiles],
  );
  const activeScope = resolveActiveScope(scope, allProfiles);
  const visibleProfiles = useMemo(
    () => visibleProfilesForScope(activeScope, profiles, sharedProfiles),
    [activeScope, profiles, sharedProfiles],
  );
  const scopedZakat = useMemo(
    () => zakatForScope(zakat, activeScope),
    [zakat, activeScope],
  );

  const contextValue = useMemo<AppContextValue>(
    () => ({
      user,
      profiles,
      sharedProfiles,
      allProfiles,
      zakat: scopedZakat,
      activeScope,
      visibleProfiles,
      settings,
      theme,
      language,
      scope,
      setScope,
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
      allProfiles,
      scopedZakat,
      activeScope,
      visibleProfiles,
      settings,
      theme,
      language,
      scope,
      setScope,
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

  // Direction-aware slide when moving between main tabs (tap or swipe).
  const tabIndex = isTab ? TAB_ORDER.indexOf(route.name as Tab) : -1;
  const previousTabIndexRef = useRef(-1);
  const tabDirectionRef = useRef(0);
  if (tabIndex < 0) {
    tabDirectionRef.current = 0;
  } else if (previousTabIndexRef.current >= 0 && tabIndex !== previousTabIndexRef.current) {
    tabDirectionRef.current = tabIndex > previousTabIndexRef.current ? 1 : -1;
  } else if (previousTabIndexRef.current < 0) {
    tabDirectionRef.current = 0;
  }
  previousTabIndexRef.current = tabIndex;
  const tabDirection = tabDirectionRef.current;

  const swipe = useSwipeGestures({
    tab: isTab ? (route.name as Tab) : null,
    canGoBack: stack.length > 1,
    selectTab,
    back,
    dragRef: swipeDragRef,
    previewRef,
    setPreviewTab,
  });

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

  const renderTab = (tab: Tab) => {
    switch (tab) {
      case "home":
        return <HomeScreen />;
      case "ledgers":
        return <LejarScreen />;
      case "projection":
        return <ProjectionScreen />;
      case "zakat":
        return <ZakatScreen />;
    }
  };

  const renderRoute = () => {
    switch (route.name) {
      case "home":
      case "ledgers":
      case "projection":
      case "zakat":
        return renderTab(route.name);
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
        <div
          className={`app-view ${showNav ? "app-view--tab" : "app-view--tabless"}`}
          ref={swipe.ref}
          onPointerDown={swipe.onPointerDown}
          onPointerMove={swipe.onPointerMove}
          onPointerUp={swipe.onPointerUp}
          onPointerCancel={swipe.onPointerCancel}
        >
          {showTopBar && <TopBar />}
          <div
            className={`tab-preview${previewTab ? " tab-preview--active" : ""}`}
            ref={previewRef}
            aria-hidden="true"
          >
            {previewTab && showTopBar && (
              <div className="tab-preview__screen">{renderTab(previewTab)}</div>
            )}
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={routeKey}
              initial={
                tabDirection !== 0
                  ? { opacity: 0, x: tabDirection * 56 }
                  : { opacity: 0, y: 8 }
              }
              animate={{ opacity: 1, x: 0, y: 0 }}
              exit={{ opacity: 0, y: -4, transition: { duration: 0.08, ease: "easeIn" } }}
              transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <div className="route-swipe" ref={swipeDragRef}>
                <RouteScroll routeKey={routeKey} positions={scrollPositionsRef}>
                  <Suspense fallback={<ScreenSpinner />}>{renderRoute()}</Suspense>
                </RouteScroll>
              </div>
            </motion.div>
          </AnimatePresence>
          {showNav && <BottomNav />}
        </div>
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              key={toastMessage}
              className="toast"
              role="status"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              {toastMessage}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AppProvider>
  );
}
