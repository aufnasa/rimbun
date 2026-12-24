import { useEffect, useState } from "react";
import { IconPlant2 } from "@tabler/icons-react";
import { api } from "../lib/api";
import type { AuthUser } from "../lib/types";

const DISCLAIMER =
  "Rimbun ialah alat pengurusan kewangan peribadi bebas (self-hosted) dan tidak berafiliasi dengan ASNB atau PNB.";

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="safe-top safe-bottom flex min-h-[100dvh] flex-col items-center justify-center px-4 py-8">
      <div className="card w-full max-w-md p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: "var(--accent-primary)", color: "var(--accent-contrast)" }}
            aria-hidden="true"
          >
            <IconPlant2 size={26} stroke={2} />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              {subtitle}
            </p>
          </div>
        </div>
        <div className="mt-5">{children}</div>
        <p
          className="mt-5 border-t pt-4 text-[11px] leading-relaxed"
          style={{
            borderColor: "var(--border-hairline)",
            color: "var(--text-secondary)",
          }}
        >
          {DISCLAIMER}
        </p>
      </div>
    </div>
  );
}

export function SetupPage({ onComplete }: { onComplete: (user: AuthUser) => void }) {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await api.setupAdmin({ displayName, email, password });
      onComplete(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mencipta akaun pentadbir.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Persediaan Awal Rimbun"
      subtitle="Cipta akaun pentadbir pertama. Pendaftaran awam dikunci selepas langkah ini."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Nama Paparan
          </span>
          <input
            type="text"
            required
            autoComplete="name"
            placeholder="Cth. Ahmad"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="field"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Emel pentadbir
          </span>
          <input
            type="email"
            required
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            inputMode="email"
            placeholder="admin@domain.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Kata Laluan (min. 8 aksara)
          </span>
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="field"
          />
        </label>
        {error && (
          <p className="text-xs" style={{ color: "var(--semantic-negative)" }}>
            {error}
          </p>
        )}
        <button type="submit" disabled={loading} className="btn btn-primary mt-1 w-full">
          {loading ? "Menyediakan..." : "Cipta Akaun Pentadbir"}
        </button>
      </form>
    </AuthShell>
  );
}

export function LoginPage({ onSuccess }: { onSuccess: (user: AuthUser) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await api.login({ email, password });
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Log masuk gagal.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Rimbun" subtitle="Log masuk ke papan pemuka dana harga tetap anda.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Emel
          </span>
          <input
            type="email"
            required
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Kata Laluan
          </span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="field"
          />
        </label>
        {error && (
          <p className="text-xs" style={{ color: "var(--semantic-negative)" }}>
            {error}
          </p>
        )}
        <button type="submit" disabled={loading} className="btn btn-primary mt-1 w-full">
          {loading ? "Mengesahkan..." : "Log Masuk"}
        </button>
      </form>
    </AuthShell>
  );
}

export function AcceptInvitePage({
  token,
  onSuccess,
}: {
  token: string;
  onSuccess: (user: AuthUser) => void;
}) {
  const [info, setInfo] = useState<{ email: string; displayName: string } | null>(null);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .getInvite(token)
      .then((res) => setInfo({ email: res.email, displayName: res.displayName }))
      .catch((err) => setError(err instanceof Error ? err.message : "Jemputan tidak sah."))
      .finally(() => setLoading(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await api.acceptInvite({ token, password });
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengaktifkan akaun.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="Terima Jemputan" subtitle="Tetapkan kata laluan untuk akaun Rimbun baharu anda.">
      {loading ? (
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Menyemak pautan jemputan...
        </p>
      ) : !info ? (
        <p className="text-sm" style={{ color: "var(--semantic-negative)" }}>
          {error || "Pautan jemputan tidak sah atau telah tamat tempoh."}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div
            className="rounded-xl border p-3 text-xs"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-hairline)",
            }}
          >
            <p className="font-medium">{info.displayName}</p>
            <p style={{ color: "var(--text-secondary)" }}>{info.email}</p>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Kata Laluan Baharu (min. 8 aksara)
            </span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field"
            />
          </label>
          {error && (
            <p className="text-xs" style={{ color: "var(--semantic-negative)" }}>
              {error}
            </p>
          )}
          <button type="submit" disabled={submitting} className="btn btn-primary w-full">
            {submitting ? "Mengaktifkan..." : "Aktifkan Akaun"}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
