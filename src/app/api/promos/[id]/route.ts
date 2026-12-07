import { db } from "@/db";
import { promoCodes } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { requireOwnerMutation } from "@/lib/auth";
import { parseSafeJsonBody } from "@/lib/security";
import { promoUpdateSchema } from "@/lib/validation";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth.response;

  const bodyResult = await parseSafeJsonBody(req, 16 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    const { id } = await context.params;
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) {
      return Response.json({ error: "Invalid promo ID." }, { status: 400 });
    }

    const parsed = promoUpdateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "Invalid update." },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(promoCodes)
      .set(parsed.data)
      .where(eq(promoCodes.id, numId))
      .returning();

    if (!updated) {
      return Response.json({ error: "Promo code not found." }, { status: 404 });
    }

    await recordAuditLog({
      actor: auth.owner.email,
      action: "promo.updated",
      entityType: "promo",
      entityId: updated.code,
      summary: `Updated promo code ${updated.code} (${
        updated.isActive ? "active" : "paused"
      })`,
    });

    return Response.json({ promo: updated });
  } catch (err) {
    console.error("PATCH /api/promos/[id] error:", err);
    return Response.json(
      { error: "Unable to update promo code." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) {
      return Response.json({ error: "Invalid promo ID." }, { status: 400 });
    }

    const [deleted] = await db
      .delete(promoCodes)
      .where(eq(promoCodes.id, numId))
      .returning();

    if (deleted) {
      await recordAuditLog({
        actor: auth.owner.email,
        action: "promo.deleted",
        entityType: "promo",
        entityId: deleted.code,
        summary: `Deleted promo code ${deleted.code}`,
      });
    }

    return Response.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/promos/[id] error:", err);
    return Response.json(
      { error: "Unable to delete promo code." },
      { status: 500 }
    );
  }
}
