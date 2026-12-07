import crypto from "crypto";
import { cookies, headers } from "next/headers";
import { db } from "@/db";
import { mfaAuthenticators, ownerSessions, ownerUsers } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";
import { hashPassword, needsPasswordRehash, randomOpaqueToken, safeEqualString, verifyPasswordConstantTime, verifyPassword } from "@/lib/passwords";
import {
  OWNER_CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  deriveCsrfToken,
  hashUserAgent,
  verifyCsrfTokenConstantTime,
  verifySameOrigin,
} from "@/lib/security";
import { and, desc, eq, gt, isNotNull, lt, ne } from "drizzle-orm";

export const SESSION_COOKIE_NAME = "sa_owner_session";
export const OWNER_MFA_CHALLENGE_COOKIE = "sa_owner_mfa_challenge";
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours absolute maximum
const IDLE_TTL_MS = 1000 * 60 * 30; // 30 minutes of inactivity

// Set only by deployment configuration. No sample or public/default administrator credential exists.
export const OWNER_BOOTSTRAP_TOKEN = process.env.OWNER_BOOTSTRAP_TOKEN || "";
export const OWNER_DEFAULT_EMAIL = process.env.OWNER_DEFAULT_EMAIL || "";

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function secureCookie(req?: Request): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  return req?.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
}

export async function createOwnerSession(
  userId: number,
  req?: Request,
  options: { mfaVerified?: boolean } = {}
): Promise<{ rawToken: string; csrfToken: string }> {
  const rawToken = randomOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = deriveCsrfToken(tokenHash);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  const rawUa = (req?.headers.get("user-agent") || "").slice(0, 300);

  await db.delete(ownerSessions).where(lt(ownerSessions.expiresAt, now)).catch(() => {});
  await db.insert(ownerSessions).values({
    tokenHash,
    userId,
    ipAddress: req ? getClientIp(req) : "unknown",
    userAgent: rawUa,
    uaHash: hashUserAgent(rawUa),
    lastSeenAt: now,
    mfaVerifiedAt: options.mfaVerified ? now : null,
    expiresAt,
  });

  const jar = await cookies();
  const secure = secureCookie(req);
  jar.set(SESSION_COOKIE_NAME, rawToken, { httpOnly: true, sameSite: "strict", secure, path: "/", expires: expiresAt });
  jar.set(OWNER_CSRF_COOKIE_NAME, csrfToken, { httpOnly: false, sameSite: "strict", secure, path: "/", expires: expiresAt });
  return { rawToken, csrfToken };
}

export async function setOwnerMfaChallenge(req: Request, ownerId: number): Promise<void> {
  const raw = randomOpaqueToken(32);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);
  const ua = req.headers.get("user-agent") || "";
  await db.insert((await import("@/db/schema")).authChallenges).values({
    ownerUserId: ownerId,
    userId: null,
    tokenHash: hashSessionToken(raw),
    type: "owner_mfa_login",
    ipAddress: getClientIp(req),
    uaHash: hashUserAgent(ua),
    attempts: 0,
    expiresAt,
  });
  const jar = await cookies();
  jar.set(OWNER_MFA_CHALLENGE_COOKIE, raw, {
    httpOnly: true,
    sameSite: "strict",
    secure: secureCookie(req),
    path: "/api/auth/mfa",
    expires: expiresAt,
  });
}

export async function clearOwnerMfaChallenge(): Promise<void> {
  const jar = await cookies();
  jar.set(OWNER_MFA_CHALLENGE_COOKIE, "", {
    httpOnly: true,
    sameSite: "strict",
    path: "/api/auth/mfa",
    maxAge: 0,
  });
}

export async function destroyOwnerSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE_NAME)?.value;
  if (token) await db.delete(ownerSessions).where(eq(ownerSessions.tokenHash, hashSessionToken(token)));
  jar.set(SESSION_COOKIE_NAME, "", { httpOnly: true, sameSite: "strict", path: "/", maxAge: 0 });
  jar.set(OWNER_CSRF_COOKIE_NAME, "", { httpOnly: false, sameSite: "strict", path: "/", maxAge: 0 });
  await clearOwnerMfaChallenge();
}

