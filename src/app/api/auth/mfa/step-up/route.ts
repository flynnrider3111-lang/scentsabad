import { db } from "@/db";
import { mfaAuthenticators, ownerSessions } from "@/db/schema";
import { requireOwnerMutation } from "@/lib/auth";
import { decryptTotpSecret, verifyFreshTotp } from "@/lib/mfa-crypto";
import { parseSafeJsonBody } from "@/lib/security";
import { recordSecurityEvent } from "@/lib/security-events";
import { totpCodeSchema } from "@/lib/account-validation";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireOwnerMutation(req, { allowPendingMfa: true });
  if (!auth.ok) return auth.response;
  const body = await parseSafeJsonBody(req, 2048);
  if (!body.ok) return body.response;
  const parsed = totpCodeSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: "Enter your current six-digit authenticator code." }, { status: 400 });
  const [mfa] = await db.select().from(mfaAuthenticators)
    .where(and(eq(mfaAuthenticators.ownerUserId, auth.owner.id), eq(mfaAuthenticators.pending, false), isNotNull(mfaAuthenticators.enabledAt))).limit(1);
  if (!mfa) return Response.json({ error: "Authenticator MFA is not enrolled." }, { status: 409 });
  const result = await verifyFreshTotp({ secret: decryptTotpSecret(mfa), token: parsed.data.code, lastAcceptedStep: mfa.lastAcceptedStep });
  if (!result.valid || result.step === null) {
    await recordSecurityEvent({ req, ownerUserId: auth.owner.id, email: auth.owner.email, eventType: "mfa.stepup_failed", classification: "mfa_failure", severity: "warning", outcome: "failure", reason: "Owner step-up authenticator verification failed." });
    return Response.json({ error: "Authenticator code was not accepted." }, { status: 401 });
  }
  const [updatedMfa] = await db.update(mfaAuthenticators).set({ lastAcceptedStep: result.step }).where(and(eq(mfaAuthenticators.id, mfa.id), sql`${mfaAuthenticators.lastAcceptedStep} IS NULL OR ${mfaAuthenticators.lastAcceptedStep} < ${result.step}`)).returning({ id: mfaAuthenticators.id });
  if (!updatedMfa) return Response.json({ error: "Code has already been used. Enter the next code." }, { status: 401 });
  await db.update(ownerSessions).set({ mfaVerifiedAt: new Date() }).where(and(eq(ownerSessions.id, auth.sessionId), eq(ownerSessions.tokenHash, auth.tokenHash), isNull(ownerSessions.revokedAt)));
  await recordSecurityEvent({ req, ownerUserId: auth.owner.id, email: auth.owner.email, eventType: "mfa.stepup_success", classification: "mfa", severity: "info", outcome: "success", reason: "Owner completed recent MFA step-up verification." });
  return Response.json({ ok: true, verifiedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
