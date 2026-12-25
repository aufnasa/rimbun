import { createContext, useContext } from "react";
import type {
  AuthUser,
  LedgerTransactionRow,
  ProfileData,
  UserSettings,
  ZakatSummaryResponse,
} from "../lib/types";
import type { Lang } from "./i18n";

export type Tab = "home" | "ledgers" | "projection" | "zakat";

export type Route =
  | { name: "home" }
  | { name: "ledgers" }
  | { name: "projection" }
  | { name: "zakat" }
  | { name: "ledger"; ledgerId: string }
  | { name: "record-new"; ledgerId?: string; startScan?: boolean }
  | {
      name: "record-edit";
      ledgerId: string;
      txn: LedgerTransactionRow;
      ledgerLabel: string;
      txnDateLabel: string;
    }
  | { name: "ledger-new"; profileId?: string }
  | { name: "ledger-edit"; ledgerId: string }
  | { name: "family" }
  | {
      name: "family-form";
      mode: "new" | "edit";
      profileId?: string;
      accountId?: string;
    }
  | { name: "settings" }
  | { name: "zakat-settings" };

export type Theme = "dark" | "light";

export interface AppContextValue {
  user: AuthUser;
  profiles: ProfileData[];
  sharedProfiles: ProfileData[];
  allProfiles: ProfileData[];
  zakat: ZakatSummaryResponse | null;
  activeScope: string;
  visibleProfiles: ProfileData[];
  settings: UserSettings;
  theme: Theme;
  language: Lang;
  scope: string;
  setScope: (scope: string) => void;
  route: Route;
  navigate: (route: Route) => void;
  back: () => void;
  selectTab: (tab: Tab) => void;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  toggleTheme: () => void;
  setLanguage: (language: Lang) => Promise<void>;
  toast: (message: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider = AppContext.Provider;

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) {
    throw new Error("useApp must be used inside the Rimbun app provider.");
  }
  return value;
}