export async function revokeOtherOwnerSessions(userId: number, keepTokenHash?: string): Promise<void> {
  if (keepTokenHash) {
    await db.delete(ownerSessions).where(and(eq(ownerSessions.userId, userId), ne(ownerSessions.tokenHash, keepTokenHash)));
  } else {
    await db.delete(ownerSessions).where(eq(ownerSessions.userId, userId));
  }
}

export interface SessionOwner {
  id: number;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  isVerified: boolean;
  mfaRequired: boolean;
  mfaEnabled: boolean;
}

interface InternalResolvedSession {
  owner: SessionOwner;
  sessionId: number;
  tokenHash: string;
  csrfToken: string;
  mfaVerifiedAt: Date | null;
}

async function resolveSessionInternal(allowPendingMfa = false): Promise<InternalResolvedSession | null> {
  try {
    const jar = await cookies();
    const rawToken = jar.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken || rawToken.length < 32 || rawToken.length > 128) return null;

    const tokenHash = hashSessionToken(rawToken);
    const now = new Date();
    const idleCutoff = new Date(now.getTime() - IDLE_TTL_MS);
    const [row] = await db.select({
      sessionId: ownerSessions.id,
      uaHash: ownerSessions.uaHash,
      mfaVerifiedAt: ownerSessions.mfaVerifiedAt,
      id: ownerUsers.id,
      email: ownerUsers.email,
      name: ownerUsers.name,
      role: ownerUsers.role,
      isActive: ownerUsers.isActive,
      isVerified: ownerUsers.isVerified,
      mfaRequired: ownerUsers.mfaRequired,
      mfaEnabledAt: mfaAuthenticators.enabledAt,
      mfaPending: mfaAuthenticators.pending,
    }).from(ownerSessions)
      .innerJoin(ownerUsers, eq(ownerSessions.userId, ownerUsers.id))
      .leftJoin(mfaAuthenticators, eq(mfaAuthenticators.ownerUserId, ownerUsers.id))
      .where(and(
        eq(ownerSessions.tokenHash, tokenHash),
        gt(ownerSessions.expiresAt, now),
        gt(ownerSessions.lastSeenAt, idleCutoff),
        eq(ownerUsers.isActive, true),
        eq(ownerUsers.isVerified, true)
      ))
      .limit(1);

    if (!row) return null;
    const hdr = await headers();
    const ua = hdr.get("user-agent") || "";
    if (row.uaHash && hashUserAgent(ua) !== row.uaHash) return null;

    const mfaEnabled = Boolean(row.mfaEnabledAt && !row.mfaPending);
    if (row.mfaRequired && !mfaEnabled && !allowPendingMfa) return null;

    // Refresh the idle timeout without extending the absolute session expiry.
    await db.update(ownerSessions).set({ lastSeenAt: now }).where(eq(ownerSessions.id, row.sessionId)).catch(() => {});

    return {
      owner: {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        isActive: row.isActive,
        isVerified: row.isVerified,
        mfaRequired: row.mfaRequired,
        mfaEnabled,
      },
      sessionId: row.sessionId,
      tokenHash,
      csrfToken: deriveCsrfToken(tokenHash),
      mfaVerifiedAt: row.mfaVerifiedAt,
    };
  } catch { return null; }
}

export async function getOwnerSession(): Promise<SessionOwner | null> {
  const session = await resolveSessionInternal(true);
  return session?.owner ?? null;
}

export async function getOwnerSessionWithCsrf(): Promise<{ owner: SessionOwner | null; csrfToken: string | null; tokenHash: string | null }> {
  const session = await resolveSessionInternal(true);
  return session ? { owner: session.owner, csrfToken: session.csrfToken, tokenHash: session.tokenHash } : { owner: null, csrfToken: null, tokenHash: null };
}

