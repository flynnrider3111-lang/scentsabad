import { db } from "@/db";
import { authChallenges, mfaAuthenticators, users } from "@/db/schema";
import { recordSecurityEvent } from "@/lib/security-events";
import { createUserSession, setUserMfaChallenge } from "@/lib/auth-user";
import { checkClientIpRateLimit, checkRateLimitKey, clearRateLimitKey, clearRateLimitScope } from "@/lib/rate-limit";
import { parseSafeJsonBody } from "@/lib/security";
import { isArgon2idHash, hashPassword, verifyPasswordConstantTime } from "@/lib/passwords";
import { accountLoginSchema } from "@/lib/account-validation";
import { and, eq, isNotNull, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";
const WINDOW = 15 * 60 * 1000;
const ATTEMPTS = 8;

export async function POST(req: Request) {
  const ipLimit = await checkClientIpRateLimit(req, "account:login-ip", ATTEMPTS, WINDOW);
  if (!ipLimit.ok) return ipLimit.response;
  const body = await parseSafeJsonBody(req, 8 * 1024);
  if (!body.ok) return body.response;
  const parsed = accountLoginSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: "Invalid email or password." }, { status: 400 });

  const email = parsed.data.email.toLowerCase();
  const accountKey = `account:login:${email}`;
  const accountLimit = await checkRateLimitKey(accountKey, ATTEMPTS, WINDOW);
  if (!accountLimit.ok) return accountLimit.response;

  try {
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const blocked = user?.lockedUntil && user.lockedUntil > new Date();
    const validPassword = await verifyPasswordConstantTime(parsed.data.password, user?.passwordHash);

    // Only a correct password reveals that verification is pending; invalid
    // credentials continue to receive the same generic error for every account.
    if (user && validPassword && (!user.emailVerifiedAt || user.status === "pending_verification")) {
      return Response.json({
        error: "Please verify your email before signing in. Enter the 6-digit code from your verification email, or request a new one.",
        requiresVerification: true,
      }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    }

    if (!user || !validPassword || blocked || user.status !== "active" || !user.emailVerifiedAt) {
      if (user) {
        const failures = user.failedLoginCount + 1;
        await db.update(users).set({
          failedLoginCount: sql`${users.failedLoginCount} + 1`,
          lockedUntil: failures >= ATTEMPTS ? new Date(Date.now() + WINDOW) : user.lockedUntil,
          updatedAt: new Date(),
        }).where(eq(users.id, user.id));
      }
      await recordSecurityEvent({ req, userId: user?.id ?? null, email, eventType: blocked ? "auth.account_locked" : "auth.login_failed", classification: "authentication_failure", severity: blocked ? "high" : "warning", outcome: "failure", reason: "Customer credentials were invalid or the account is inactive, unverified, or temporarily locked." });
      return Response.json({ error: "Email or password is incorrect, or the account is not available." }, { status: 401 });
    }

    if (!isArgon2idHash(user.passwordHash || "") && user.passwordHash) {
      await db.update(users).set({ passwordHash: await hashPassword(parsed.data.password), passwordChangedAt: new Date() }).where(eq(users.id, user.id));
    }

    await Promise.all([
      clearRateLimitScope(req, "account:login-ip"),
      clearRateLimitKey(accountKey),
      db.update(users).set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date(), updatedAt: new Date() }).where(eq(users.id, user.id)),
    ]);

    const [mfa] = await db.select({ id: mfaAuthenticators.id }).from(mfaAuthenticators)
      .where(and(eq(mfaAuthenticators.userId, user.id), eq(mfaAuthenticators.pending, false), isNotNull(mfaAuthenticators.enabledAt))).limit(1);
    if (mfa) {
      await setUserMfaChallenge(req, user.id);
      await recordSecurityEvent({ req, userId: user.id, email, eventType: "auth.mfa_challenge_issued", classification: "mfa", severity: "info", outcome: "challenged", reason: "Password verified; customer MFA verification required." });
      return Response.json({ authenticated: false, requiresMfa: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const session = await createUserSession(user.id, req);
    await recordSecurityEvent({ req, userId: user.id, email, eventType: "auth.login_success", classification: "authentication", severity: "info", outcome: "success", reason: "Customer signed in using a verified email and password." });
    return Response.json({ authenticated: true, csrfToken: session.csrfToken, user: { id: user.id, email: user.email, displayName: user.displayName, role: user.role } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    console.error("Customer login failed.");
    return Response.json({ error: "Unable to sign in right now." }, { status: 500 });
  }
}
