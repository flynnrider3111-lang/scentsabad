import { cookies } from "next/headers";
import { db } from "@/db";
import { authChallenges, mfaAuthenticators, mfaRecoveryCodes, ownerUsers } from "@/db/schema";
import { clearOwnerMfaChallenge, createOwnerSession, hashSessionToken, OWNER_MFA_CHALLENGE_COOKIE, revokeOtherOwnerSessions } from "@/lib/auth";
import { clearRateLimitKey, checkRateLimit, checkRateLimitKey } from "@/lib/rate-limit";
import { decryptTotpSecret, hashRecoveryCode, normalizeRecoveryCode, verifyFreshTotp } from "@/lib/mfa-crypto";
import { recordSecurityEvent } from "@/lib/security-events";
import { hashUserAgent, parseSafeJsonBody, verifySameOrigin } from "@/lib/security";
import { z } from "zod";
import { and, eq, gt, isNull, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";
const schema = z.object({
  code: z.string().regex(/^\d{6}$/).optional(),
  recoveryCode: z.string().trim().min(8).max(40).optional(),
}).strict().refine((d) => Boolean(d.code) !== Boolean(d.recoveryCode));

export async function POST(req: Request) {
  const origin = verifySameOrigin(req);
  if (!origin.ok) return origin.response;
  const throttle = await checkRateLimit(req, "owner-mfa:challenge-ip", 10, 10 * 60 * 1000);
  if (!throttle.ok) return throttle.response;
  const bodyResult = await parseSafeJsonBody(req, 4096);
  if (!bodyResult.ok) return bodyResult.response;
  const parsed = schema.safeParse(bodyResult.data);
  if (!parsed.success) return Response.json({ error: "Enter an authenticator or recovery code." }, { status: 400 });

  const jar = await cookies();
  const raw = jar.get(OWNER_MFA_CHALLENGE_COOKIE)?.value;
  if (!raw) return Response.json({ error: "Sign-in challenge expired." }, { status: 401 });
  const hash = hashSessionToken(raw);
  const bucket = `owner-mfa:challenge:${hash}`;
  const limit = await checkRateLimitKey(bucket, 6, 10 * 60 * 1000);
  if (!limit.ok) return limit.response;

  try {
    const [challenge] = await db.select().from(authChallenges).where(and(eq(authChallenges.tokenHash, hash), eq(authChallenges.type, "owner_mfa_login"), isNull(authChallenges.consumedAt), gt(authChallenges.expiresAt, new Date()))).limit(1);
    if (!challenge?.ownerUserId) return Response.json({ error: "Sign-in challenge expired." }, { status: 401 });
    if (challenge.uaHash && challenge.uaHash !== hashUserAgent(req.headers.get("user-agent"))) return Response.json({ error: "Verify this challenge on the same device." }, { status: 401 });
    const [owner] = await db.select().from(ownerUsers).where(eq(ownerUsers.id, challenge.ownerUserId)).limit(1);
    const [mfa] = await db.select().from(mfaAuthenticators).where(and(eq(mfaAuthenticators.ownerUserId, challenge.ownerUserId), eq(mfaAuthenticators.pending, false))).limit(1);
    if (!owner?.isActive || !owner.isVerified || !mfa?.enabledAt) return Response.json({ error: "Sign-in unavailable." }, { status: 401 });

    let accepted = false;
    if (parsed.data.code) {
      const verdict = await verifyFreshTotp({ secret: decryptTotpSecret(mfa), token: parsed.data.code, lastAcceptedStep: mfa.lastAcceptedStep });
      if (verdict.valid && verdict.step !== null) {
        const [updated] = await db.update(mfaAuthenticators).set({ lastAcceptedStep: verdict.step }).where(and(eq(mfaAuthenticators.id, mfa.id), sql`${mfaAuthenticators.lastAcceptedStep} IS NULL OR ${mfaAuthenticators.lastAcceptedStep} < ${verdict.step}`)).returning({ id: mfaAuthenticators.id });
        accepted = Boolean(updated);
      }
    } else if (parsed.data.recoveryCode) {
      const [used] = await db.update(mfaRecoveryCodes).set({ usedAt: new Date() }).where(and(eq(mfaRecoveryCodes.ownerUserId, owner.id), eq(mfaRecoveryCodes.codeHash, hashRecoveryCode(normalizeRecoveryCode(parsed.data.recoveryCode))), isNull(mfaRecoveryCodes.usedAt))).returning({ id: mfaRecoveryCodes.id });
      accepted = Boolean(used);
    }
    if (!accepted) {
      const [updated] = await db.update(authChallenges).set({ attempts: sql`${authChallenges.attempts} + 1` }).where(and(eq(authChallenges.id, challenge.id), isNull(authChallenges.consumedAt))).returning({ attempts: authChallenges.attempts });
      if ((updated?.attempts ?? 0) >= 6) await clearOwnerMfaChallenge();
      await recordSecurityEvent({ req, ownerUserId: owner.id, email: owner.email, eventType: "mfa.challenge_failed", classification: "mfa_failure", severity: "warning", outcome: "failure", reason: "Owner verification challenge failed." });
      return Response.json({ error: "Verification code not accepted." }, { status: 401 });
    }

    const [consumed] = await db.update(authChallenges).set({ consumedAt: new Date() }).where(and(eq(authChallenges.id, challenge.id), isNull(authChallenges.consumedAt), gt(authChallenges.expiresAt, new Date()))).returning({ id: authChallenges.id });
    if (!consumed) return Response.json({ error: "Challenge already used." }, { status: 401 });
    await clearRateLimitKey(bucket);
    const session = await createOwnerSession(owner.id, req, { mfaVerified: true });
    await revokeOtherOwnerSessions(owner.id, hashSessionToken(session.rawToken));
    await clearOwnerMfaChallenge();
    await recordSecurityEvent({ req, ownerUserId: owner.id, email: owner.email, eventType: "auth.login_success", classification: "authentication", severity: "info", outcome: "success", reason: "Administrator completed MFA." });
    return Response.json({ authenticated: true, csrfToken: session.csrfToken, owner: { id: owner.id, email: owner.email, name: owner.name, role: owner.role } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Unable to verify the authenticator code." }, { status: 500 });
  }
}
