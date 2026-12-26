import { NextResponse } from "next/server";

interface Entry {
  count: number;
  resetAt: number;
}

const g = globalThis as typeof globalThis & { __bashquestRate?: Map<string, Entry> };

function store(): Map<string, Entry> {
  if (!g.__bashquestRate) g.__bashquestRate = new Map();
  return g.__bashquestRate;
}

/** Fixed-window in-memory rate limiter. Good for one server process. */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: boolean; retryAfter: number } {
  const map = store();
  const now = Date.now();
  if (map.size > 5000) {
    for (const [k, v] of map) {
      if (v.resetAt < now) map.delete(k);
    }
  }
  const entry = map.get(key);
  if (!entry || entry.resetAt < now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }
  entry.count += 1;
  if (entry.count > limit) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { ok: true, retryAfter: 0 };
}

export function clientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}

export function tooMany(retryAfter: number) {
  return NextResponse.json(
    { error: `Too many attempts. Try again in ${retryAfter} seconds.` },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}
