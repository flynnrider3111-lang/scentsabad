import { db } from "@/db";
import { authSessions, mfaAuthenticators, mfaRecoveryCodes } from "@/db/schema";
import { requireUserMutation } from "@/lib/auth-user";
import { generateRecoveryCodes, hashRecoveryCode, verifyFreshTotp, decryptTotpSecret } from "@/lib/mfa-crypto";
import { hashSessionToken } from "@/lib/auth";
import { recordSecurityEvent } from "@/lib/security-events";
import { parseSafeJsonBody } from "@/lib/security";
import { totpCodeSchema } from "@/lib/account-validation";
import { and, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireUserMutation(req);
  if (!auth.ok) return auth.response;
  const body = await parseSafeJsonBody(req, 4 * 1024);
  if (!body.ok) return body.response;
  const parsed = totpCodeSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: "Enter the current six-digit code." }, { status: 400 });
  const [mfa] = await db.select().from(mfaAuthenticators).where(and(eq(mfaAuthenticators.userId, auth.user.id), eq(mfaAuthenticators.pending, true))).limit(1);
  if (!mfa) return Response.json({ error: "Start authenticator setup first." }, { status: 409 });
  const verdict = await verifyFreshTotp({ secret: decryptTotpSecret(mfa), token: parsed.data.code });
  if (!verdict.valid || verdict.step === null) return Response.json({ error: "Code not accepted." }, { status: 400 });

  const codes = generateRecoveryCodes(10);
  await db.transaction(async (tx) => {
    await tx.update(mfaAuthenticators).set({ pending: false, enabledAt: new Date(), lastAcceptedStep: verdict.step }).where(eq(mfaAuthenticators.id, mfa.id));
    await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, auth.user.id));
    await tx.insert(mfaRecoveryCodes).values(codes.map((code) => ({ userId: auth.user.id, ownerUserId: null, codeHash: hashRecoveryCode(code) })));
    await tx.update(authSessions).set({ mfaVerifiedAt: new Date() }).where(eq(authSessions.tokenHash, auth.tokenHash));
  });
  await recordSecurityEvent({ req, userId: auth.user.id, email: auth.user.email, eventType: "mfa.enabled", classification: "mfa_enrollment", severity: "info", outcome: "success", reason: "Customer enrolled an authenticator and created single-use recovery codes." });
  return Response.json({ enabled: true, recoveryCodes: codes }, { headers: { "Cache-Control": "no-store" } });
}
