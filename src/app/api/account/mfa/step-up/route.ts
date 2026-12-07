import { db } from "@/db";
import { authSessions, mfaAuthenticators } from "@/db/schema";
import { requireUserMutation } from "@/lib/auth-user";
import { decryptTotpSecret, verifyFreshTotp } from "@/lib/mfa-crypto";
import { recordSecurityEvent } from "@/lib/security-events";
import { parseSafeJsonBody } from "@/lib/security";
import { totpCodeSchema } from "@/lib/account-validation";
import { and, eq, isNotNull, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireUserMutation(req);
  if (!auth.ok) return auth.response;
  const body = await parseSafeJsonBody(req, 2048);
  if (!body.ok) return body.response;
  const parsed = totpCodeSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: "Enter your current six-digit authenticator code." }, { status: 400 });
  const [factor] = await db.select().from(mfaAuthenticators)
    .where(and(eq(mfaAuthenticators.userId, auth.user.id), eq(mfaAuthenticators.pending, false), isNotNull(mfaAuthenticators.enabledAt))).limit(1);
  if (!factor) return Response.json({ error: "Authenticator MFA is not enabled." }, { status: 409 });
  const verdict = await verifyFreshTotp({ secret: decryptTotpSecret(factor), token: parsed.data.code, lastAcceptedStep: factor.lastAcceptedStep });
  if (!verdict.valid || verdict.step === null) return Response.json({ error: "Authenticator code was not accepted." }, { status: 401 });
  const [updated] = await db.update(mfaAuthenticators).set({ lastAcceptedStep: verdict.step }).where(and(eq(mfaAuthenticators.id, factor.id), sql`${mfaAuthenticators.lastAcceptedStep} IS NULL OR ${mfaAuthenticators.lastAcceptedStep} < ${verdict.step}`)).returning({ id: mfaAuthenticators.id });
  if (!updated) return Response.json({ error: "This code has already been used." }, { status: 401 });
  const verifiedAt = new Date();
  await db.update(authSessions).set({ mfaVerifiedAt: verifiedAt }).where(eq(authSessions.tokenHash, auth.tokenHash));
  await recordSecurityEvent({ req, userId: auth.user.id, email: auth.user.email, eventType: "mfa.stepup_success", classification: "mfa", severity: "info", outcome: "success", reason: "Customer completed recent MFA step-up verification." });
  return Response.json({ ok: true, verifiedAt: verifiedAt.toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
