import { db } from "@/db";
import { ensureSeeded } from "@/db/bootstrap";
import { promoCodes } from "@/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseSafeJsonBody } from "@/lib/security";
import { promoValidateSchema } from "@/lib/validation";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const rl = await checkRateLimit(req, "promos:validate", 30, 10 * 60 * 1000);
  if (!rl.ok) return rl.response;

  const bodyResult = await parseSafeJsonBody(req, 8 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    await ensureSeeded();
    const parsed = promoValidateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "Enter a promo code." },
        { status: 400 }
      );
    }

    const { code, subtotalCents } = parsed.data;
    const [promo] = await db
      .select()
      .from(promoCodes)
      .where(eq(promoCodes.code, code))
      .limit(1);

    if (!promo || !promo.isActive) {
      return Response.json(
        { error: "Promo code not recognized or no longer active." },
        { status: 404 }
      );
    }

    if (promo.expiresAt && new Date(promo.expiresAt) < new Date()) {
      return Response.json(
        { error: "This promo code has expired." },
        { status: 400 }
      );
    }

    if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
      return Response.json(
        { error: "This promo code has reached its redemption limit." },
        { status: 400 }
      );
    }

    if (subtotalCents < promo.minOrderCents) {
      return Response.json(
        {
          error: `Requires a minimum subtotal of $${(promo.minOrderCents / 100).toFixed(0)}.`,
        },
        { status: 400 }
      );
    }

    const discountCents =
      promo.type === "percentage"
        ? Math.round((subtotalCents * promo.value) / 100)
        : Math.min(subtotalCents, promo.value);

    return Response.json({
      valid: true,
      code: promo.code,
      type: promo.type,
      value: promo.value,
      description: promo.description,
      discountCents,
    });
  } catch (err) {
    console.error("POST /api/promos/validate error:", err);
    return Response.json(
      { error: "Unable to validate promo code." },
      { status: 500 }
    );
  }
}
