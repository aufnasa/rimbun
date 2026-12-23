export type UserRole = "ADMIN" | "USER";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  mustChangePassword: boolean;
}

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  KV: KVNamespace;
  RECEIPTS_BUCKET: R2Bucket;
  AI: Ai;
  APP_VERSION: string;
  GITHUB_REPO: string;
  SESSION_SECRET?: string;
}

export interface AppVariables {
  user: AuthUser | null;
}

export type AppEnv = {
  Bindings: Env;
  Variables: AppVariables;
};
