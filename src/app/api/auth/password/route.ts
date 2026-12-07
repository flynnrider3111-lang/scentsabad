import { db } from "@/db";
import { ownerPasswordHistory, ownerUsers } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { createOwnerSession, destroyOwnerSession, requireOwnerStepUp, revokeOtherOwnerSessions } from "@/lib/auth";
import { buildSecurityAlertEmail, emailDeliveryConfigured, makeIdempotencyKey, sendAuthEmail } from "@/lib/email";
import { hashPassword, verifyPasswordConstantTime } from "@/lib/passwords";
import { parseSafeJsonBody } from "@/lib/security";
import { recordSecurityEvent } from "@/lib/security-events";
import { passwordUpdateSchema } from "@/lib/validation";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  const auth = await requireOwnerStepUp(req);
  if (!auth.ok) return auth.response;
  const body = await parseSafeJsonBody(req, 8 * 1024);
  if (!body.ok) return body.response;
  const parsed = passwordUpdateSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message || "Invalid input." }, { status: 400 });

  try {
    const [owner] = await db.select().from(ownerUsers).where(eq(ownerUsers.id, auth.owner.id)).limit(1);
    if (!owner || !owner.isActive || !owner.isVerified || !await verifyPasswordConstantTime(parsed.data.currentPassword, owner.passwordHash)) {
      return Response.json({ error: "Current credentials could not be verified." }, { status: 400 });
    }

    const nextEmail = parsed.data.newEmail?.toLowerCase() ?? owner.email;
    if (parsed.data.newPassword) {
      const prefix = nextEmail.split("@")[0].toLowerCase();
      if (parsed.data.newPassword.toLowerCase().includes(prefix)) return Response.json({ error: "Password must not contain your email username." }, { status: 400 });
      const history = await db.select({ passwordHash: ownerPasswordHistory.passwordHash }).from(ownerPasswordHistory)
        .where(eq(ownerPasswordHistory.ownerUserId, owner.id)).orderBy(desc(ownerPasswordHistory.createdAt)).limit(5);
      for (const oldHash of [owner.passwordHash, ...history.map((h) => h.passwordHash)]) {
        if (await verifyPasswordConstantTime(parsed.data.newPassword, oldHash)) return Response.json({ error: "Choose a password that has not been used recently." }, { status: 400 });
      }
    }

    const updates: Partial<typeof ownerUsers.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.newEmail) updates.email = nextEmail;
    if (parsed.data.newName) updates.name = parsed.data.newName;
    if (parsed.data.newPassword) {
      updates.passwordHash = await hashPassword(parsed.data.newPassword);
      updates.passwordChangedAt = new Date();
    }
    if (!Object.keys(updates).some((key) => key !== "updatedAt")) return Response.json({ ok: true, owner: auth.owner });

    const [updated] = await db.transaction(async (tx) => {
      if (parsed.data.newPassword) await tx.insert(ownerPasswordHistory).values({ ownerUserId: owner.id, passwordHash: owner.passwordHash });
      return tx.update(ownerUsers).set(updates).where(eq(ownerUsers.id, owner.id)).returning({ id: ownerUsers.id, email: ownerUsers.email, name: ownerUsers.name, role: ownerUsers.role });
    });

    // Rotate all devices, then issue a fresh session with recent MFA proof.
    await revokeOtherOwnerSessions(owner.id);
    await destroyOwnerSession();
    const fresh = await createOwnerSession(owner.id, req, { mfaVerified: true });
    await recordAuditLog({ actor: updated.email, action: "auth.credentials_rotated", entityType: "security", entityId: updated.id, summary: "Owner credentials changed; active device sessions rotated." });
    await recordSecurityEvent({ req, ownerUserId: updated.id, email: updated.email, eventType: "owner.credentials_changed", classification: "account_security", severity: "high", outcome: "success", reason: "Administrator credentials updated and sessions rotated." });

    if (emailDeliveryConfigured()) {
      const alert = buildSecurityAlertEmail({ displayName: updated.name, event: "Administrator sign-in credentials changed and previous device sessions were signed out.", occurredAt: new Date() });
      await sendAuthEmail({ recipient: updated.email, ...alert, eventType: "owner.credentials_changed", idempotencyKey: makeIdempotencyKey("owner-credentials-changed", updated.id) });
    }
    return Response.json({ ok: true, owner: updated, csrfToken: fresh.csrfToken }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "23505") return Response.json({ error: "That email is already in use." }, { status: 409 });
    console.error("Owner credential update failed.");
    return Response.json({ error: "Could not update owner credentials." }, { status: 500 });
  }
}
