import crypto from "crypto";
import { db } from "@/db";
import { rateLimitEntries } from "@/db/schema";
import { and, count, eq, gt, lt, min, sql } from "drizzle-orm";

interface MemoryBucket {
  timestamps: number[];
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __scentsAbadRateLimitMap?: Map<string, MemoryBucket>;
  __scentsAbadLastPrune?: number;
};

const memBuckets =
  globalForRateLimit.__scentsAbadRateLimitMap ?? new Map<string, MemoryBucket>();

if (process.env.NODE_ENV !== "production") {
  globalForRateLimit.__scentsAbadRateLimitMap = memBuckets;
}

/**
 * Never trust X-Forwarded-For/X-Real-IP from the public internet.
 * A trusted edge may set x-sa-client-ip plus an HMAC signature. Otherwise the
 * transport peer is unknown; account-level limits remain effective regardless.
 */
export function getClientIp(req: Request): string {
  const secret = process.env.TRUSTED_PROXY_SECRET;
  const ip = req.headers.get("x-sa-client-ip")?.trim().slice(0, 64) || "";
  const signature = req.headers.get("x-sa-client-ip-signature")?.trim() || "";

  if (secret && ip && /^[a-f0-9]{64}$/i.test(signature)) {
    const expected = crypto
      .createHmac("sha256", secret)
      .update(`client-ip:v1:${ip}`)
      .digest("hex");
    try {
      const a = Buffer.from(signature, "hex");
      const b = Buffer.from(expected, "hex");
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) return ip;
    } catch {
      // Untrusted header: fail closed below.
    }
  }
  return "unknown";
}

export function getRateLimitIpKey(req: Request): string {
  // When a trusted proxy has not been explicitly configured, use separate
  // unknown-IP buckets per endpoint; account/email-level lockout is independent.
  return getClientIp(req);
}

