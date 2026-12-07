import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { requireOwnerMutation } from "@/lib/auth";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

const ALLOWED_SERVE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!/^[a-f0-9]{12,48}$/i.test(id)) {
      return new Response("Not found", { status: 404 });
    }

    const rows = await db
      .select({
        mimeType: mediaAssets.mimeType,
        dataBase64: mediaAssets.dataBase64,
        filename: mediaAssets.filename,
      })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, id))
      .limit(1);

    const asset = rows[0];
    if (!asset || !ALLOWED_SERVE_MIMES.has(asset.mimeType)) {
      return new Response("Not found", { status: 404 });
    }

    const safeFilename = asset.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    const bytes = Buffer.from(asset.dataBase64, "base64");

    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(bytes.length),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Content-Disposition": `inline; filename="${safeFilename}"`,
      },
    });
  } catch (err) {
    console.error("GET /api/media/[id] error:", err);
    return new Response("Server error", { status: 500 });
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
    if (!/^[a-f0-9]{12,48}$/i.test(id)) {
      return Response.json({ error: "Invalid media ID." }, { status: 400 });
    }
    await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
    await recordAuditLog({
      actor: auth.owner.email,
      action: "media.deleted",
      entityType: "media",
      entityId: id,
      summary: `Deleted media asset ${id}`,
    });
    return Response.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/media/[id] error:", err);
    return Response.json(
      { error: "Unable to delete media asset." },
      { status: 500 }
    );
  }
}
