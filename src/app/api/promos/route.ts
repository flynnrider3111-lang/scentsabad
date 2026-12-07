import { db } from "@/db";
import { ensureSeeded } from "@/db/bootstrap";
import { promoCodes } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { requireOwnerMutation, requireOwnerSession } from "@/lib/auth";
import { parseSafeJsonBody } from "@/lib/security";
import { promoCreateSchema } from "@/lib/validation";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(promoCodes)
      .orderBy(desc(promoCodes.createdAt));
    return Response.json({ promos: rows });
  } catch (err) {
    console.error("GET /api/promos error:", err);
    return Response.json(
      { error: "Unable to fetch promo codes." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth.response;

  const bodyResult = await parseSafeJsonBody(req, 16 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    await ensureSeeded();
    const parsed = promoCreateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "Invalid promo code." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [created] = await db
      .insert(promoCodes)
      .values({
        code: d.code,
        description: d.description,
        type: d.type,
        value: d.value,
        minOrderCents: d.minOrderCents ?? 0,
        maxUses: d.maxUses ?? null,
        isActive: d.isActive ?? true,
        expiresAt: d.expiresAt ? new Date(d.expiresAt) : null,
      })
      .returning();

    await recordAuditLog({
      actor: auth.owner.email,
      action: "promo.created",
      entityType: "promo",
      entityId: created.code,
      summary: `Created promo code ${created.code} (${
        created.type === "percentage"
          ? `${created.value}% off`
          : `${(created.value / 100).toFixed(2)} off`
      })`,
    });

    return Response.json({ promo: created }, { status: 201 });
  } catch (err: unknown) {
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === "23505") {
      return Response.json(
        { error: "That promo code already exists." },
        { status: 409 }
      );
    }
    console.error("POST /api/promos error:", err);
    return Response.json(
      { error: "Unable to create promo code." },
      { status: 500 }
    );
  }
}
