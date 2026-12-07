import { cookies } from "next/headers";
import { db } from "@/db";
import { authChallenges, mfaAuthenticators, mfaRecoveryCodes, users } from "@/db/schema";
import { createUserSession, USER_MFA_CHALLENGE_COOKIE, revokeAllUserSessions, clearUserMfaChallenge } from "@/lib/auth-user";
import { hashSessionToken } from "@/lib/auth";
import { checkRateLimit, checkRateLimitKey, clearRateLimitKey } from "@/lib/rate-limit";
import { recordSecurityEvent } from "@/lib/security-events";
import { decryptTotpSecret, hashRecoveryCode, normalizeRecoveryCode, verifyFreshTotp } from "@/lib/mfa-crypto";
import { parseSafeJsonBody, verifySameOrigin, hashUserAgent } from "@/lib/security";
import { z } from "zod";
import { and, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";
const schema = z.object({ code: z.string().regex(/^\d{6}$/).optional(), recoveryCode: z.string().trim().min(8).max(40).optional() }).strict().refine((d) => Boolean(d.code) !== Boolean(d.recoveryCode));

export async function POST(req: Request) {
  const origin = verifySameOrigin(req);
  if (!origin.ok) return origin.response;
  const ipLimit = await checkRateLimit(req, "account:mfa-ip", 12, 10 * 60 * 1000);
  if (!ipLimit.ok) return ipLimit.response;
  const body = await parseSafeJsonBody(req, 4 * 1024);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: "Enter your current six-digit code or one recovery code." }, { status: 400 });

  const jar = await cookies();
  const raw = jar.get(USER_MFA_CHALLENGE_COOKIE)?.value;
  if (!raw) return Response.json({ error: "Sign-in challenge expired. Sign in again." }, { status: 401 });
  const challengeHash = hashSessionToken(raw);
  const bucket = `account:mfa-challenge:${challengeHash}`;
  const limit = await checkRateLimitKey(bucket, 6, 10 * 60 * 1000);
  if (!limit.ok) return limit.response;

  try {
    const [challenge] = await db.select().from(authChallenges)
      .where(and(eq(authChallenges.tokenHash, challengeHash), eq(authChallenges.type, "user_mfa_login"), isNull(authChallenges.consumedAt), gt(authChallenges.expiresAt, new Date())))
      .limit(1);
    if (!challenge?.userId) return Response.json({ error: "Sign-in challenge expired." }, { status: 401 });
    if (challenge.uaHash && challenge.uaHash !== hashUserAgent(req.headers.get("user-agent"))) return Response.json({ error: "Complete verification on the same device." }, { status: 401 });

    const [user] = await db.select().from(users).where(and(eq(users.id, challenge.userId), eq(users.status, "active"), isNotNull(users.emailVerifiedAt))).limit(1);
    const [mfa] = await db.select().from(mfaAuthenticators).where(and(eq(mfaAuthenticators.userId, challenge.userId), eq(mfaAuthenticators.pending, false), isNotNull(mfaAuthenticators.enabledAt))).limit(1);
    if (!user || !mfa) return Response.json({ error: "Sign-in unavailable." }, { status: 401 });

    let accepted = false;
    if (parsed.data.code) {
      const result = await verifyFreshTotp({ secret: decryptTotpSecret(mfa), token: parsed.data.code, lastAcceptedStep: mfa.lastAcceptedStep });
      if (result.valid && result.step !== null) {
        const [updated] = await db.update(mfaAuthenticators).set({ lastAcceptedStep: result.step })
          .where(and(eq(mfaAuthenticators.id, mfa.id), sql`${mfaAuthenticators.lastAcceptedStep} IS NULL OR ${mfaAuthenticators.lastAcceptedStep} < ${result.step}`)).returning({ id: mfaAuthenticators.id });
        accepted = Boolean(updated);
      }
    } else if (parsed.data.recoveryCode) {
      const [used] = await db.update(mfaRecoveryCodes).set({ usedAt: new Date() })
        .where(and(eq(mfaRecoveryCodes.userId, user.id), eq(mfaRecoveryCodes.codeHash, hashRecoveryCode(normalizeRecoveryCode(parsed.data.recoveryCode))), isNull(mfaRecoveryCodes.usedAt))).returning({ id: mfaRecoveryCodes.id });
      accepted = Boolean(used);
    }

    if (!accepted) {
      const [attempt] = await db.update(authChallenges).set({ attempts: sql`${authChallenges.attempts} + 1` })
        .where(and(eq(authChallenges.id, challenge.id), isNull(authChallenges.consumedAt))).returning({ attempts: authChallenges.attempts });
      if ((attempt?.attempts ?? 0) >= 6) await clearUserMfaChallenge();
      await recordSecurityEvent({ req, userId: user.id, email: user.email, eventType: "mfa.challenge_failed", classification: "mfa_failure", severity: "warning", outcome: "failure", reason: "Customer MFA verification failed." });
      return Response.json({ error: "Verification code not accepted." }, { status: 401 });
    }

    const [consumed] = await db.update(authChallenges).set({ consumedAt: new Date() })
      .where(and(eq(authChallenges.id, challenge.id), isNull(authChallenges.consumedAt), gt(authChallenges.expiresAt, new Date()))).returning({ id: authChallenges.id });
    if (!consumed) return Response.json({ error: "Challenge has already been used." }, { status: 401 });
    await clearRateLimitKey(bucket);
    await revokeAllUserSessions(user.id);
    const fresh = await createUserSession(user.id, req, new Date());
    await clearUserMfaChallenge();
    await recordSecurityEvent({ req, userId: user.id, email: user.email, eventType: "auth.login_success", classification: "authentication", severity: "info", outcome: "success", reason: "Customer completed MFA and signed in." });
    return Response.json({ authenticated: true, csrfToken: fresh.csrfToken, user: { id: user.id, email: user.email, displayName: user.displayName, role: user.role } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Unable to verify authenticator challenge." }, { status: 500 });
  }
}
