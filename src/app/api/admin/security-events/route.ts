import { db } from "@/db";
import { securityEvents } from "@/db/schema";
import { requireOwnerSession } from "@/lib/auth";
import { escapeLikePattern } from "@/lib/security";
import { and, desc, eq, gte, ilike, lte, or } from "drizzle-orm";

export const dynamic = "force-dynamic";
const VALID_SEVERITIES = new Set(["info", "warning", "high", "critical"]);
const VALID_OUTCOMES = new Set(["success", "failure", "blocked", "challenged"]);

export async function GET(req: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;
  const p = new URL(req.url).searchParams;
  const filters = [];
  const severity = p.get("severity");
  const outcome = p.get("outcome");
  const eventType = p.get("eventType")?.slice(0, 80);
  const email = p.get("email")?.slice(0, 120);
  const ip = p.get("ip")?.slice(0, 64);
  if (severity && VALID_SEVERITIES.has(severity)) filters.push(eq(securityEvents.severity, severity));
  if (outcome && VALID_OUTCOMES.has(outcome)) filters.push(eq(securityEvents.outcome, outcome));
  if (eventType) filters.push(eq(securityEvents.eventType, eventType));
  if (email) filters.push(ilike(securityEvents.email, `%${escapeLikePattern(email)}%`));
  if (ip && ip !== "unknown") filters.push(eq(securityEvents.ipAddress, ip));
  const after = p.get("from"); const before = p.get("to");
  if (after && Number.isFinite(Date.parse(after))) filters.push(gte(securityEvents.createdAt, new Date(after)));
  if (before && Number.isFinite(Date.parse(before))) filters.push(lte(securityEvents.createdAt, new Date(before)));
  const limit = Math.min(100, Math.max(1, Number(p.get("limit")) || 50));
  const cursor = Number(p.get("cursor")) || 0;
  const rows = await db.select().from(securityEvents).where(filters.length ? and(...filters) : undefined).orderBy(desc(securityEvents.createdAt)).limit(limit).offset(cursor);
  return Response.json({ events: rows, filters: { severity, outcome, eventType, email, ip, from: after, to: before }, nextCursor: rows.length === limit ? cursor + limit : null }, { headers: { "Cache-Control": "private, no-store" } });
}
