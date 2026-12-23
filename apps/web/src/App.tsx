import { useCallback, useEffect, useState } from "react";
import {
  IconBook2,
  IconHome,
  IconMoon,
  IconPlant2,
  IconPlus,
  IconSettings,
  IconSun,
  IconTrendingUp,
} from "@tabler/icons-react";
import { api } from "./lib/api";
import type { AuthUser, ProfileData } from "./lib/types";
import { AcceptInvitePage, LoginPage, SetupPage } from "./pages/AuthPages";
import { HomePage } from "./pages/HomePage";
import { LedgersPage } from "./pages/LedgersPage";
import { ProjectionPage } from "./pages/ProjectionPage";
import { ZakatSettingsPage } from "./pages/ZakatSettingsPage";
import { ReceiptModal } from "./components/ReceiptModal";
import { UpdateBanner } from "./components/UpdateBanner";
import { Sheet } from "./components/ui";

type Theme = "dark" | "light";
type Tab = "home" | "ledgers" | "projection" | "settings";

const NAV_ITEMS: { id: Exclude<Tab, never>; label: string; icon: typeof IconHome }[] = [
  { id: "home", label: "Ringkasan", icon: IconHome },
  { id: "ledgers", label: "Lejar", icon: IconBook2 },
  { id: "projection", label: "Unjuran", icon: IconTrendingUp },
  { id: "settings", label: "Zakat", icon: IconSettings },
];

