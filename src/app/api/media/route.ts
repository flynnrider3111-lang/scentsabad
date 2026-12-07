import crypto from "crypto";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { requireOwnerMutation, requireOwnerSession } from "@/lib/auth";
import { inspectImageBufferSecurity, sanitizeText } from "@/lib/security";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024; // 4 MB

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  try {
    const rows = await db
      .select({
        id: mediaAssets.id,
        filename: mediaAssets.filename,
        mimeType: mediaAssets.mimeType,
        sizeBytes: mediaAssets.sizeBytes,
        altText: mediaAssets.altText,
        createdAt: mediaAssets.createdAt,
      })
      .from(mediaAssets)
      .orderBy(desc(mediaAssets.createdAt))
      .limit(60);

    return Response.json(
      {
        assets: rows.map((row) => ({
          ...row,
          url: `/api/media/${row.id}`,
        })),
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (err) {
    console.error("GET /api/media error:", err);
    return Response.json(
      { error: "Unable to list uploaded media." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth.response;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const altTextRaw = formData.get("altText");
    const altText =
      typeof altTextRaw === "string"
        ? sanitizeText(altTextRaw).slice(0, 160)
        : "";

    if (!file || !(file instanceof File)) {
      return Response.json(
        { error: "Please attach an image file (JPG, PNG, WEBP, or GIF)." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return Response.json(
        { error: "Uploaded file is empty." },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return Response.json(
        { error: "Image is too large. Maximum file size is 4 MB." },
        { status: 413 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const inspection = inspectImageBufferSecurity(buffer);

    if (!inspection.ok) {
      await recordAuditLog({
        actor: auth.owner.email,
        action: "media.upload_rejected",
        entityType: "security",
        summary: `Rejected suspicious upload: ${inspection.reason}`,
      });
      return Response.json({ error: inspection.reason }, { status: 400 });
    }

    const id = crypto.randomBytes(16).toString("hex");
    const ext = inspection.mimeType.split("/")[1] || "jpg";
    const baseName = (file.name || "image")
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 60);
    const safeFilename = `${baseName || "image"}.${ext}`;

    await db.insert(mediaAssets).values({
      id,
      filename: safeFilename,
      mimeType: inspection.mimeType,
      sizeBytes: buffer.length,
      dataBase64: buffer.toString("base64"),
      altText,
    });

    await recordAuditLog({
      actor: auth.owner.email,
      action: "media.uploaded",
      entityType: "media",
      entityId: id,
      summary: `Uploaded image ${safeFilename} (${buffer.length} bytes)`,
    });

    return Response.json(
      {
        asset: {
          id,
          url: `/api/media/${id}`,
          filename: safeFilename,
          mimeType: inspection.mimeType,
          sizeBytes: buffer.length,
          altText,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/media error:", err);
    return Response.json(
      { error: "Unable to upload image." },
      { status: 500 }
    );
  }
}
