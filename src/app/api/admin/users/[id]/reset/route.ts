import { db } from "@/db";
import { passwordResetTokens, users } from "@/db/schema";
import { buildAuthLinkEmail, emailDeliveryConfigured, getAuthPublicOrigin, makeIdempotencyKey, sendAuthEmail } from "@/lib/email";
import { requireOwnerStepUp } from "@/lib/auth";
import { randomOpaqueToken, sha256Hex } from "@/lib/passwords";
import { recordAuditLog } from "@/lib/audit";
import { recordSecurityEvent } from "@/lib/security-events";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireOwnerStepUp(req);
  if (!auth.ok) return auth.response;
  const origin = getAuthPublicOrigin();
  if (!emailDeliveryConfigured() || !origin) return Response.json({ error: "Transactional email provider is not configured." }, { status: 503 });
  const id = Number((await context.params).id);
  if (!Number.isSafeInteger(id) || id < 1) return Response.json({ error: "Invalid account ID." }, { status: 400 });
  try {
    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!user || user.status !== "active" || !user.emailVerifiedAt || !user.passwordHash) return Response.json({ error: "Eligible verified password account not found." }, { status: 404 });
    const token = randomOpaqueToken(32);
    const [reset] = await db.insert(passwordResetTokens).values({ userId: id, tokenHash: sha256Hex(token), expiresAt: new Date(Date.now() + 15 * 60 * 1000), requestedIp: "unknown" }).returning({ id: passwordResetTokens.id });
    const link = new URL("/account?mode=reset", origin); link.searchParams.set("token", token);
    const email = buildAuthLinkEmail({ displayName: user.displayName, actionUrl: link.toString(), action: "reset", expiresMinutes: 15 });
    const sent = await sendAuthEmail({ recipient: user.email, ...email, eventType: "admin.password_reset", idempotencyKey: makeIdempotencyKey("admin-password-reset", reset.id) });
    if (!sent.sent) { await db.delete(passwordResetTokens).where(eq(passwordResetTokens.id, reset.id)); return Response.json({ error: "Password reset email could not be delivered." }, { status: 503 }); }
    await recordAuditLog({ actor: auth.owner.email, action: "admin.password_reset_requested", entityType: "user", entityId: id, summary: `Sent a password reset link to verified customer ${user.email}` });
    await recordSecurityEvent({ req, ownerUserId: auth.owner.id, userId: id, email: user.email, eventType: "admin.password_reset", classification: "account_recovery", severity: "warning", outcome: "success", reason: "Administrator initiated a single-use emailed password reset." });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Unable to trigger password recovery." }, { status: 500 });
  }
}
