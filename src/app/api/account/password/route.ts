import { db } from "@/db";
import { authSessions, userPasswordHistory, users } from "@/db/schema";
import { buildSecurityAlertEmail, emailDeliveryConfigured, makeIdempotencyKey, sendAuthEmail } from "@/lib/email";
import { requireUserStepUp, revokeAllUserSessions, createUserSession, destroyUserSession } from "@/lib/auth-user";
import { hashPassword, verifyPasswordConstantTime } from "@/lib/passwords";
import { recordSecurityEvent } from "@/lib/security-events";
import { parseSafeJsonBody } from "@/lib/security";
import { passwordUpdateSchema } from "@/lib/validation";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  const auth = await requireUserStepUp(req);
  if (!auth.ok) return auth.response;
  const body = await parseSafeJsonBody(req, 8 * 1024);
  if (!body.ok) return body.response;
  const parsed = passwordUpdateSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message || "Invalid input." }, { status: 400 });
  if (!parsed.data.newPassword) return Response.json({ error: "New password is required." }, { status: 400 });

  const [user] = await db.select().from(users).where(eq(users.id, auth.user.id)).limit(1);
  if (!user?.passwordHash || !await verifyPasswordConstantTime(parsed.data.currentPassword, user.passwordHash)) return Response.json({ error: "Current password could not be verified." }, { status: 400 });
  const prefix = user.email.split("@")[0].toLowerCase();
  if (parsed.data.newPassword.toLowerCase().includes(prefix)) return Response.json({ error: "Password must not contain your email username." }, { status: 400 });
  const history = await db.select({ passwordHash: userPasswordHistory.passwordHash }).from(userPasswordHistory).where(eq(userPasswordHistory.userId, user.id)).orderBy(desc(userPasswordHistory.createdAt)).limit(5);
  for (const old of [user.passwordHash, ...history.map((v) => v.passwordHash)]) if (await verifyPasswordConstantTime(parsed.data.newPassword, old)) return Response.json({ error: "Choose a password not used recently." }, { status: 400 });

  const nextHash = await hashPassword(parsed.data.newPassword);
  await db.transaction(async (tx) => {
    await tx.insert(userPasswordHistory).values({ userId: user.id, passwordHash: user.passwordHash! });
    await tx.update(users).set({ passwordHash: nextHash, passwordChangedAt: new Date(), updatedAt: new Date(), failedLoginCount: 0, lockedUntil: null }).where(eq(users.id, user.id));
    await tx.delete(authSessions).where(eq(authSessions.userId, user.id));
  });
  await destroyUserSession();
  const session = await createUserSession(user.id, req);
  await recordSecurityEvent({ req, userId: user.id, email: user.email, eventType: "password.changed", classification: "account_recovery", severity: "high", outcome: "success", reason: "User changed password; all former sessions were revoked." });
  if (emailDeliveryConfigured()) {
    const email = buildSecurityAlertEmail({ displayName: user.displayName, event: "Your password was changed and previous device sessions were signed out.", occurredAt: new Date() });
    await sendAuthEmail({ recipient: user.email, ...email, eventType: "account.password_changed", idempotencyKey: makeIdempotencyKey("password-change", user.id) });
  }
  return Response.json({ ok: true, user: auth.user, csrfToken: session.csrfToken }, { headers: { "Cache-Control": "no-store" } });
}
