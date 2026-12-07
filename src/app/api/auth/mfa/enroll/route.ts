import { db } from "@/db";
import { mfaAuthenticators, mfaRecoveryCodes, ownerSessions, ownerUsers } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { createOwnerSession, hashSessionToken, requireOwnerMutation, revokeOtherOwnerSessions } from "@/lib/auth";
import { generateRecoveryCodes, hashRecoveryCode, verifyFreshTotp } from "@/lib/mfa-crypto";
import { recordSecurityEvent } from "@/lib/security-events";
import { parseSafeJsonBody } from "@/lib/security";
import { totpCodeSchema } from "@/lib/account-validation";
import { decryptTotpSecret } from "@/lib/mfa-crypto";
import { eq, isNull } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireOwnerMutation(req, { allowPendingMfa: true });
  if (!auth.ok) return auth.response;
  const body = await parseSafeJsonBody(req, 4 * 1024);
  if (!body.ok) return body.response;
  const parsed = totpCodeSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message || "Invalid authenticator code." }, { status: 400 });

  try {
    const [mfa] = await db.select().from(mfaAuthenticators).where(eq(mfaAuthenticators.ownerUserId, auth.owner.id)).limit(1);
    if (!mfa?.pending) return Response.json({ error: "Start authenticator setup before confirming it." }, { status: 409 });
    const verdict = await verifyFreshTotp({ secret: decryptTotpSecret(mfa), token: parsed.data.code });
    if (!verdict.valid || verdict.step === null) {
      await recordSecurityEvent({ req, ownerUserId: auth.owner.id, email: auth.owner.email, eventType: "mfa.enrollment_failed", classification: "mfa_failure", severity: "warning", outcome: "failure", reason: "Invalid TOTP during MFA enrollment." });
      return Response.json({ error: "Code not accepted. Check your authenticator clock and enter its current six-digit code." }, { status: 400 });
    }

    const recoveryCodes = generateRecoveryCodes(10);
    const now = new Date();
    const fresh = await createOwnerSession(auth.owner.id, req, { mfaVerified: true });
    const currentHash = hashSessionToken(fresh.rawToken);
    await db.transaction(async (tx) => {
      const [updated] = await tx.update(mfaAuthenticators).set({ pending: false, enabledAt: now, lastAcceptedStep: verdict.step })
        .where(eq(mfaAuthenticators.id, mfa.id)).returning({ id: mfaAuthenticators.id });
      if (!updated) throw new Error("Authenticator enrollment race.");
      await tx.update(ownerUsers).set({ mfaRequired: true, updatedAt: now }).where(eq(ownerUsers.id, auth.owner.id));
      await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.ownerUserId, auth.owner.id));
      await tx.insert(mfaRecoveryCodes).values(recoveryCodes.map((code) => ({ ownerUserId: auth.owner.id, userId: null, codeHash: hashRecoveryCode(code) })));
    });
    await revokeOtherOwnerSessions(auth.owner.id, currentHash);
    await recordAuditLog({ actor: auth.owner.email, action: "mfa.enabled", entityType: "security", entityId: auth.owner.id, summary: "Required authenticator enabled; single-use recovery codes issued." });
    await recordSecurityEvent({ req, ownerUserId: auth.owner.id, email: auth.owner.email, eventType: "mfa.enabled", classification: "mfa_enrollment", severity: "high", outcome: "success", reason: "Required administrator TOTP MFA enrolled." });
    return Response.json({ enabled: true, recoveryCodes, csrfToken: fresh.csrfToken, owner: auth.owner }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Unable to complete authenticator enrollment." }, { status: 500 });
  }
}
