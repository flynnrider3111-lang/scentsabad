import { db } from "@/db";
import { productReviews } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { requireOwnerMutation } from "@/lib/auth";
import { parseSafeJsonBody } from "@/lib/security";
import { reviewUpdateSchema } from "@/lib/validation";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth.response;

  const bodyResult = await parseSafeJsonBody(req, 8 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    const { id } = await context.params;
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) {
      return Response.json({ error: "Invalid review ID." }, { status: 400 });
    }

    const parsed = reviewUpdateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json({ error: "Invalid update." }, { status: 400 });
    }

    const [updated] = await db
      .update(productReviews)
      .set({ isApproved: parsed.data.isApproved })
      .where(eq(productReviews.id, numId))
      .returning();

    if (!updated) {
      return Response.json({ error: "Review not found." }, { status: 404 });
    }

    await recordAuditLog({
      actor: auth.owner.email,
      action: "review.moderated",
      entityType: "review",
      entityId: updated.id,
      summary: `${updated.isApproved ? "Approved" : "Hid"} review by ${updated.authorName}`,
    });

    return Response.json({ review: updated });
  } catch (err) {
    console.error("PATCH /api/reviews/[id] error:", err);
    return Response.json(
      { error: "Unable to update review." },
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
      return Response.json({ error: "Invalid review ID." }, { status: 400 });
    }

    await db.delete(productReviews).where(eq(productReviews.id, numId));
    return Response.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/reviews/[id] error:", err);
    return Response.json(
      { error: "Unable to delete review." },
      { status: 500 }
    );
  }
}
