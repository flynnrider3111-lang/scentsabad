import { db } from "@/db";
import { emailVerificationTokens, roles, userPasswordHistory, users } from "@/db/schema";
import { buildAuthLinkEmail, emailDeliveryConfigured, getVerificationOrigin, isPreviewEmailMode, makeIdempotencyKey, sendAuthEmail } from "@/lib/email";
import { hashPassword, randomOpaqueToken, sha256Hex } from "@/lib/passwords";
import { createVerificationCode, VERIFICATION_LINK_TTL_MS } from "@/lib/email-verification";
import { issueVerificationToken } from "@/lib/issue-verification-token";
import { checkClientIpRateLimit, checkRateLimitKey } from "@/lib/rate-limit";
import { recordSecurityEvent } from "@/lib/security-events";
import { parseSafeJsonBody, verifySameOrigin } from "@/lib/security";
import { registrationSchema } from "@/lib/account-validation";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
const GENERIC_MESSAGE = "If this address can be registered, a verification code has been sent to your email.";

export async function POST(req: Request) {
  const origin = verifySameOrigin(req);
  if (!origin.ok) return origin.response;
  const limit = await checkClientIpRateLimit(req, "account:register", 5, 60 * 60 * 1000);
  if (!limit.ok) return limit.response;
  const appOrigin = getVerificationOrigin(req);
  const preview = isPreviewEmailMode();
  if ((!preview && !emailDeliveryConfigured()) || !appOrigin) {
    return Response.json({ error: "Verification email is not configured on this store yet. Please contact the store administrator." }, { status: 503 });
  }
  const body = await parseSafeJsonBody(req, 8 * 1024);
  if (!body.ok) return body.response;
  const parsed = registrationSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message || "Invalid registration details." }, { status: 400 });

  const email = parsed.data.email.toLowerCase();
  const emailLimit = await checkRateLimitKey(`account:register:${email}`, 4, 60 * 60 * 1000);
  if (!emailLimit.ok) return emailLimit.response;

  try {
    // Argon2 hashing and pepper lookups can fail (native module missing or a
    // production secret not configured). Keeping them inside the handler means
    // the client always receives JSON instead of an HTML error page.
    const passwordHash = await hashPassword(parsed.data.password);
    const rawToken = randomOpaqueToken(32);
    const tokenHash = sha256Hex(rawToken);
    const verification = createVerificationCode();
    const expiresAt = new Date(Date.now() + VERIFICATION_LINK_TTL_MS);
    const [customerRole] = await db.select({ slug: roles.slug }).from(roles).where(eq(roles.slug, "customer")).limit(1);
    if (!customerRole) return Response.json({ error: "Account registration is not initialized." }, { status: 503 });

    const result = await db.transaction(async (tx) => {
      const existing = await tx.select({ id: users.id, status: users.status, displayName: users.displayName }).from(users).where(eq(users.email, email)).limit(1);
      // Return the same generic response for an existing email, without leaking account presence.
      if (existing.length) return { duplicate: true as const, id: existing[0].id, status: existing[0].status, displayName: existing[0].displayName };
      const [user] = await tx.insert(users).values({
        email,
        displayName: parsed.data.displayName,
        passwordHash,
        role: "customer",
        status: "pending_verification",
      }).returning({ id: users.id });
      await tx.insert(emailVerificationTokens).values({
        userId: user.id,
        tokenHash,
        codeHash: verification.codeHash,
        attempts: 0,
        expiresAt,
      });
      await tx.insert(userPasswordHistory).values({ userId: user.id, passwordHash });
      return { duplicate: false as const, id: user.id };
    });

    if (result.duplicate && result.status === "pending_verification") {
      // The first attempt may have failed delivery. Rotate its code rather than
      // leaving the customer stranded with an unverifiable pending account.
      const fresh = await issueVerificationToken(result.id);
      if (preview) {
        return Response.json({
          ok: true,
          message: "Your pending account is ready for verification. No email was sent; use the fresh preview code shown below.",
          verificationRequired: true,
          deliveryMode: "preview",
          previewVerificationCode: fresh.code,
        }, { status: 202 });
      }

      const retryUrl = new URL("/account/verify", appOrigin);
      retryUrl.searchParams.set("token", fresh.rawToken);
      const retryEmail = buildAuthLinkEmail({
        displayName: result.displayName,
        actionUrl: retryUrl.toString(),
        action: "verify",
        expiresMinutes: Math.round(VERIFICATION_LINK_TTL_MS / 60000),
        verificationCode: fresh.code,
      });
      const retryDelivery = await sendAuthEmail({
        recipient: email,
        ...retryEmail,
        eventType: "account.verify",
        idempotencyKey: makeIdempotencyKey("account-verify", result.id),
      });
      if (!retryDelivery.sent) {
        return Response.json({ error: "The verification email could not be delivered. Please try again or contact the store administrator.", code: "EMAIL_DELIVERY_FAILED", verificationRequired: true }, { status: 503 });
      }
      return Response.json({ ok: true, message: GENERIC_MESSAGE, verificationRequired: true }, { status: 202 });
    }

    if (result.duplicate) return Response.json({ ok: true, message: GENERIC_MESSAGE, verificationRequired: true }, { status: 202 });

    if (preview) {
      await recordSecurityEvent({
        req,
        userId: result.id,
        email,
        eventType: "account.preview_verification_issued",
        classification: "sandbox_preview",
        severity: "info",
        outcome: "success",
        reason: "Sandbox preview code issued; no external email was sent.",
      });
      return Response.json({
        ok: true,
        message: "Preview account created. No email was sent; use the preview verification code shown below.",
        verificationRequired: true,
        deliveryMode: "preview",
        previewVerificationCode: verification.code,
      }, { status: 202 });
    }

    const url = new URL("/account/verify", appOrigin);
    url.searchParams.set("token", rawToken);
    const emailContent = buildAuthLinkEmail({
      displayName: parsed.data.displayName,
      actionUrl: url.toString(),
      action: "verify",
      expiresMinutes: Math.round(VERIFICATION_LINK_TTL_MS / 60000),
      verificationCode: verification.code,
    });
    const delivery = await sendAuthEmail({
      recipient: email,
      ...emailContent,
      eventType: "account.verify",
      idempotencyKey: makeIdempotencyKey("account-verify", result.id),
    });

    await recordSecurityEvent({
      req,
      userId: result.id,
      email,
      eventType: delivery.sent ? "account.registration_requested" : "account.email_delivery_failed",
      classification: delivery.sent ? "account_lifecycle" : "email_delivery",
      severity: delivery.sent ? "info" : "warning",
      outcome: delivery.sent ? "success" : "failure",
      reason: delivery.sent
        ? "Customer registered; a hashed verification token and six-digit code were issued and delivered."
        : "Customer registered, but the verification email provider did not accept delivery.",
    });
    if (!delivery.sent) {
      return Response.json({
        error: "Your account is pending verification, but the verification email could not be delivered. Please use Resend verification email or contact the store administrator.",
        code: "EMAIL_DELIVERY_FAILED",
        verificationRequired: true,
      }, { status: 503 });
    }
    return Response.json({ ok: true, message: GENERIC_MESSAGE, verificationRequired: true }, { status: 202 });
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "23505") {
      return Response.json({ ok: true, message: GENERIC_MESSAGE, verificationRequired: true }, { status: 202 });
    }
    console.error("Account registration failed (sensitive data redacted).");
    return Response.json({ error: "Unable to create your account right now." }, { status: 500 });
  }
}
