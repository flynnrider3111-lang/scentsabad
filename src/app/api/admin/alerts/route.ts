import { db } from "@/db";
import { securityEvents } from "@/db/schema";
import { requireOwnerSession } from "@/lib/auth";
import { and, desc, eq, gte } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;
  const last30d = new Date(Date.now() - 30 * 86400000);
  const rows = await db.select().from(securityEvents)
    .where(and(gte(securityEvents.createdAt, last30d), eq(securityEvents.outcome, "blocked")))
    .orderBy(desc(securityEvents.createdAt)).limit(100);
  const alerts = rows.map((r) => ({
    id: r.id,
    severity: r.severity,
    classification: r.classification,
    eventType: r.eventType,
    occurredAt: r.createdAt,
    account: r.email || "Unknown account",
    network: r.ipAddress,
    reason: r.reason,
    recommendedAction: r.severity === "critical" || r.severity === "high"
      ? "Review the event; revoke affected sessions and reset credentials if the account owner confirms suspicious activity."
      : "Review context and contact the account holder if the activity is unexpected.",
  }));
  return Response.json({ alerts }, { headers: { "Cache-Control": "private, no-store" } });
}
