import { useEffect, useState } from "react";
import { IconRefresh } from "@tabler/icons-react";
import { useI18n } from "./i18n";

/**
 * Registers /sw.js and offers a manual refresh when a new worker is waiting.
 * Never reloads silently. Hidden in development where no worker is emitted.
 */
export function SwUpdateBanner() {
  const { t } = useI18n();
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          setWaiting(registration.waiting);
        }
        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              setWaiting(worker);
            }
          });
        });
      })
      .catch(() => undefined);
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  if (!waiting) return null;

  return (
    <div className="sw-banner" role="status">
      <span>{t("Versi baharu Rimbun tersedia. Kemas kini sekarang?")}</span>
      <button
        type="button"
        className="btn btn--gold btn--sm"
        onClick={() => waiting.postMessage({ type: "SKIP_WAITING" })}
      >
        <IconRefresh size={15} stroke={2} aria-hidden="true" />
        {t("Kemas kini")}
      </button>
    </div>
  );
}
