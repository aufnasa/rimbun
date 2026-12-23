const LOGIN_MAX_ATTEMPTS = 10;
const LOGIN_WINDOW_SECONDS = 15 * 60; // 15 minutes

export interface RateLimitStatus {
  allowed: boolean;
  attempts: number;
  remaining: number;
}

function makeKey(ip: string, email: string): string {
  return `ratelimit:login:${ip}:${email.toLowerCase()}`;
}

export async function checkLoginRateLimit(
  kv: KVNamespace,
  ip: string,
  email: string,
): Promise<RateLimitStatus> {
  const key = makeKey(ip, email);
  const raw = await kv.get(key);
  const attempts = raw ? Number(raw) : 0;
  const safeAttempts = Number.isFinite(attempts) ? attempts : 0;
  return {
    allowed: safeAttempts < LOGIN_MAX_ATTEMPTS,
    attempts: safeAttempts,
    remaining: Math.max(0, LOGIN_MAX_ATTEMPTS - safeAttempts),
  };
}

export async function recordFailedLogin(
  kv: KVNamespace,
  ip: string,
  email: string,
): Promise<void> {
  const key = makeKey(ip, email);
  const raw = await kv.get(key);
  const attempts = (raw ? Number(raw) : 0) + 1;
  await kv.put(key, String(attempts), { expirationTtl: LOGIN_WINDOW_SECONDS });
}

export async function clearLoginRateLimit(
  kv: KVNamespace,
  ip: string,
  email: string,
): Promise<void> {
  await kv.delete(makeKey(ip, email));
}
