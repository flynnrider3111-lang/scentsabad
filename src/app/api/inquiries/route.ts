import { db } from "@/db";
import { ensureSeeded } from "@/db/bootstrap";
import { contactMessages } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { requireOwnerSession } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseSafeJsonBody } from "@/lib/security";
import { inquiryCreateSchema } from "@/lib/validation";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(contactMessages)
      .orderBy(desc(contactMessages.createdAt))
      .limit(200);
    return Response.json({ inquiries: rows });
  } catch (err) {
    console.error("GET /api/inquiries error:", err);
    return Response.json(
      { error: "Unable to fetch inquiries." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const rl = await checkRateLimit(req, "inquiries:create", 6, 15 * 60 * 1000);
  if (!rl.ok) return rl.response;

  const bodyResult = await parseSafeJsonBody(req, 24 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    await ensureSeeded();
    const parsed = inquiryCreateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "Invalid inquiry." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [created] = await db
      .insert(contactMessages)
      .values({
        name: d.name,
        email: d.email.toLowerCase(),
        phone: d.phone,
        topic: d.topic,
        message: d.message,
        status: "new",
      })
      .returning();

    await recordAuditLog({
      actor: d.email.toLowerCase(),
      action: "inquiry.created",
      entityType: "inquiry",
      entityId: created.id,
      summary: `Concierge inquiry (${d.topic}) from ${d.name}`,
    });

    return Response.json(
      {
        ok: true,
        inquiry: {
          id: created.id,
          topic: created.topic,
          createdAt: created.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/inquiries error:", err);
    return Response.json(
      { error: "Unable to send your message right now." },
      { status: 500 }
    );
  }
}