export function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("rimbun-theme");
    return saved === "light" ? "light" : "dark";
  });

  const [booting, setBooting] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);

  const [tab, setTab] = useState<Tab>("home");
  const [selectedLedgerId, setSelectedLedgerId] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const [profiles, setProfiles] = useState<ProfileData[]>([]);
  const [sharedProfiles, setSharedProfiles] = useState<ProfileData[]>([]);
  const [zakatPayableRm, setZakatPayableRm] = useState(0);

  const inviteMatch = window.location.pathname.match(/^\/invite\/([^/]+)$/);
  const inviteToken = inviteMatch ? decodeURIComponent(inviteMatch[1]) : null;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("rimbun-theme", theme);
    const color = theme === "dark" ? "#1E2329" : "#FFFFFF";
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute("content", color);
    });
  }, [theme]);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [profilesRes, zakatRes, settingsRes] = await Promise.all([
        api.getProfiles(),
        api.getZakatSummary(),
        api.getSettings(),
      ]);
      setProfiles(profilesRes.profiles);
      setSharedProfiles(profilesRes.sharedProfiles);
      setZakatPayableRm(zakatRes.summary.totalZakatPayableRm);
      if (settingsRes.settings.theme) {
        setTheme(settingsRes.settings.theme);
      }
    } catch {
      // Ignore transient refresh failures.
    }
  }, []);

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

  useEffect(() => {
    if (user) {
      void loadWorkspaceData();
    }
  }, [user, loadWorkspaceData]);

  const handleToggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (user) {
      void api.updateSettings({ theme: next }).catch(() => undefined);
    }
  };

  const handleLogout = async () => {
    await api.logout().catch(() => undefined);
    setUser(null);
    setProfiles([]);
    setSharedProfiles([]);
    setSelectedLedgerId(null);
    setTab("home");
  };

  const handleAuthSuccess = (nextUser: AuthUser) => {
    setNeedsSetup(false);
    setUser(nextUser);
    if (window.location.pathname !== "/") {
      window.history.replaceState({}, "", "/");
    }
  };

  const selectTab = (next: Tab) => {
    if (next !== "ledgers") setSelectedLedgerId(null);
    setTab(next);
  };

  if (booting) {
    return (
      <div
        className="flex min-h-[100dvh] items-center justify-center text-sm"
        style={{ color: "var(--text-secondary)" }}
      >
        Memuatkan Rimbun...
      </div>
    );
  }

  if (inviteToken && !user) {
    return (
      <>
        <AcceptInvitePage token={inviteToken} onSuccess={handleAuthSuccess} />
        <UpdateBanner />
      </>
    );
  }

  if (needsSetup) {
    return (
      <>
        <SetupPage onComplete={handleAuthSuccess} />
        <UpdateBanner />
      </>
    );
  }

  if (!user) {
    return (
      <>
        <LoginPage onSuccess={handleAuthSuccess} />
        <UpdateBanner />
      </>
    );
  }

  return (
    <div className="min-h-[100dvh]">
      <header
        className="safe-top sticky top-0 z-20 border-b"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-hairline)",
        }}
      >
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-1.5">
          <button
            type="button"
            onClick={() => selectTab("home")}
            className="flex min-h-[44px] items-center gap-2.5"
            aria-label="Rimbun — ke Ringkasan"
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ backgroundColor: "var(--accent-primary)", color: "var(--accent-contrast)" }}
              aria-hidden="true"
            >
              <IconPlant2 size={20} stroke={2} />
            </span>
            <span className="text-base font-semibold tracking-tight">Rimbun</span>
          </button>

          <button
            type="button"
            onClick={handleToggleTheme}
            className="icon-btn icon-btn-bordered"
            aria-label={theme === "dark" ? "Tukar ke mod cerah" : "Tukar ke mod gelap"}
          >
            {theme === "dark" ? (
              <IconSun size={20} stroke={1.8} />
            ) : (
              <IconMoon size={20} stroke={1.8} />
            )}
          </button>
        </div>
      </header>

      {user.mustChangePassword && (
        <ChangePasswordPrompt
          onChanged={() => setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : null))}
        />
      )}

      {tab === "home" && (
        <HomePage
          profiles={profiles}
          sharedProfiles={sharedProfiles}
          zakatPayableRm={zakatPayableRm}
          onOpenLedger={(id) => {
            setSelectedLedgerId(id);
            setTab("ledgers");
          }}
          onNavigate={(nextTab) => {
            setSelectedLedgerId(null);
            setTab(nextTab);
          }}
          onOpenReceipt={() => setReceiptOpen(true)}
        />
      )}

      {tab === "ledgers" && (
        <LedgersPage
          profiles={profiles}
          sharedProfiles={sharedProfiles}
          selectedLedgerId={selectedLedgerId}
          onSelectLedger={setSelectedLedgerId}
          onRefresh={() => void loadWorkspaceData()}
        />
      )}

      {tab === "projection" && (
        <ProjectionPage profiles={profiles} sharedProfiles={sharedProfiles} />
      )}

      {tab === "settings" && (
        <ZakatSettingsPage
          user={user}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          profiles={profiles}
          onRefresh={() => void loadWorkspaceData()}
          onLogout={() => void handleLogout()}
        />
      )}

      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-0 z-30 border-t"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-hairline)",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        <div className="mx-auto grid max-w-4xl grid-cols-5 items-stretch">
          {NAV_ITEMS.slice(0, 2).map((item) => (
            <NavButton
              key={item.id}
              item={item}
              active={tab === item.id}
              onClick={() => selectTab(item.id)}
            />
          ))}

          <div className="flex items-start justify-center">
            <button
              type="button"
              onClick={() => setReceiptOpen(true)}
              aria-label="Muat naik resit"
              className="-mt-5 flex flex-col items-center gap-1"
            >
              <span
                className="flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg transition-transform active:scale-95"
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--accent-contrast)",
                }}
              >
                <IconPlus size={24} stroke={2.2} />
              </span>
              <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                Resit
              </span>
            </button>
          </div>

          {NAV_ITEMS.slice(2).map((item) => (
            <NavButton
              key={item.id}
              item={item}
              active={tab === item.id}
              onClick={() => selectTab(item.id)}
            />
          ))}
        </div>
      </nav>

      <ReceiptModal
        open={receiptOpen}
        profiles={profiles}
        onClose={() => setReceiptOpen(false)}
        onSaved={() => void loadWorkspaceData()}
      />

      <UpdateBanner />
    </div>
  );
}

function NavButton({
  item,
  active,
  onClick,
}: {
  item: (typeof NAV_ITEMS)[number];
  active: boolean;
  onClick: () => void;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors active:opacity-70"
      style={{ color: active ? "var(--accent-text)" : "var(--text-secondary)" }}
    >
      <Icon size={22} stroke={active ? 2 : 1.7} />
      <span>{item.label}</span>
    </button>
  );
}

function ChangePasswordPrompt({ onChanged }: { onChanged: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.changePassword({ currentPassword, newPassword });
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menukar kata laluan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open title="Wajib Tukar Kata Laluan">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 pt-1">
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
          Anda log masuk menggunakan kata laluan sementara. Sila tetapkan kata laluan baharu.
        </p>
        <input
          type="password"
          required
          autoComplete="current-password"
          placeholder="Kata laluan sementara"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="field"
        />
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="Kata laluan baharu (min. 8 aksara)"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="field"
        />
        {error && (
          <p className="text-xs" style={{ color: "var(--semantic-negative)" }}>
            {error}
          </p>
        )}
        <button type="submit" disabled={saving} className="btn btn-primary mt-1 w-full">
          {saving ? "Menyimpan..." : "Simpan Kata Laluan Baharu"}
        </button>
      </form>
    </Sheet>
  );
}
