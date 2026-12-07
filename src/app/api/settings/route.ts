import { db } from "@/db";
import { ensureSeeded, getStoreSettingsSafe } from "@/db/bootstrap";
import { storeSettings } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { requireOwnerMutation } from "@/lib/auth";
import { parseSafeJsonBody } from "@/lib/security";
import { storeSettingsUpdateSchema } from "@/lib/validation";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await getStoreSettingsSafe();
    return Response.json({ settings });
  } catch (err) {
    console.error("GET /api/settings error:", err);
    return Response.json(
      { error: "Unable to load store settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth.response;

  const bodyResult = await parseSafeJsonBody(req, 64 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    await ensureSeeded();
    const current = await getStoreSettingsSafe();
    if (!current) {
      return Response.json(
        { error: "Store settings record not initialized." },
        { status: 500 }
      );
    }

    const parsed = storeSettingsUpdateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid store settings",
        },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(storeSettings)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(storeSettings.id, current.id))
      .returning();

    await recordAuditLog({
      actor: auth.owner.email,
      action: "settings.updated",
      entityType: "settings",
      entityId: updated.id,
      summary: `Updated store settings for ${updated.brandName}`,
    });

    return Response.json({ settings: updated });
  } catch (err) {
    console.error("PATCH /api/settings error:", err);
    return Response.json(
      { error: "Unable to save store settings." },
      { status: 500 }
    );
  }
}
