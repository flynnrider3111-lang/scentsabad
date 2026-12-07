import { db } from "@/db";
import { ensureSeeded } from "@/db/bootstrap";
import { ownerPasswordHistory, ownerSessions, ownerUsers } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { createOwnerSession } from "@/lib/auth";
import { ownerBootstrapSchema } from "@/lib/account-validation";
import { hashPassword, safeEqualString } from "@/lib/passwords";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/rate-limit";
import { recordSecurityEvent } from "@/lib/security-events";
import { parseSafeJsonBody } from "@/lib/security";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const limit = await checkRateLimit(req, "owner:bootstrap", 5, 60 * 60 * 1000);
  if (!limit.ok) return limit.response;
  const bodyResult = await parseSafeJsonBody(req, 8 * 1024);
  if (!bodyResult.ok) return bodyResult.response;
  const parsed = ownerBootstrapSchema.safeParse(bodyResult.data);
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message || "Invalid setup details." }, { status: 400 });

  const secret = process.env.OWNER_BOOTSTRAP_TOKEN || "";
  if (secret.length < 32 || !/^[a-f0-9]{64}$/i.test(process.env.MFA_ENCRYPTION_KEY || "")) {
    return Response.json({ error: "Secure first-owner provisioning is not configured." }, { status: 503 });
  }
  if (!safeEqualString(parsed.data.bootstrapToken, secret)) {
    await recordSecurityEvent({ req, email: parsed.data.email, eventType: "admin.bootstrap_rejected", classification: "privilege_escalation", severity: "high", outcome: "blocked", reason: "Invalid one-time deployment bootstrap secret." });
    return Response.json({ error: "Invalid setup credentials." }, { status: 401 });
  }

  try {
    await ensureSeeded();
    const passwordHash = await hashPassword(parsed.data.password);
    const result = await db.transaction(async (tx) => {
      // This is one-shot. FOR UPDATE serializes concurrent first-owner setup attempts.
      const active = await tx.select({ id: ownerUsers.id }).from(ownerUsers)
        .where(eq(ownerUsers.isActive, true)).limit(1).for("update");
      if (active.length) return null;

      const [oldOwner] = await tx.select().from(ownerUsers).orderBy(ownerUsers.id).limit(1).for("update");
      if (oldOwner) {
        const [updated] = await tx.update(ownerUsers).set({
          email: parsed.data.email.toLowerCase(),
          name: parsed.data.displayName,
          passwordHash,
          role: "owner",
          isActive: true,
          isVerified: true,
          mfaRequired: true,
          passwordChangedAt: new Date(),
          updatedAt: new Date(),
        }).where(eq(ownerUsers.id, oldOwner.id)).returning({
          id: ownerUsers.id, email: ownerUsers.email, name: ownerUsers.name, role: ownerUsers.role,
        });
        await tx.insert(ownerPasswordHistory).values({ ownerUserId: oldOwner.id, passwordHash });
        await tx.delete(ownerSessions).where(eq(ownerSessions.userId, oldOwner.id));
        return updated;
      }

      const [created] = await tx.insert(ownerUsers).values({
        email: parsed.data.email.toLowerCase(),
        name: parsed.data.displayName,
        passwordHash,
        role: "owner",
        isActive: true,
        isVerified: true,
        mfaRequired: true,
        passwordChangedAt: new Date(),
      }).returning({ id: ownerUsers.id, email: ownerUsers.email, name: ownerUsers.name, role: ownerUsers.role });
      await tx.insert(ownerPasswordHistory).values({ ownerUserId: created.id, passwordHash });
      return created;
    });

    if (!result) return Response.json({ error: "First-owner setup is already complete." }, { status: 409 });
    const session = await createOwnerSession(result.id, req, { mfaVerified: false });
    await recordAuditLog({ actor: result.email, action: "auth.owner_bootstrapped", entityType: "owner", entityId: result.id, summary: "First administrator provisioned with a one-time deployment secret; MFA enrollment required." });
    await recordSecurityEvent({ req, ownerUserId: result.id, email: result.email, eventType: "admin.provisioned", classification: "administrator_provisioning", severity: "high", outcome: "success", reason: "One-time owner bootstrap completed; required MFA enrollment is pending." });

    return Response.json({ authenticated: true, mfaSetupRequired: true, csrfToken: session.csrfToken, owner: result }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "23505") return Response.json({ error: "That email is already assigned." }, { status: 409 });
    console.error("First-owner bootstrap failed.");
    return Response.json({ error: "Secure owner setup failed." }, { status: 500 });
  }
}
