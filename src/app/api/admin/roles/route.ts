import { db } from "@/db";
import { roles, users } from "@/db/schema";
import { requireOwnerSession, requireOwnerStepUp } from "@/lib/auth";
import { parseSafeJsonBody } from "@/lib/security";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";
const ROLE_CEILING: Record<string, string[]> = {
  customer: ["orders:create", "reviews:create"],
  support: ["orders:read", "inquiries:read"],
};
const updateSchema = z.object({ permissions: z.array(z.string().min(1).max(48)).max(8) }).strict();

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;
  const all = await db.select({ slug: roles.slug, label: roles.label, permissions: roles.permissions, isSystem: roles.isSystem, memberCount: sql<number>`(select count(*) from users where users.role = ${roles.slug})` }).from(roles);
  return Response.json({ roles: all }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(req: Request) {
  const auth = await requireOwnerStepUp(req);
  if (!auth.ok) return auth.response;
  const slug = new URL(req.url).searchParams.get("role") || "";
  if (!Object.hasOwn(ROLE_CEILING, slug)) return Response.json({ error: "Only predefined customer/support roles may be adjusted; administrator permissions are not assignable." }, { status: 400 });
  const body = await parseSafeJsonBody(req, 4 * 1024);
  if (!body.ok) return body.response;
  const parsed = updateSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: "Invalid permission set." }, { status: 400 });
  const maximum = new Set(ROLE_CEILING[slug]);
  if (parsed.data.permissions.some((p) => !maximum.has(p))) return Response.json({ error: "Requested permission exceeds this role's maximum capability." }, { status: 403 });
  const [updated] = await db.update(roles).set({ permissions: Array.from(new Set(parsed.data.permissions)) }).where(eq(roles.slug, slug)).returning();
  return Response.json({ role: updated });
}