export async function requireOwnerSession(options: { allowPendingMfa?: boolean } = {}): Promise<
  { ok: true; owner: SessionOwner; tokenHash: string; sessionId: number; mfaVerifiedAt: Date | null }
  | { ok: false; response: Response }
> {
  const session = await resolveSessionInternal(options.allowPendingMfa ?? false);
  if (!session) {
    // Distinguish a valid first-login session that must complete MFA enrollment.
    const pending = await resolveSessionInternal(true);
    if (pending?.owner.mfaRequired && !pending.owner.mfaEnabled) {
      return { ok: false, response: Response.json({ error: "Administrator MFA enrollment is required before accessing the dashboard." }, { status: 403, headers: { "Cache-Control": "no-store" } }) };
    }
    return { ok: false, response: Response.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } }) };
  }
  return { ok: true, owner: session.owner, tokenHash: session.tokenHash, sessionId: session.sessionId, mfaVerifiedAt: session.mfaVerifiedAt };
}

export async function requireOwnerMutation(req: Request, options: { allowPendingMfa?: boolean } = {}): Promise<
  { ok: true; owner: SessionOwner; tokenHash: string; sessionId: number; mfaVerifiedAt: Date | null }
  | { ok: false; response: Response }
> {
  const originCheck = verifySameOrigin(req);
  if (!originCheck.ok) {
    await recordAuditLog({ actor: getClientIp(req), action: "csrf.origin_blocked", entityType: "security", summary: `Blocked cross-origin mutation on ${new URL(req.url).pathname}` });
    return originCheck;
  }
  const session = await resolveSessionInternal(true);
  if (!session) return { ok: false, response: Response.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } }) };
  if (!verifyCsrfTokenConstantTime(req.headers.get(CSRF_HEADER_NAME), session.tokenHash)) {
    await recordAuditLog({ actor: session.owner.email, action: "csrf.token_blocked", entityType: "security", summary: `Blocked invalid CSRF token on ${new URL(req.url).pathname}` });
    return { ok: false, response: Response.json({ error: "Invalid or missing CSRF token." }, { status: 403 }) };
  }
  if (session.owner.mfaRequired && !session.owner.mfaEnabled && !options.allowPendingMfa) {
    return { ok: false, response: Response.json({ error: "Enable MFA before using administrative actions." }, { status: 403 }) };
  }
  return { ok: true, owner: session.owner, tokenHash: session.tokenHash, sessionId: session.sessionId, mfaVerifiedAt: session.mfaVerifiedAt };
}

export async function requireOwnerStepUp(req: Request, maxAgeMs = 10 * 60 * 1000) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth;
  if (!auth.owner.mfaEnabled || !auth.mfaVerifiedAt || Date.now() - auth.mfaVerifiedAt.getTime() > maxAgeMs) {
    return { ok: false as const, response: Response.json({ error: "Recent MFA verification required for this sensitive action.", code: "MFA_STEP_UP_REQUIRED" }, { status: 403 }) };
  }
  return auth;
}

export async function listActiveOwnerSessions(userId: number, currentTokenHash: string) {
  const rows = await db.select({
    id: ownerSessions.id,
    tokenHash: ownerSessions.tokenHash,
    ipAddress: ownerSessions.ipAddress,
    userAgent: ownerSessions.userAgent,
    lastSeenAt: ownerSessions.lastSeenAt,
    expiresAt: ownerSessions.expiresAt,
    createdAt: ownerSessions.createdAt,
  }).from(ownerSessions)
    .where(and(eq(ownerSessions.userId, userId), gt(ownerSessions.expiresAt, new Date())))
    .orderBy(desc(ownerSessions.createdAt));
  return rows.map((row) => ({
    id: row.id,
    ipAddress: row.ipAddress || "unknown",
    userAgent: row.userAgent || "Browser Session",
    lastSeenAt: row.lastSeenAt,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    isCurrent: row.tokenHash === currentTokenHash,
  }));
}
