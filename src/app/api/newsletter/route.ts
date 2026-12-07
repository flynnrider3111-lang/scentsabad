import { db } from "@/db";
import { newsletterSubscribers } from "@/db/schema";
import { requireOwnerSession } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseSafeJsonBody } from "@/lib/security";
import { newsletterSchema } from "@/lib/validation";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  try {
    const rows = await db
      .select()
      .from(newsletterSubscribers)
      .orderBy(desc(newsletterSubscribers.createdAt))
      .limit(200);
    return Response.json({ subscribers: rows });
  } catch (err) {
    console.error("GET /api/newsletter error:", err);
    return Response.json(
      { error: "Unable to fetch subscribers." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const rl = await checkRateLimit(req, "newsletter:subscribe", 8, 15 * 60 * 1000);
  if (!rl.ok) return rl.response;

  const bodyResult = await parseSafeJsonBody(req, 4 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    const parsed = newsletterSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "Please enter a valid email." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    await db
      .insert(newsletterSubscribers)
      .values({ email })
      .onConflictDoNothing();

    return Response.json(
      {
        ok: true,
        message: "Welcome to the atelier list. You will hear first about small-batch drops.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/newsletter error:", err);
    return Response.json(
      { error: "Unable to subscribe right now." },
      { status: 500 }
    );
  }
}
