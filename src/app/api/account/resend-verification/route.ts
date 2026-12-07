import { db } from "@/db";
import { emailVerificationTokens, users } from "@/db/schema";
import { buildAuthLinkEmail, emailDeliveryConfigured, getVerificationOrigin, isPreviewEmailMode, makeIdempotencyKey, sendAuthEmail } from "@/lib/email";
import { randomOpaqueToken, sha256Hex } from "@/lib/passwords";
import { createVerificationCode, VERIFICATION_LINK_TTL_MS } from "@/lib/email-verification";
import { checkClientIpRateLimit, checkRateLimitKey } from "@/lib/rate-limit";
import { recordSecurityEvent } from "@/lib/security-events";
import { parseSafeJsonBody, verifySameOrigin } from "@/lib/security";
import { resendVerificationSchema } from "@/lib/account-validation";
import { and, eq, gt, isNull, ne } from "drizzle-orm";

export const dynamic = "force-dynamic";
const GENERIC = "If an unverified account uses this address, a new verification code will be sent.";

export async function POST(req: Request) {
  const origin = verifySameOrigin(req);
  if (!origin.ok) return origin.response;
  const limit = await checkClientIpRateLimit(req, "account:resend-verification", 4, 60 * 60 * 1000);
  if (!limit.ok) return limit.response;
  const body = await parseSafeJsonBody(req, 4 * 1024);
  if (!body.ok) return body.response;
  const parsed = resendVerificationSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  const appOrigin = getVerificationOrigin(req);
  const preview = isPreviewEmailMode();
  if ((!preview && !emailDeliveryConfigured()) || !appOrigin) {
    return Response.json({ error: "Verification email is not configured on this store yet. Please contact the store administrator." }, { status: 503 });
  }
  const email = parsed.data.email.toLowerCase();
  const emailLimit = await checkRateLimitKey(`account:resend-verification:${email}`, 3, 30 * 60 * 1000);
  if (!emailLimit.ok) return emailLimit.response;

  try {
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || user.emailVerifiedAt || user.status === "suspended") return Response.json({ ok: true, message: GENERIC }, { status: 202 });
    const pending = await db.select({ id: emailVerificationTokens.id }).from(emailVerificationTokens)
      .where(and(eq(emailVerificationTokens.userId, user.id), isNull(emailVerificationTokens.consumedAt), gt(emailVerificationTokens.expiresAt, new Date()))).limit(1);
    // An already-issued token is reusable until expiry; do not spam the inbox.
    if (pending.length && !preview) return Response.json({ ok: true, message: GENERIC }, { status: 202 });

    const rawToken = randomOpaqueToken(32);
    const verification = createVerificationCode();
    const [row] = await db.insert(emailVerificationTokens).values({
      userId: user.id,
      tokenHash: sha256Hex(rawToken),
      codeHash: verification.codeHash,
      attempts: 0,
      expiresAt: new Date(Date.now() + VERIFICATION_LINK_TTL_MS),
    }).returning({ id: emailVerificationTokens.id });

    // Rotate any other outstanding verification links/codes for this account.
    await db.update(emailVerificationTokens)
      .set({ consumedAt: new Date() })
      .where(and(eq(emailVerificationTokens.userId, user.id), isNull(emailVerificationTokens.consumedAt), ne(emailVerificationTokens.id, row.id)));

    const link = new URL("/account/verify", appOrigin);
    link.searchParams.set("token", rawToken);
    if (preview) {
      await recordSecurityEvent({ req, userId: user.id, email: user.email, eventType: "account.preview_verification_resent", classification: "sandbox_preview", severity: "info", outcome: "success", reason: "A fresh preview verification code was issued; no external email was sent." });
      return Response.json({ ok: true, message: "A new preview code was generated. No email was sent.", verificationRequired: true, deliveryMode: "preview", previewVerificationCode: verification.code }, { status: 202 });
    }

    const content = buildAuthLinkEmail({
      displayName: user.displayName,
      actionUrl: link.toString(),
      action: "verify",
      expiresMinutes: Math.round(VERIFICATION_LINK_TTL_MS / 60000),
      verificationCode: verification.code,
    });
    const delivery = await sendAuthEmail({ recipient: user.email, ...content, eventType: "account.verify", idempotencyKey: makeIdempotencyKey("verify", row.id) });
    if (!delivery.sent) {
      // Do not leave a valid token that the customer never received.
      await db.update(emailVerificationTokens).set({ consumedAt: new Date() }).where(eq(emailVerificationTokens.id, row.id));
      return Response.json({ error: "The verification email could not be delivered. Please try again later or contact the store administrator." }, { status: 503 });
    }
    await recordSecurityEvent({ req, userId: user.id, eventType: "account.verification_resent", classification: "account_lifecycle", severity: "info", reason: "A new hashed verification token and six-digit code were issued and delivered." });
  } catch {
    return Response.json({ error: "Unable to resend the verification email right now." }, { status: 500 });
  }
  return Response.json({ ok: true, message: GENERIC, verificationRequired: true }, { status: 202 });
}
