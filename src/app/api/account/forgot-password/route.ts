import { db } from "@/db";
import { passwordResetTokens, users } from "@/db/schema";
import { buildAuthLinkEmail, emailDeliveryConfigured, getAuthPublicOrigin, makeIdempotencyKey, sendAuthEmail } from "@/lib/email";
import { randomOpaqueToken, sha256Hex } from "@/lib/passwords";
import { checkClientIpRateLimit, checkRateLimitKey } from "@/lib/rate-limit";
import { recordSecurityEvent } from "@/lib/security-events";
import { parseSafeJsonBody } from "@/lib/security";
import { passwordResetRequestSchema } from "@/lib/account-validation";
import { and, eq, gt, isNull } from "drizzle-orm";

export const dynamic = "force-dynamic";
const GENERIC = "If an eligible account exists for this address, password reset instructions will be sent.";

export async function POST(req: Request) {
  const limit = await checkClientIpRateLimit(req, "account:password-reset", 4, 60 * 60 * 1000);
  if (!limit.ok) return limit.response;
  const body = await parseSafeJsonBody(req, 4 * 1024);
  if (!body.ok) return body.response;
  const parsed = passwordResetRequestSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  const appOrigin = getAuthPublicOrigin();
  if (!emailDeliveryConfigured() || !appOrigin) return Response.json({ ok: true, message: GENERIC }, { status: 202 });

  const email = parsed.data.email.toLowerCase();
  const emailLimit = await checkRateLimitKey(`account:password-reset:${email}`, 4, 60 * 60 * 1000);
  if (!emailLimit.ok) return emailLimit.response;
  try {
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || user.status !== "active" || !user.emailVerifiedAt || !user.passwordHash) {
      return Response.json({ ok: true, message: GENERIC }, { status: 202 });
    }
    const pending = await db.select({ id: passwordResetTokens.id }).from(passwordResetTokens)
      .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.consumedAt), gt(passwordResetTokens.expiresAt, new Date()))).limit(1);
    if (pending.length) return Response.json({ ok: true, message: GENERIC }, { status: 202 });

    const token = randomOpaqueToken(32);
    const [reset] = await db.insert(passwordResetTokens).values({ userId: user.id, tokenHash: sha256Hex(token), expiresAt: new Date(Date.now() + 15 * 60 * 1000), requestedIp: "unknown" }).returning({ id: passwordResetTokens.id });
    const link = new URL("/account/reset-password", appOrigin);
    link.searchParams.set("token", token);
    const content = buildAuthLinkEmail({ displayName: user.displayName, actionUrl: link.toString(), action: "reset", expiresMinutes: 15 });
    await sendAuthEmail({ recipient: user.email, ...content, eventType: "account.password_reset", idempotencyKey: makeIdempotencyKey("password-reset", reset.id) });
    await recordSecurityEvent({ req, userId: user.id, email, eventType: "password.reset_requested", classification: "account_recovery", severity: "warning", outcome: "success", reason: "Password recovery was requested." });
  } catch {
    // Intentionally return the same response to avoid email/account enumeration.
  }
  return Response.json({ ok: true, message: GENERIC }, { status: 202 });
}
