import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { requireOwnerSession } from "@/lib/auth";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;
  const params = new URL(req.url).searchParams;
  const limit = Math.min(100, Math.max(1, Number(params.get("limit")) || 50));
  const offset = Math.min(100000, Math.max(0, Number(params.get("offset")) || 0));
  const entries = await db.select({ id: auditLogs.id, actor: auditLogs.actor, action: auditLogs.action, entityType: auditLogs.entityType, entityId: auditLogs.entityId, summary: auditLogs.summary, createdAt: auditLogs.createdAt }).from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit).offset(offset);
  return Response.json({ entries }, { headers: { "Cache-Control": "private, no-store" } });
}
