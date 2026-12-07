import { db } from "@/db";
import { auditLogs } from "@/db/schema";

export async function recordAuditLog(params: {
  actor?: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  summary: string;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actor: params.actor ?? "system",
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId !== undefined ? String(params.entityId) : "",
      summary: params.summary.slice(0, 300),
    });
  } catch (err) {
    // Audit logging must never crash primary transactions
    console.error("Audit log write skipped:", err);
  }
}
