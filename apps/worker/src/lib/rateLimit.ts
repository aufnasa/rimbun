const LOGIN_MAX_ATTEMPTS = 10;
const RATE_WINDOW_SECONDS = 15 * 60; // 15 minutes

export interface RateLimitStatus {
  allowed: boolean;
  attempts: number;
  remaining: number;
}

function makeKey(ip: string, email: string): string {
  return `ratelimit:login:${ip}:${email.toLowerCase()}`;
}

export async function checkRateLimit(
  kv: KVNamespace,
  key: string,
  maxAttempts: number,
): Promise<RateLimitStatus> {
  const raw = await kv.get(key);
  const attempts = raw ? Number(raw) : 0;
  const safeAttempts = Number.isFinite(attempts) ? attempts : 0;
  return {
    allowed: safeAttempts < maxAttempts,
    attempts: safeAttempts,
    remaining: Math.max(0, maxAttempts - safeAttempts),
  };
}

export async function recordRateLimitHit(kv: KVNamespace, key: string): Promise<void> {
  const raw = await kv.get(key);
  const attempts = (raw ? Number(raw) : 0) + 1;
  await kv.put(key, String(attempts), { expirationTtl: RATE_WINDOW_SECONDS });
}

export async function clearRateLimit(kv: KVNamespace, key: string): Promise<void> {
  await kv.delete(key);
}

export async function checkLoginRateLimit(
  kv: KVNamespace,
  ip: string,
  email: string,
): Promise<RateLimitStatus> {
  return checkRateLimit(kv, makeKey(ip, email), LOGIN_MAX_ATTEMPTS);
}

export async function recordFailedLogin(
  kv: KVNamespace,
  ip: string,
  email: string,
): Promise<void> {
  await recordRateLimitHit(kv, makeKey(ip, email));
}

export async function clearLoginRateLimit(
  kv: KVNamespace,
  ip: string,
  email: string,
): Promise<void> {
  await clearRateLimit(kv, makeKey(ip, email));
}
