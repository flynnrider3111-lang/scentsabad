import { db } from "@/db";
import { emailVerificationTokens } from "@/db/schema";
import { createVerificationCode, VERIFICATION_LINK_TTL_MS } from "@/lib/email-verification";
import { randomOpaqueToken, sha256Hex } from "@/lib/passwords";
import { and, eq, isNull } from "drizzle-orm";

/**
 * Atomically invalidate outstanding verification tokens and issue a fresh
 * six-digit code and backup link for an existing unverified account.
 * The caller remains responsible for delivering the code (or showing it only
 * in the explicitly labelled sandbox preview).
 */
export async function issueVerificationToken(userId: number) {
  const rawToken = randomOpaqueToken(32);
  const verification = createVerificationCode();
  const expiresAt = new Date(Date.now() + VERIFICATION_LINK_TTL_MS);

  return db.transaction(async (tx) => {
    await tx.update(emailVerificationTokens)
      .set({ consumedAt: new Date() })
      .where(and(
        eq(emailVerificationTokens.userId, userId),
        isNull(emailVerificationTokens.consumedAt)
      ));

    const [row] = await tx.insert(emailVerificationTokens).values({
      userId,
      tokenHash: sha256Hex(rawToken),
      codeHash: verification.codeHash,
      attempts: 0,
      expiresAt,
    }).returning({ id: emailVerificationTokens.id });

    return {
      id: row.id,
      rawToken,
      code: verification.code,
      expiresAt,
    };
  });
}
