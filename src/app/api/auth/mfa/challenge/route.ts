import crypto from "crypto";
import { cookies } from "next/headers";
import { db } from "@/db";
import { authChallenges, mfaAuthenticators, mfaRecoveryCodes, ownerUsers } from "@/db/schema";
import { createOwnerSession, hashSessionToken, OWNER_MFA_CHALLENGE_COOKIE, revokeOtherOwnerSessions } from "@/lib/auth";
import { clearRateLimitKey, checkRateLimit, checkRateLimitKey } from "@/lib/rate-limit";
import { decryptTotpSecret, hashRecoveryCode, normalizeRecoveryCode, verifyFreshTotp } from "@/lib/mfa-crypto";
import { recordSecurityEvent } from "@/lib/security-events";
import { getClientIp } from "@/lib/rate-limit";
import { parseSafeJsonBody, verifySameOrigin } from "@/lib/security";
import { z } from "zod";
import { and, eq, gt, isNull, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";
const challengeSchema = z.object({ code: z.string().regex(/^\d{6}$/).optional(), recoveryCode: z.string().trim().min(8).max(40).optional() }).strict().refine((d) => Boolean(d.code) !== Boolean(d.recoveryCode), "Provide either an authenticator code or a recovery code.");

export async function POST(req: Request) {
  const origin = verifySameOrigin(req);
  if (!origin.ok) return origin.response;
  const ipLimit = await checkRateLimit(req, "owner-mfa:challenge-ip", 10, 10 * 60 * 1000);
  if (!ipLimit.ok) return ipLimit.response;
  const parsedBody = await parseSafeJsonBody(req, 4 * 1024);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = challengeSchema.safeParse(parsedBody.data);
  if (!parsed.success) return Response.json({ error: "Enter the current 6-digit authenticator code or one unused recovery code." }, { status: 400 });

  const jar = await cookies();
  const rawChallenge = jar.get(OWNER_MFA_CHALLENGE_COOKIE)?.value;
  if (!rawChallenge || rawChallenge.length > 128) return Response.json({ error: "Sign-in challenge expired. Sign in again." }, { status: 401 });
  const challengeHash = hashSessionToken(rawChallenge);
  const acctBucket = `owner-mfa:challenge:${challengeHash}`;
  const acctLimit = await checkRateLimitKey(acctBucket, 6, 10 * 60 * 1000, "Too many verification attempts. Sign in again.");
  if (!acctLimit.ok) return acctLimit.response;

  try {
    const [challenge] = await db.select().from(authChallenges)
      .where(and(eq(authChallenges.tokenHash, challengeHash), eq(authChallenges.type, "owner_mfa_login"), isNull(authChallenges.consumedAt), gt(authChallenges.expiresAt, new Date())))
      .limit(1);
    if (!challenge?.ownerUserId) return Response.json({ error: "Sign-in challenge expired. Sign in again." }, { status: 401 });

    const ua = req.headers.get("user-agent") || "";
    const { hashUserAgent } = await import("@/lib/security");
    if (challenge.uaHash && challenge.uaHash !== hashUserAgent(ua)) {
      return Response.json({ error: "Sign-in challenge must be completed on the same device." }, { status: 401 });
    }

    const [owner] = await db.select().from(ownerUsers).where(eq(ownerUsers.id, challenge.ownerUserId)).limit(1);
    const [mfa] = await db.select().from(mfaAuthenticators)
      .where(and(eq(mfaAuthenticators.ownerUserId, challenge.ownerUserId), eq(mfaAuthenticators.pending, false)))
      .limit(1);
    if (!owner?.isActive || !owner.isVerified || !mfa?.enabledAt) {
      return Response.json({ error: "Sign-in unavailable. Contact your administrator." }, { status: 401 });
    }

    let verified = false;
    if (parsed.data.code) {
      const result = await verifyFreshTotp({ secret: decryptTotpSecret(mfa), token: parsed.data.code, lastAcceptedStep: mfa.lastAcceptedStep });
      if (result.valid && result.step !== null) {
        const [updated] = await db.update(mfaAuthenticators)
          .set({ lastAcceptedStep: result.step })
          .where(and(eq(mfaAuthenticators.id, mfa.id), sql`${mfaAuthenticators.lastAcceptedStep} IS NULL OR ${mfaAuthenticators.lastAcceptedStep} < ${result.step}`))
          .returning({ id: mfaAuthenticators.id });
        verified = Boolean(updated);
      }
    } else if (parsed.data.recoveryCode) {
      const codeHash = hashRecoveryCode(normalizeRecoveryCode(parsed.data.recoveryCode));
      const [used] = await db.update(mfaRecoveryCodes)
        .set({ usedAt: new Date() })
        .where(and(eq(mfaRecoveryCodes.ownerUserId, owner.id), eq(mfaRecoveryCodes.codeHash, codeHash), isNull(mfaRecoveryCodes.usedAt)))
        .returning({ id: mfaRecoveryCodes.id });
      verified = Boolean(used);
    }

    if (!verified) {
      const [updatedChallenge] = await db.update(authChallenges)
        .set({ attempts: sql`${authChallenges.attempts} + 1` })
        .where(and(eq(authChallenges.id, challenge.id), isNull(authChallenges.consumedAt)))
        .returning({ attempts: authChallenges.attempts });
      if ((updatedChallenge?.attempts ?? 0) >= 6) {
        await db.update(authChallenges).set({ consumedAt: new Date() }).where(eq(authChallenges.id, challenge.id));
      }
      await recordSecurityEvent({ req, ownerUserId: owner.id, email: owner.email, eventType: "mfa.challenge_failed", classification: "mfa_failure", severity: "warning", outcome: "failure", reason: "Owner failed authenticator challenge." });
      return Response.json({ error: "Verification code not accepted." }, { status: 401 });
    }

    const [consumed] = await db.update(authChallenges)
      .set({ consumedAt: new Date() })
      .where(and(eq(authChallenges.id, challenge.id), isNull(authChallenges.consumedAt), gt(authChallenges.expiresAt, new Date())))
      .returning({ id: authChallenges.id });
    if (!consumed) return Response.json({ error: "This sign-in challenge has already been used." }, { status: 401 });

    await clearRateLimitKey(acctBucket);
    const fresh = await createOwnerSession(owner.id, req, { mfaVerified: true });
    await revokeOtherOwnerSessions(owner.id, hashSessionToken(fresh.rawToken));
    jar.set(OWNER_MFA_CHALLENGE_COOKIE, "", { httpOnly: true, sameSite: "strict", path: "/api/auth/mfa", maxAge: 0 });
    await recordSecurityEvent({ req, ownerUserId: owner.id, email: owner.email, eventType: "auth.login_success", classification: "authentication", severity: "info", outcome: "success", reason: "Owner completed MFA and signed in." });
    return Response.json({ authenticated: true, csrfToken: fresh.csrfToken, owner: { id: owner.id, email: owner.email, name: owner.name, role: owner.role } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Unable to verify sign-in challenge." }, { status: 500 });
  }
}
