import { db } from "@/db";
import { contactMessages } from "@/db/schema";
import { requireOwnerMutation } from "@/lib/auth";
import { parseSafeJsonBody } from "@/lib/security";
import { inquiryUpdateSchema } from "@/lib/validation";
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
      return Response.json({ error: "Invalid inquiry ID." }, { status: 400 });
    }

    const parsed = inquiryUpdateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json({ error: "Invalid status." }, { status: 400 });
    }

    const [updated] = await db
      .update(contactMessages)
      .set({ status: parsed.data.status })
      .where(eq(contactMessages.id, numId))
      .returning();

    if (!updated) {
      return Response.json({ error: "Inquiry not found." }, { status: 404 });
    }

    return Response.json({ inquiry: updated });
  } catch (err) {
    console.error("PATCH /api/inquiries/[id] error:", err);
    return Response.json(
      { error: "Unable to update inquiry." },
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
      return Response.json({ error: "Invalid inquiry ID." }, { status: 400 });
    }

    await db.delete(contactMessages).where(eq(contactMessages.id, numId));
    return Response.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/inquiries/[id] error:", err);
    return Response.json(
      { error: "Unable to delete inquiry." },
      { status: 500 }
    );
  }
}
