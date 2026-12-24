import { useEffect, useState } from "react";
import {
  IconDownload,
  IconLogout,
  IconMoon,
  IconSend,
  IconSun,
  IconUserCheck,
  IconUserMinus,
  IconUserPlus,
} from "@tabler/icons-react";
import type { ZakatMethod } from "@rimbun/finance-core";
import { api } from "../lib/api";
import { formatRm } from "../lib/format";
import type {
  AdminUserRow,
  AuthUser,
  ProfileData,
  SystemVersionResponse,
  ZakatSummaryResponse,
} from "../lib/types";
import { ConfirmDialog, MoneyInput, Switch } from "../components/ui";

interface ZakatSettingsPageProps {
  user: AuthUser;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  profiles: ProfileData[];
  onRefresh: () => void;
  onLogout: () => void;
}

export function ZakatSettingsPage({
  user,
  theme,
  onToggleTheme,
  profiles,
  onRefresh,
  onLogout,
}: ZakatSettingsPageProps) {
  const [subTab, setSubTab] = useState<"zakat" | "family" | "system">("zakat");

  return (
    <main className="pb-nav mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 pt-4">
      <h2 className="text-lg font-semibold">Zakat &amp; Tetapan</h2>
      <div className="seg" role="tablist" aria-label="Bahagian tetapan">
        {[
          { id: "zakat", label: "Zakat Kelas A" },
          { id: "family", label: "Profil & Keluarga" },
          { id: "system", label: user.role === "ADMIN" ? "Admin & Sistem" : "Tetapan" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={subTab === t.id}
            onClick={() => setSubTab(t.id as "zakat" | "family" | "system")}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === "zakat" && <ZakatSection />}
      {subTab === "family" && <FamilySection profiles={profiles} onRefresh={onRefresh} />}
      {subTab === "system" && (
        <SystemSection user={user} theme={theme} onToggleTheme={onToggleTheme} onLogout={onLogout} />
      )}
    </main>
  );
}

function ZakatSection() {
  const [data, setData] = useState<ZakatSummaryResponse | null>(null);
  const [nisab, setNisab] = useState("38748");
  const [rate, setRate] = useState("2.5");
  const [method, setMethod] = useState<ZakatMethod>("HARTA");
  const [savedMsg, setSavedMsg] = useState("");

  const load = async () => {
    const res = await api.getZakatSummary();
    setData(res);
    setNisab(String(res.settings.nisabRm));
    setRate(String(res.settings.zakatRatePct));
    setMethod(res.settings.method);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.updateSettings({
      zakatNisabRm: Number(nisab),
      zakatRatePct: Number(rate),
      zakatMethod: method,
    });
    setSavedMsg("Tetapan zakat disimpan.");
    setTimeout(() => setSavedMsg(""), 2500);
    await load();
  };

  return (
    <div className="flex flex-col gap-4">
      {data && (
        <section className="card p-4 sm:p-5">
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Anggaran Zakat Tahunan (Kelas A Sahaja)
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums" style={{ color: "var(--accent-text)" }}>
            {formatRm(data.summary.totalZakatPayableRm)}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs tabular-nums">
            <div className="rounded-xl px-3 py-2.5" style={{ backgroundColor: "var(--bg-canvas)" }}>
              <p className="text-[10px]" style={{ color: "var(--text-secondary)" }}>Tunai (Kelas A)</p>
              <p className="mt-0.5 font-semibold">{formatRm(data.summary.cashZakatRm)}</p>
            </div>
            <div className="rounded-xl px-3 py-2.5" style={{ backgroundColor: "var(--bg-canvas)" }}>
              <p className="text-[10px]" style={{ color: "var(--text-secondary)" }}>ASBF (Hasil)</p>
              <p className="mt-0.5 font-semibold">{formatRm(data.summary.asbfZakatRm)}</p>
            </div>
            <div
              className="col-span-2 flex items-center justify-between rounded-xl px-3 py-2.5"
              style={{ backgroundColor: "var(--bg-canvas)" }}
            >
              <span style={{ color: "var(--text-secondary)" }}>Status Nisab</span>
              <strong
                style={{
                  color: data.summary.meetsNisab ? "var(--semantic-positive)" : "var(--text-secondary)",
                }}
              >
                {data.summary.meetsNisab ? "Cukup Nisab" : "Bawah Nisab"}
              </strong>
            </div>
          </div>
          {data.summary.excludedClassBCount > 0 && (
            <p className="mt-2 text-[11px]" style={{ color: "var(--text-secondary)" }}>
              {data.summary.excludedClassBCount} pegangan Kelas B dikecualikan (Zakat Dividen Ditolak Automatik).
            </p>
          )}
        </section>
      )}

      <form onSubmit={handleSave} className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>Nisab Negeri (RM)</span>
          <MoneyInput
            value={nisab}
            onChange={setNisab}
            className="field text-sm tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>Kadar (%)</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.001"
            min="0.1"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            className="field text-sm tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>Kaedah Tunai</span>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as ZakatMethod)}
            className="field text-sm"
          >
            <option value="HARTA">Simpanan / Harta</option>
            <option value="MUSTAGHALLAT">al-Mustaghallat (Dividen)</option>
          </select>
        </label>
        <div className="flex items-end">
          <button type="submit" className="btn btn-primary w-full">
            Simpan &amp; Kira
          </button>
        </div>
        {savedMsg && (
          <p className="text-xs sm:col-span-4" style={{ color: "var(--semantic-positive)" }}>
            {savedMsg}
          </p>
        )}
      </form>

      {data && data.items.length > 0 && (
        <section className="card overflow-hidden">
          <div
            className="border-b px-4 py-3 text-xs font-semibold"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            Senarai Pegangan
          </div>
          <div className="divide-y" style={{ borderColor: "var(--border-hairline)" }}>
            {data.items.map((item) => (
              <div key={`${item.kind}-${item.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <p className="font-medium">
                    {item.profileName} · {item.fundCode} {item.kind === "ASBF" ? "(ASBF)" : ""} · Kelas {item.zakatClass}
                  </p>
                  <p className="mt-0.5" style={{ color: "var(--text-secondary)" }}>
                    {item.excludedReason ??
                      `Baki/Nilai: ${formatRm(item.balanceRm, 0)} · Dividen: ${formatRm(item.estimatedDividendRm)}${
                        item.haulStartDate ? ` · Haul mula ${item.haulStartDate}` : " · Belum ada transaksi"
                      }`}
                  </p>
                </div>
                <span
                  className="shrink-0 rounded-md px-2 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    color:
                      item.zakatClass !== "A"
                        ? "var(--text-secondary)"
                        : item.haulCompleted
                          ? "var(--accent-text)"
                          : "var(--semantic-negative)",
                  }}
                >
                  {item.zakatClass !== "A"
                    ? "Dikecualikan"
                    : item.haulCompleted
                      ? "Kira Zakat"
                      : "Belum Cukup Haul"}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function FamilySection({ profiles, onRefresh }: { profiles: ProfileData[]; onRefresh: () => void }) {
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [shareEmails, setShareEmails] = useState<Record<string, string>>({});
  const [transferEmails, setTransferEmails] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [shareToRevoke, setShareToRevoke] = useState<
    { profileId: string; userId: string; label: string } | null
  >(null);

  const childProfiles = profiles.filter((p) => p.type === "CHILD");

  const handleCreateChild = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await api.createProfile({ name, birthDate: birthDate || null });
      setName("");
      setBirthDate("");
      setMsg("Sub-profil anak dicipta.");
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Gagal mencipta sub-profil.");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={handleCreateChild} className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
        <input
          type="text"
          required
          placeholder="Nama sub-profil anak"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="field text-sm"
          aria-label="Nama sub-profil anak"
        />
        <input
          type="date"
          value={birthDate}
          onChange={(e) => setBirthDate(e.target.value)}
          className="field text-sm tabular-nums"
          aria-label="Tarikh lahir"
        />
        <button type="submit" className="btn btn-primary">
          <IconUserPlus size={18} stroke={1.9} aria-hidden="true" />
          Tambah Sub-Profil
        </button>
      </form>

      {msg && <p className="text-xs" style={{ color: "var(--semantic-positive)" }}>{msg}</p>}
      {err && <p className="text-xs" style={{ color: "var(--semantic-negative)" }}>{err}</p>}

      {childProfiles.map((cp) => (
        <section key={cp.id} className="card p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h4 className="truncate text-sm font-semibold">{cp.name}</h4>
              <p className="text-xs tabular-nums" style={{ color: "var(--text-secondary)" }}>
                Baki: {formatRm(cp.totalCashBalanceRm)} · {cp.ledgers.length} lejar
              </p>
            </div>
          </div>

          {/* VIEW_ONLY Shares */}
          <div className="mt-3 border-t pt-3" style={{ borderColor: "var(--border-hairline)" }}>
            <p className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
              Perkongsian Lihat Sahaja
            </p>
            <div className="mt-2 flex gap-2">
              <input
                type="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="Emel pasangan / keluarga"
                value={shareEmails[cp.id] ?? ""}
                onChange={(e) => setShareEmails((prev) => ({ ...prev, [cp.id]: e.target.value }))}
                className="field min-w-0 flex-1 text-sm"
                aria-label={`Emel untuk kongsi ${cp.name}`}
              />
              <button
                type="button"
                onClick={async () => {
                  setErr("");
                  try {
                    await api.shareProfile(cp.id, shareEmails[cp.id] ?? "");
                    setShareEmails((prev) => ({ ...prev, [cp.id]: "" }));
                    setMsg("Akses lihat sahaja diberikan.");
                    onRefresh();
                  } catch (error) {
                    setErr(error instanceof Error ? error.message : "Gagal berkongsi.");
                  }
                }}
                className="icon-btn icon-btn-bordered"
                aria-label={`Kongsi profil ${cp.name}`}
              >
                <IconSend size={18} stroke={1.8} />
              </button>
            </div>
            {cp.shares.map((s) => (
              <div key={s.userId} className="mt-2 flex items-center justify-between gap-2 text-xs">
                <span className="min-w-0 truncate">
                  {s.displayName} ({s.email})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setShareToRevoke({
                      profileId: cp.id,
                      userId: s.userId,
                      label: `${s.displayName} (${s.email})`,
                    })
                  }
                  className="icon-btn icon-btn-danger h-10 w-10"
                  aria-label={`Batal akses ${s.displayName}`}
                >
                  <IconUserMinus size={18} stroke={1.8} />
                </button>
              </div>
            ))}
          </div>

          {/* Transfer ownership */}
          <div className="mt-3 border-t pt-3" style={{ borderColor: "var(--border-hairline)" }}>
            <p className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
              Serah Sub-Profil (Menjadi Akaun Utama)
            </p>
            <div className="mt-2 flex gap-2">
              <input
                type="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="Emel akaun anak dewasa"
                value={transferEmails[cp.id] ?? ""}
                onChange={(e) => setTransferEmails((prev) => ({ ...prev, [cp.id]: e.target.value }))}
                className="field min-w-0 flex-1 text-sm"
                aria-label={`Emel untuk serah ${cp.name}`}
              />
              <button
                type="button"
                onClick={async () => {
                  const target = transferEmails[cp.id] ?? "";
                  if (!target || !confirm(`Serahkan "${cp.name}" kepada ${target}? Tindakan ini kekal.`)) return;
                  setErr("");
                  try {
                    await api.transferProfile(cp.id, target);
                    setMsg("Sub-profil berjaya diserahkan.");
                    onRefresh();
                  } catch (error) {
                    setErr(error instanceof Error ? error.message : "Gagal menyerahkan sub-profil.");
                  }
                }}
                className="icon-btn icon-btn-bordered"
                style={{ color: "var(--semantic-negative)", borderColor: "color-mix(in srgb, var(--semantic-negative) 45%, transparent)" }}
                aria-label={`Serah profil ${cp.name}`}
              >
                <IconUserCheck size={18} stroke={1.8} />
              </button>
            </div>
          </div>
        </section>
      ))}

      <ConfirmDialog
        open={shareToRevoke !== null}
        title="Batal Perkongsian"
        message={
          shareToRevoke
            ? `Batal akses lihat sahaja untuk ${shareToRevoke.label}?`
            : ""
        }
        confirmLabel="Batal Perkongsian"
        onClose={() => setShareToRevoke(null)}
        onConfirm={async () => {
          if (!shareToRevoke) return;
          const target = shareToRevoke;
          setShareToRevoke(null);
          await api.revokeShare(target.profileId, target.userId);
          onRefresh();
        }}
      />
    </div>
  );
}

function roleLabel(role: string): string {
  return role === "ADMIN" ? "Pentadbir" : "Pengguna";
}

function SystemSection({
  user,
  theme,
  onToggleTheme,
  onLogout,
}: {
  user: AuthUser;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onLogout: () => void;
}) {
  const [version, setVersion] = useState<SystemVersionResponse | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newTempPass, setNewTempPass] = useState("");
  const [mode, setMode] = useState<"TEMP_PASSWORD" | "INVITE_LINK">("TEMP_PASSWORD");
  const [inviteUrl, setInviteUrl] = useState("");
  const [adminMsg, setAdminMsg] = useState("");

  useEffect(() => {
    api.getSystemVersion().then(setVersion).catch(() => undefined);
    if (user.role === "ADMIN") {
      api.adminListUsers().then((r) => setUsers(r.users)).catch(() => undefined);
    }
  }, [user.role]);

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminMsg("");
    setInviteUrl("");
    const res = await api.adminCreateUser({
      email: newEmail,
      displayName: newName,
      role: "USER",
      mode,
      temporaryPassword: mode === "TEMP_PASSWORD" ? newTempPass : undefined,
    });
    if (res.mode === "INVITE_LINK" && res.invitePath) {
      setInviteUrl(`${window.location.origin}${res.invitePath}`);
    } else {
      setAdminMsg("Pengguna baharu berjaya dicipta.");
    }
    setNewEmail("");
    setNewName("");
    setNewTempPass("");
    const refreshed = await api.adminListUsers();
    setUsers(refreshed.users);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Account & Theme */}
      <section className="card flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{user.displayName}</p>
            <p className="truncate text-xs" style={{ color: "var(--text-secondary)" }}>
              {user.email} · Peranan: {roleLabel(user.role)}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="icon-btn icon-btn-danger icon-btn-bordered"
            aria-label="Log keluar"
          >
            <IconLogout size={19} stroke={1.8} />
          </button>
        </div>
        <div
          className="flex items-center justify-between gap-3 border-t pt-2 text-sm"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <span className="inline-flex items-center gap-2">
            {theme === "dark" ? (
              <IconMoon size={18} stroke={1.8} aria-hidden="true" />
            ) : (
              <IconSun size={18} stroke={1.8} aria-hidden="true" />
            )}
            Mod gelap
          </span>
          <Switch checked={theme === "dark"} onChange={onToggleTheme} label="Mod gelap" />
        </div>
      </section>

      {/* Advisory Version Card */}
      {version && (
        <section className="card p-4 text-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">Versi Sistem Rimbun</p>
              <p style={{ color: "var(--text-secondary)" }}>
                Semasa: v{version.currentVersion} · Terkini: v{version.latestVersion}
              </p>
            </div>
            {version.updateAvailable ? (
              <a
                href={version.releaseUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary min-h-[38px] shrink-0 px-3 text-xs"
              >
                <IconDownload size={15} stroke={2} aria-hidden="true" />
                Kemas Kini
              </a>
            ) : (
              <span className="shrink-0" style={{ color: "var(--semantic-positive)" }}>
                Terkini
              </span>
            )}
          </div>
        </section>
      )}

      {/* Admin User Management */}
      {user.role === "ADMIN" && (
        <section className="card p-4">
          <h3 className="text-sm font-semibold">Pengurusan Pengguna</h3>
          <form onSubmit={handleAddUser} className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder="Nama paparan"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="field text-sm"
              aria-label="Nama paparan"
            />
            <input
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              required
              placeholder="Emel pengguna"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="field text-sm"
              aria-label="Emel pengguna"
            />
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "TEMP_PASSWORD" | "INVITE_LINK")}
              className="field text-sm"
              aria-label="Cara jemputan"
            >
              <option value="TEMP_PASSWORD">Kata Laluan Sementara</option>
              <option value="INVITE_LINK">Pautan Jemputan (24 jam)</option>
            </select>
            {mode === "TEMP_PASSWORD" && (
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Kata laluan sementara"
                value={newTempPass}
                onChange={(e) => setNewTempPass(e.target.value)}
                className="field text-sm"
                aria-label="Kata laluan sementara"
              />
            )}
            <button type="submit" className="btn btn-primary sm:col-span-2">
              <IconUserPlus size={18} stroke={1.9} aria-hidden="true" />
              Tambah Pengguna
            </button>
          </form>

          {adminMsg && (
            <p className="mt-2 text-xs" style={{ color: "var(--semantic-positive)" }}>
              {adminMsg}
            </p>
          )}
          {inviteUrl && (
            <div
              className="mt-2 rounded-lg border p-3 text-xs break-all"
              style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--accent-primary)" }}
            >
              Pautan jemputan (24 jam): <strong>{inviteUrl}</strong>
            </div>
          )}

          <div className="mt-4 divide-y border-t" style={{ borderColor: "var(--border-hairline)" }}>
            {users.map((u) => (
              <div key={u.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {u.displayName} · {roleLabel(u.role)}
                  </p>
                  <p className="truncate" style={{ color: "var(--text-secondary)" }}>
                    {u.email}
                  </p>
                </div>
                {u.id !== user.id && (
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className="text-[11px]"
                      style={{ color: u.isActive ? "var(--semantic-positive)" : "var(--text-secondary)" }}
                    >
                      {u.isActive ? "Aktif" : "Tidak aktif"}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.adminUpdateUser(u.id, { isActive: !u.isActive });
                        const refreshed = await api.adminListUsers();
                        setUsers(refreshed.users);
                      }}
                      className={`icon-btn h-10 w-10 ${u.isActive ? "icon-btn-danger" : ""}`}
                      style={u.isActive ? undefined : { color: "var(--semantic-positive)" }}
                      aria-label={u.isActive ? `Nyahaktif ${u.displayName}` : `Aktifkan ${u.displayName}`}
                    >
                      {u.isActive ? <IconUserMinus size={18} stroke={1.8} /> : <IconUserCheck size={18} stroke={1.8} />}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