function peekMemoryBucket(
  key: string,
  limit: number,
  windowMs: number,
  message?: string
): { ok: true } | { ok: false; response: Response } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (memBuckets.get(key)?.timestamps ?? []).filter(
    (t) => t > cutoff
  );
  if (recent.length >= limit) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    return {
      ok: false,
      response: Response.json(
        {
          error:
            message ||
            `Too many requests. Please wait ${retryAfterSec} seconds and try again.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSec) },
        }
      ),
    };
  }
  return { ok: true };
}

function recordMemoryBucket(key: string, windowMs: number): void {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (memBuckets.get(key)?.timestamps ?? []).filter(
    (t) => t > cutoff
  );
  recent.push(now);
  memBuckets.set(key, { timestamps: recent });
}

async function maybePruneOldDbEntries(): Promise<void> {
  const now = Date.now();
  if (
    globalForRateLimit.__scentsAbadLastPrune &&
    now - globalForRateLimit.__scentsAbadLastPrune < 5 * 60 * 1000
  ) return;

  globalForRateLimit.__scentsAbadLastPrune = now;
  const twoHoursAgo = new Date(now - 2 * 60 * 60 * 1000);
  await db.delete(rateLimitEntries).where(lt(rateLimitEntries.createdAt, twoHoursAgo)).catch(() => {});
}

export async function peekRateLimitKey(
  bucketKey: string,
  limit: number,
  windowMs: number,
  message?: string
): Promise<{ ok: true } | { ok: false; response: Response }> {
  const now = Date.now();
  const cutoffDate = new Date(now - windowMs);
  try {
    const [row] = await db
      .select({ total: count(), oldest: min(rateLimitEntries.createdAt) })
      .from(rateLimitEntries)
      .where(and(eq(rateLimitEntries.bucketKey, bucketKey), gt(rateLimitEntries.createdAt, cutoffDate)));

    if (Number(row?.total ?? 0) >= limit) {
      const oldestMs = row?.oldest ? new Date(row.oldest).getTime() : now;
      const retryAfterSec = Math.max(1, Math.ceil((oldestMs + windowMs - now) / 1000));
      return {
        ok: false,
        response: Response.json(
          { error: message || `Too many attempts. Please wait ${retryAfterSec} seconds and try again.` },
          { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
        ),
      };
    }
    return { ok: true };
  } catch {
    return peekMemoryBucket(bucketKey, limit, windowMs, message);
  }
}

export async function recordRateLimitKey(bucketKey: string, windowMs: number): Promise<void> {
  recordMemoryBucket(bucketKey, windowMs);
  try {
    await db.insert(rateLimitEntries).values({ bucketKey });
    void maybePruneOldDbEntries();
  } catch {
    // In-memory limits remain a safe per-instance fallback during DB outages.
  }
}

export async function clearRateLimitKey(bucketKey: string): Promise<void> {
  memBuckets.delete(bucketKey);
  try { await db.delete(rateLimitEntries).where(eq(rateLimitEntries.bucketKey, bucketKey)); } catch { /* best effort */ }
}

export async function peekRateLimit(
  req: Request, scope: string, limit: number, windowMs: number, message?: string
): Promise<{ ok: true } | { ok: false; response: Response }> {
  return peekRateLimitKey(`${scope}:${getRateLimitIpKey(req)}`, limit, windowMs, message);
}

export async function recordRateLimitFailure(req: Request, scope: string, windowMs: number): Promise<void> {
  await recordRateLimitKey(`${scope}:${getRateLimitIpKey(req)}`, windowMs);
}

export async function clearRateLimitScope(req: Request, scope: string): Promise<void> {
  await clearRateLimitKey(`${scope}:${getRateLimitIpKey(req)}`);
}

export async function checkRateLimitKey(
  bucketKey: string,
  limit: number,
  windowMs: number,
  message?: string
): Promise<{ ok: true } | { ok: false; response: Response }> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowMs);
  try {
    return await db.transaction(async (tx) => {
      // A transaction-scoped lock makes read-count-insert atomic across all app instances.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${bucketKey}))`);
      const [row] = await tx
        .select({ total: count(), oldest: min(rateLimitEntries.createdAt) })
        .from(rateLimitEntries)
        .where(
          and(
            eq(rateLimitEntries.bucketKey, bucketKey),
            gt(rateLimitEntries.createdAt, cutoff)
          )
        );
      if (Number(row?.total ?? 0) >= limit) {
        const first = row?.oldest ? new Date(row.oldest).getTime() : now.getTime();
        const wait = Math.max(1, Math.ceil((first + windowMs - now.getTime()) / 1000));
        return {
          ok: false as const,
          response: Response.json(
            { error: message || `Too many requests. Please wait ${wait} seconds and try again.` },
            { status: 429, headers: { "Retry-After": String(wait) } }
          ),
        };
      }
      await tx.insert(rateLimitEntries).values({ bucketKey });
      return { ok: true as const };
    });
  } catch {
    const memory = peekMemoryBucket(bucketKey, limit, windowMs, message);
    if (!memory.ok) return memory;
    recordMemoryBucket(bucketKey, windowMs);
    return { ok: true };
  }
}

export async function checkRateLimit(
  req: Request, scope: string, limit: number, windowMs: number, message?: string
): Promise<{ ok: true } | { ok: false; response: Response }> {
  const key = `${scope}:${getRateLimitIpKey(req)}`;
  return checkRateLimitKey(key, limit, windowMs, message);
}

/**
 * Use IP-based throttling only when a trusted proxy has authenticated the
 * address. When attribution is unavailable, callers must use account-scoped
 * buckets instead of accidentally rate-limiting every visitor together.
 */
export async function checkClientIpRateLimit(
  req: Request,
  scope: string,
  limit: number,
  windowMs: number,
  message?: string
): Promise<{ ok: true } | { ok: false; response: Response }> {
  if (getRateLimitIpKey(req) === "unknown") return { ok: true };
  return checkRateLimit(req, scope, limit, windowMs, message);
}
