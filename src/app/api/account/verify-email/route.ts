import { db } from "@/db";
import { emailVerificationTokens, users } from "@/db/schema";
import { createUserSession } from "@/lib/auth-user";
import { sha256Hex } from "@/lib/passwords";
import { verifyCodeHash, MAX_VERIFICATION_ATTEMPTS, VERIFICATION_CODE_TTL_MS } from "@/lib/email-verification";
import { recordSecurityEvent } from "@/lib/security-events";
import { checkClientIpRateLimit, checkRateLimitKey } from "@/lib/rate-limit";
import { parseSafeJsonBody, verifySameOrigin } from "@/lib/security";
import { verifyEmailSchema } from "@/lib/account-validation";
import { and, desc, eq, gt, isNull } from "drizzle-orm";

export const dynamic = "force-dynamic";
const INVALID_MESSAGE = "This verification code or link is invalid, expired, or already used.";

export async function POST(req: Request) {
  const origin = verifySameOrigin(req);
  if (!origin.ok) return origin.response;
  const limited = await checkClientIpRateLimit(req, "account:verify-email", 12, 15 * 60 * 1000);
  if (!limited.ok) return limited.response;
  const body = await parseSafeJsonBody(req, 4 * 1024);
  if (!body.ok) return body.response;
  const parsed = verifyEmailSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: INVALID_MESSAGE }, { status: 400 });

  const codePayload = "code" in parsed.data ? parsed.data : null;
  const isCode = Boolean(codePayload);
  if (codePayload) {
    const email = codePayload.email.toLowerCase();
    const accountLimit = await checkRateLimitKey(`account:verify-code:${email}`, 8, 15 * 60 * 1000);
    if (!accountLimit.ok) return accountLimit.response;
  }

  try {
    const result = await db.transaction(async (tx) => {
      let token: typeof emailVerificationTokens.$inferSelect | undefined;
      if (codePayload) {
        const [account] = await tx.select().from(users).where(eq(users.email, codePayload.email.toLowerCase())).limit(1);
        if (!account) return null;
        [token] = await tx.select().from(emailVerificationTokens)
          .where(and(
            eq(emailVerificationTokens.userId, account.id),
            isNull(emailVerificationTokens.consumedAt),
            gt(emailVerificationTokens.expiresAt, new Date()),
          ))
          .orderBy(desc(emailVerificationTokens.createdAt))
          .limit(1)
          .for("update");
      } else {
        [token] = await tx.select().from(emailVerificationTokens)
          .where(and(
            eq(emailVerificationTokens.tokenHash, sha256Hex("token" in parsed.data ? parsed.data.token : "")),
            isNull(emailVerificationTokens.consumedAt),
            gt(emailVerificationTokens.expiresAt, new Date()),
          ))
          .limit(1)
          .for("update");
      }
      if (!token || token.attempts >= MAX_VERIFICATION_ATTEMPTS) return null;

      if (codePayload) {
        const tooOld = Date.now() - token.createdAt.getTime() > VERIFICATION_CODE_TTL_MS;
        const codeMatches = !tooOld && token.codeHash && verifyCodeHash(codePayload.code, token.codeHash);
        if (!codeMatches) {
          const nextAttempts = token.attempts + 1;
          await tx.update(emailVerificationTokens)
            .set({
              attempts: nextAttempts,
              consumedAt: nextAttempts >= MAX_VERIFICATION_ATTEMPTS ? new Date() : null,
            })
            .where(eq(emailVerificationTokens.id, token.id));
          return { error: "incorrect_code" as const };
        }
      }

      const now = new Date();
      const [consumed] = await tx.update(emailVerificationTokens)
        .set({ consumedAt: now })
        .where(and(
          eq(emailVerificationTokens.id, token.id),
          isNull(emailVerificationTokens.consumedAt),
          gt(emailVerificationTokens.expiresAt, now),
        ))
        .returning({ userId: emailVerificationTokens.userId });
      if (!consumed) return null;

      // Invalidate all other outstanding verification tokens for this user.
      await tx.update(emailVerificationTokens)
        .set({ consumedAt: now })
        .where(and(eq(emailVerificationTokens.userId, consumed.userId), isNull(emailVerificationTokens.consumedAt)));

      const [activated] = await tx.update(users)
        .set({ status: "active", emailVerifiedAt: now, failedLoginCount: 0, lockedUntil: null, updatedAt: now })
        .where(eq(users.id, consumed.userId))
        .returning({ id: users.id });
      return activated ? { userId: activated.id } : null;
    });

    if (!result) return Response.json({ error: INVALID_MESSAGE }, { status: 400 });
    if ("error" in result) {
      await recordSecurityEvent({ req, eventType: "account.verification_failed", classification: "authentication_failure", severity: "warning", outcome: "failure", reason: "An email verification code did not match or had expired." });
      return Response.json({ error: INVALID_MESSAGE }, { status: 400 });
    }

    const session = await createUserSession(result.userId, req);
    await recordSecurityEvent({ req, userId: result.userId, eventType: "account.email_verified", classification: "account_lifecycle", severity: "info", outcome: "success", reason: `Customer proved control of the registered email address using ${isCode ? "a numeric verification code" : "a verification link"}.` });
    return Response.json({ ok: true, verified: true, csrfToken: session.csrfToken }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    console.error("Email verification failed (token/code redacted).");
    return Response.json({ error: "Unable to verify this email right now." }, { status: 500 });
  }
}
