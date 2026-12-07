import { db } from "@/db";
import { authSessions, mfaAuthenticators, mfaRecoveryCodes } from "@/db/schema";
import { createUserSession, revokeAllUserSessions, destroyUserSession, requireUserMutation } from "@/lib/auth-user";
import { decryptTotpSecret, hashRecoveryCode, normalizeRecoveryCode, verifyFreshTotp } from "@/lib/mfa-crypto";
import { recordSecurityEvent } from "@/lib/security-events";
import { parseSafeJsonBody } from "@/lib/security";
import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";

export const dynamic = "force-dynamic";
const schema = z.object({ code: z.string().regex(/^\d{6}$/).optional(), recoveryCode: z.string().trim().min(8).max(40).optional() }).strict().refine((d) => Boolean(d.code) !== Boolean(d.recoveryCode));

export async function POST(req: Request) {
  const auth = await requireUserMutation(req);
  if (!auth.ok) return auth.response;
  const body = await parseSafeJsonBody(req, 4 * 1024);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: "Verify using TOTP or one recovery code." }, { status: 400 });
  const [mfa] = await db.select().from(mfaAuthenticators).where(and(eq(mfaAuthenticators.userId, auth.user.id), isNull(mfaAuthenticators.pending))).limit(1);
  if (!mfa) return Response.json({ error: "MFA is not enabled." }, { status: 409 });

  let verified = false;
  let acceptedStep: number | null = null;
  if (parsed.data.code) {
    const v = await verifyFreshTotp({ secret: decryptTotpSecret(mfa), token: parsed.data.code, lastAcceptedStep: mfa.lastAcceptedStep });
    verified = v.valid;
    acceptedStep = v.step;
  } else if (parsed.data.recoveryCode) {
    const [used] = await db.update(mfaRecoveryCodes).set({ usedAt: new Date() }).where(and(eq(mfaRecoveryCodes.userId, auth.user.id), eq(mfaRecoveryCodes.codeHash, hashRecoveryCode(normalizeRecoveryCode(parsed.data.recoveryCode))), isNull(mfaRecoveryCodes.usedAt))).returning({ id: mfaRecoveryCodes.id });
    verified = Boolean(used);
  }
  if (!verified) return Response.json({ error: "Verification failed." }, { status: 401 });

  await db.transaction(async (tx) => {
    if (acceptedStep !== null) await tx.update(mfaAuthenticators).set({ lastAcceptedStep: acceptedStep }).where(eq(mfaAuthenticators.id, mfa.id));
    await tx.delete(mfaAuthenticators).where(eq(mfaAuthenticators.id, mfa.id));
    await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, auth.user.id));
    await tx.delete(authSessions).where(eq(authSessions.userId, auth.user.id));
  });
  await destroyUserSession();
  const fresh = await createUserSession(auth.user.id, req);
  await recordSecurityEvent({ req, userId: auth.user.id, email: auth.user.email, eventType: "mfa.disabled", classification: "account_security", severity: "warning", outcome: "success", reason: "Customer disabled authenticator MFA; all other sessions were revoked." });
  return Response.json({ ok: true, csrfToken: fresh.csrfToken }, { headers: { "Cache-Control": "no-store" } });
}
