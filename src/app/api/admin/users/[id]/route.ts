import { db } from "@/db";
import { authSessions, roles, securityEvents, users } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { requireOwnerStepUp } from "@/lib/auth";
import { recordSecurityEvent } from "@/lib/security-events";
import { parseSafeJsonBody } from "@/lib/security";
import { z } from "zod";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
const updateSchema = z.object({ status: z.enum(["active", "suspended"]).optional(), role: z.enum(["customer", "support"]).optional() }).strict().refine((v) => v.status !== undefined || v.role !== undefined);

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireOwnerStepUp(req);
  if (!auth.ok) return auth.response;
  const body = await parseSafeJsonBody(req, 4 * 1024);
  if (!body.ok) return body.response;
  const parsed = updateSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message || "Invalid account update." }, { status: 400 });
  const id = Number((await context.params).id);
  if (!Number.isSafeInteger(id) || id < 1) return Response.json({ error: "Invalid user ID." }, { status: 400 });
  try {
    const [old] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!old) return Response.json({ error: "Account not found." }, { status: 404 });
    if (parsed.data.role) {
      const [configured] = await db.select({ slug: roles.slug }).from(roles).where(eq(roles.slug, parsed.data.role)).limit(1);
      if (!configured) return Response.json({ error: "Role is not configured." }, { status: 400 });
    }
    const nextStatus = parsed.data.status ?? old.status;
    const [updated] = await db.transaction(async (tx) => {
      const result = await tx.update(users).set({ role: parsed.data.role ?? old.role, status: nextStatus, updatedAt: new Date() }).where(eq(users.id, id)).returning({ id: users.id, email: users.email, displayName: users.displayName, role: users.role, status: users.status, emailVerifiedAt: users.emailVerifiedAt });
      if (nextStatus === "suspended") await tx.delete(authSessions).where(eq(authSessions.userId, id));
      await tx.insert(securityEvents).values({ ownerUserId: auth.owner.id, userId: id, email: old.email, eventType: "account.admin_updated", classification: "account_management", severity: nextStatus === "suspended" ? "high" : "warning", outcome: "success", ipAddress: "unknown", userAgent: (req.headers.get("user-agent") || "").slice(0, 300), method: "PATCH", path: `/api/admin/users/${id}`, reason: `Owner changed account status to ${nextStatus}${parsed.data.role ? ` and role to ${parsed.data.role}` : ""}.`, metadata: { statusChanged: Boolean(parsed.data.status && parsed.data.status !== old.status), roleChanged: Boolean(parsed.data.role && parsed.data.role !== old.role) } });
      return result;
    });
    await recordAuditLog({ actor: auth.owner.email, action: "admin.user_updated", entityType: "user", entityId: id, summary: `Updated account status for ${old.email}` });
    return Response.json({ user: updated });
  } catch { return Response.json({ error: "Unable to update account." }, { status: 500 }); }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireOwnerStepUp(req);
  if (!auth.ok) return auth.response;
  const id = Number((await context.params).id);
  if (!Number.isSafeInteger(id) || id < 1) return Response.json({ error: "Invalid user ID." }, { status: 400 });
  try {
    const [target] = await db.select({ email: users.email }).from(users).where(eq(users.id, id)).limit(1);
    if (!target) return Response.json({ error: "Account not found." }, { status: 404 });
    await db.delete(authSessions).where(eq(authSessions.userId, id));
    await recordAuditLog({ actor: auth.owner.email, action: "admin.user_sessions_revoked", entityType: "user", entityId: id, summary: `Revoked all sessions for ${target.email}` });
    await recordSecurityEvent({ req, ownerUserId: auth.owner.id, email: target.email, eventType: "admin.user_sessions_revoked", classification: "account_management", severity: "warning", outcome: "success", reason: "Administrator revoked customer sessions." });
    return Response.json({ ok: true });
  } catch { return Response.json({ error: "Unable to revoke account access." }, { status: 500 }); }
}
