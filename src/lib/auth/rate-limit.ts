/**
 * Small in-memory limiter for password and pairing-code guesses.
 *
 * Each client gets its own budget. A global budget also applies, because
 * X-Forwarded-For can be forged when no reverse proxy sets it.
 */

interface Window {
  count: number;
  resetAt: number;
}

export interface RateLimiter {
  /** Records one failed attempt. */
  fail(key: string, now?: number): void;
  /** True when the client may try again. */
  allowed(key: string, now?: number): boolean;
  reset(): void;
}

export function createRateLimiter(options: {
  perClient: number;
  global: number;
  windowMs: number;
}): RateLimiter {
  const clients = new Map<string, Window>();
  let global: Window = { count: 0, resetAt: 0 };

  function current(window: Window | undefined, now: number): Window {
    if (!window || window.resetAt <= now) {
      return { count: 0, resetAt: now + options.windowMs };
    }
    return window;
  }

  return {
    fail(key, now = Date.now()) {
      const client = current(clients.get(key), now);
      client.count += 1;
      clients.set(key, client);
      global = current(global, now);
      global.count += 1;
      if (clients.size > 10_000) {
        for (const [k, w] of clients) if (w.resetAt <= now) clients.delete(k);
      }
    },
    allowed(key, now = Date.now()) {
      const client = current(clients.get(key), now);
      global = current(global, now);
      return client.count < options.perClient && global.count < options.global;
    },
    reset() {
      clients.clear();
      global = { count: 0, resetAt: 0 };
    },
  };
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "local";
}

/** Shared by /api/session and /api/pair. 10 failures per client, 50 overall, per 15 minutes. */
export const credentialLimiter = createRateLimiter({
  perClient: 10,
  global: 50,
  windowMs: 15 * 60 * 1000,
});
