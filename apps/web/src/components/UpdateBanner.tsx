import { useEffect, useState } from "react";
import { IconRefresh } from "@tabler/icons-react";

/**
 * Registers /sw.js and shows a non-intrusive update banner when a new SW
 * enters the "waiting" state. Strictly NO silent reload: page only reloads
 * after the user explicitly clicks "Kemas Kini Sekarang".
 */
export function UpdateBanner() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || import.meta.env.DEV) {
      return;
    }

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(reg.waiting);
        }
        reg.addEventListener("updatefound", () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
              setWaitingWorker(newWorker);
            }
          });
        });
      })
      .catch(() => undefined);

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  if (!waitingWorker) return null;

  const handleUpdate = () => {
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  };

  return (
    <div
      role="status"
      className="fixed inset-x-3 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-lg"
      style={{
        bottom: "calc(5.75rem + env(safe-area-inset-bottom, 0px))",
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--accent-primary)",
      }}
    >
      <p className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
        Versi baharu Rimbun tersedia. Kemas kini sekarang?
      </p>
      <button
        type="button"
        onClick={handleUpdate}
        className="btn btn-primary min-h-[38px] shrink-0 px-3 text-xs"
      >
        <IconRefresh size={15} stroke={2} aria-hidden="true" />
        Kemas Kini
      </button>
    </div>
  );
}
