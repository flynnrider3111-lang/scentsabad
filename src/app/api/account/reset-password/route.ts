import { db } from "@/db";
import { authSessions, passwordResetTokens, userPasswordHistory, users } from "@/db/schema";
import { buildSecurityAlertEmail, emailDeliveryConfigured, makeIdempotencyKey, sendAuthEmail } from "@/lib/email";
import { hashPassword, sha256Hex, verifyPasswordConstantTime } from "@/lib/passwords";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordSecurityEvent } from "@/lib/security-events";
import { parseSafeJsonBody } from "@/lib/security";
import { passwordResetCompleteSchema } from "@/lib/account-validation";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const limit = await checkRateLimit(req, "account:password-reset-complete", 8, 15 * 60 * 1000);
  if (!limit.ok) return limit.response;
  const body = await parseSafeJsonBody(req, 8 * 1024);
  if (!body.ok) return body.response;
  const parsed = passwordResetCompleteSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message || "Invalid reset request." }, { status: 400 });

  try {
    const tokenHash = sha256Hex(parsed.data.token);
    const passwordHash = await hashPassword(parsed.data.password);
    const completed = await db.transaction(async (tx) => {
      const [token] = await tx.select().from(passwordResetTokens)
        .where(and(eq(passwordResetTokens.tokenHash, tokenHash), isNull(passwordResetTokens.consumedAt), gt(passwordResetTokens.expiresAt, new Date())))
        .limit(1).for("update");
      if (!token) return null;
      const [user] = await tx.select().from(users).where(eq(users.id, token.userId)).limit(1).for("update");
      if (!user || user.status !== "active" || !user.emailVerifiedAt) return null;
      const emailPrefix = user.email.split("@")[0].toLowerCase();
      if (parsed.data.password.toLowerCase().includes(emailPrefix)) throw new Error("PASSWORD_CONTAINS_EMAIL");
      const history = await tx.select({ passwordHash: userPasswordHistory.passwordHash }).from(userPasswordHistory)
        .where(eq(userPasswordHistory.userId, user.id)).orderBy(desc(userPasswordHistory.createdAt)).limit(5);
      for (const oldHash of [user.passwordHash, ...history.map((h) => h.passwordHash)].filter((v): v is string => Boolean(v))) {
        if (await verifyPasswordConstantTime(parsed.data.password, oldHash)) throw new Error("PASSWORD_REUSED");
      }
      const [consumed] = await tx.update(passwordResetTokens).set({ consumedAt: new Date() })
        .where(and(eq(passwordResetTokens.id, token.id), isNull(passwordResetTokens.consumedAt), gt(passwordResetTokens.expiresAt, new Date())))
        .returning({ id: passwordResetTokens.id });
      if (!consumed) return null;
      await tx.insert(userPasswordHistory).values({ userId: user.id, passwordHash: user.passwordHash! });
      await tx.update(users).set({ passwordHash, passwordChangedAt: new Date(), failedLoginCount: 0, lockedUntil: null, updatedAt: new Date() }).where(eq(users.id, user.id));
      await tx.delete(authSessions).where(eq(authSessions.userId, user.id));
      return user;
    });
    if (!completed) return Response.json({ error: "Reset link is invalid, expired, already used, or the account is inactive." }, { status: 400 });
    await recordSecurityEvent({ req, userId: completed.id, email: completed.email, eventType: "password.reset_completed", classification: "account_recovery", severity: "high", outcome: "success", reason: "Customer password reset succeeded and all active sessions were revoked." });

    if (emailDeliveryConfigured()) {
      const notice = buildSecurityAlertEmail({ displayName: completed.displayName, event: "Your account password was changed. All other active sessions were signed out.", occurredAt: new Date() });
      await sendAuthEmail({ recipient: completed.email, ...notice, eventType: "account.password_changed", idempotencyKey: makeIdempotencyKey("password-changed", completed.id) });
    }
    return Response.json({ ok: true, message: "Password changed. Sign in using your new credentials." });
  } catch (err) {
    if (err instanceof Error && err.message === "PASSWORD_REUSED") return Response.json({ error: "Choose a password you have not used recently." }, { status: 400 });
    if (err instanceof Error && err.message === "PASSWORD_CONTAINS_EMAIL") return Response.json({ error: "Password must not contain your email username." }, { status: 400 });
    console.error("Password recovery completion failed (sensitive values redacted).");
    return Response.json({ error: "Unable to reset the password right now." }, { status: 500 });
  }
}
