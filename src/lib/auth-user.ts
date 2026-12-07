import crypto from "crypto";
import { cookies, headers } from "next/headers";
import { db } from "@/db";
import { authChallenges, authSessions, users } from "@/db/schema";
import { deriveCsrfToken, hashUserAgent } from "@/lib/security";
import { USER_CSRF_COOKIE_NAME } from "@/lib/security";
import { hashSessionToken } from "@/lib/auth";
import { and, eq, gt, isNull, lt, ne, sql } from "drizzle-orm";

export const USER_SESSION_COOKIE = "sa_user_session";
export const USER_MFA_CHALLENGE_COOKIE = "sa_user_mfa_challenge";
const USER_SESSION_TTL = 1000 * 60 * 60 * 24 * 14;
const USER_IDLE_TTL = 1000 * 60 * 60 * 24;

export interface SessionUser {
  id: number;
  email: string;
  displayName: string;
  role: string;
  status: string;
  emailVerifiedAt: Date | null;
}

export function createSecretToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

function secureCookie(req: Request): boolean {
  return process.env.COOKIE_SECURE === "true" || req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
}

export async function createUserSession(userId: number, req: Request, mfaVerifiedAt?: Date | null) {
  const rawToken = createSecretToken();
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = deriveCsrfToken(tokenHash);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + USER_SESSION_TTL);
  const ua = (req.headers.get("user-agent") || "").slice(0, 300);
  const uaHash = hashUserAgent(ua);

  await db.delete(authSessions).where(lt(authSessions.expiresAt, now)).catch(() => {});
  await db.insert(authSessions).values({
    tokenHash,
    userId,
    ipAddress: "unknown", // Never trust an unsigned forwarding header.
    userAgent: ua,
    uaHash,
    lastSeenAt: now,
    mfaVerifiedAt: mfaVerifiedAt ?? null,
    expiresAt,
    revokedAt: null,
  });

  const jar = await cookies();
  const secure = secureCookie(req);
  jar.set(USER_SESSION_COOKIE, rawToken, { httpOnly: true, sameSite: "strict", secure, path: "/", expires: expiresAt });
  jar.set(USER_CSRF_COOKIE_NAME, csrfToken, { httpOnly: false, sameSite: "strict", secure, path: "/", expires: expiresAt });
  return { csrfToken, rawToken, tokenHash, expiresAt };
}

export async function destroyUserSession() {
  const jar = await cookies();
  const token = jar.get(USER_SESSION_COOKIE)?.value;
  if (token) await db.delete(authSessions).where(eq(authSessions.tokenHash, hashSessionToken(token)));
  jar.set(USER_SESSION_COOKIE, "", { httpOnly: true, sameSite: "strict", path: "/", maxAge: 0 });
  jar.set(USER_CSRF_COOKIE_NAME, "", { httpOnly: false, sameSite: "strict", path: "/", maxAge: 0 });
  await clearUserMfaChallenge();
}

export async function revokeAllUserSessions(userId: number) {
  await db.delete(authSessions).where(eq(authSessions.userId, userId));
}

export async function setUserMfaChallenge(req: Request, userId: number) {
  const raw = createSecretToken();
  const now = new Date();
  await db.insert(authChallenges).values({
    ownerUserId: null,
    userId,
    tokenHash: hashSessionToken(raw),
    type: "user_mfa_login",
    ipAddress: "unknown",
    uaHash: hashUserAgent(req.headers.get("user-agent")),
    expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
    attempts: 0,
  });
  const jar = await cookies();
  jar.set(USER_MFA_CHALLENGE_COOKIE, raw, { httpOnly: true, sameSite: "strict", secure: secureCookie(req), path: "/api/account/mfa", expires: new Date(now.getTime() + 5 * 60 * 1000) });
}

export async function clearUserMfaChallenge() {
  const jar = await cookies();
  jar.set(USER_MFA_CHALLENGE_COOKIE, "", { httpOnly: true, sameSite: "strict", path: "/api/account/mfa", maxAge: 0 });
}

async function resolveUserSession() {
  const jar = await cookies();
  const raw = jar.get(USER_SESSION_COOKIE)?.value;
  if (!raw || raw.length < 32 || raw.length > 128) return null;
  const tokenHash = hashSessionToken(raw);
  const now = new Date();
  const idleSince = new Date(now.getTime() - USER_IDLE_TTL);
  const [row] = await db.select({
    id: users.id,
    email: users.email,
    displayName: users.displayName,
    role: users.role,
    status: users.status,
    emailVerifiedAt: users.emailVerifiedAt,
    sessionId: authSessions.id,
    uaHash: authSessions.uaHash,
    mfaVerifiedAt: authSessions.mfaVerifiedAt,
  }).from(authSessions)
    .innerJoin(users, eq(authSessions.userId, users.id))
    .where(and(eq(authSessions.tokenHash, tokenHash), isNull(authSessions.revokedAt), gt(authSessions.expiresAt, now), gt(authSessions.lastSeenAt, idleSince), eq(users.status, "active")))
    .limit(1);
  if (!row || !row.emailVerifiedAt) return null;
  const hdr = await headers();
  if (row.uaHash && hashUserAgent(hdr.get("user-agent")) !== row.uaHash) return null;
  await db.update(authSessions).set({ lastSeenAt: now }).where(eq(authSessions.id, row.sessionId)).catch(() => {});
  return {
    user: { id: row.id, email: row.email, displayName: row.displayName, role: row.role, status: row.status, emailVerifiedAt: row.emailVerifiedAt } satisfies SessionUser,
    tokenHash,
    csrfToken: deriveCsrfToken(tokenHash),
    mfaVerifiedAt: row.mfaVerifiedAt,
  };
}

export async function getUserSession() {
  try { return await resolveUserSession(); } catch { return null; }
}

export async function requireUserSession() {
  const session = await getUserSession();
  if (!session) return { ok: false as const, response: Response.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } }) };
  return { ok: true as const, ...session };
}

export async function requireUserMutation(req: Request) {
  const { verifySameOrigin, verifyCsrfTokenConstantTime, CSRF_HEADER_NAME } = await import("@/lib/security");
  const origin = verifySameOrigin(req);
  if (!origin.ok) return origin;
  const session = await requireUserSession();
  if (!session.ok) return session;
  if (!verifyCsrfTokenConstantTime(req.headers.get(CSRF_HEADER_NAME), session.tokenHash)) {
    return { ok: false as const, response: Response.json({ error: "Invalid or missing CSRF token." }, { status: 403 }) };
  }
  return session;
}

export async function requireUserStepUp(req: Request, maxAgeMs = 10 * 60 * 1000) {
  const auth = await requireUserMutation(req);
  if (!auth.ok) return auth;
  const { mfaAuthenticators } = await import("@/db/schema");
  const [factor] = await db.select({ enabledAt: mfaAuthenticators.enabledAt })
    .from(mfaAuthenticators)
    .where(and(eq(mfaAuthenticators.userId, auth.user.id), eq(mfaAuthenticators.pending, false)))
    .limit(1);
  if (factor?.enabledAt && (!auth.mfaVerifiedAt || Date.now() - auth.mfaVerifiedAt.getTime() > maxAgeMs)) {
    return { ok: false as const, response: Response.json({ error: "Recent authenticator verification is required for this change.", code: "MFA_STEP_UP_REQUIRED" }, { status: 403 }) };
  }
  return auth;
}
