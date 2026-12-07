import { db } from "@/db";
import { ensureSeeded } from "@/db/bootstrap";
import { productReviews, products } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { getOwnerSession } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseSafeJsonBody } from "@/lib/security";
import { reviewCreateSchema } from "@/lib/validation";
import { and, desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const url = new URL(req.url);
    const productIdParam = url.searchParams.get("productId");
    const includeAll = url.searchParams.get("all") === "true";

    if (includeAll) {
      const owner = await getOwnerSession();
      if (!owner) {
        return Response.json(
          { error: "Owner authentication required." },
          { status: 401 }
        );
      }

      const rows = await db
        .select({
          id: productReviews.id,
          productId: productReviews.productId,
          productTitle: products.title,
          productSlug: products.slug,
          authorName: productReviews.authorName,
          authorEmail: productReviews.authorEmail,
          rating: productReviews.rating,
          headline: productReviews.headline,
          body: productReviews.body,
          isApproved: productReviews.isApproved,
          createdAt: productReviews.createdAt,
        })
        .from(productReviews)
        .innerJoin(products, eq(productReviews.productId, products.id))
        .orderBy(desc(productReviews.createdAt))
        .limit(200);

      return Response.json({ reviews: rows });
    }

    if (!productIdParam || !/^\d+$/.test(productIdParam)) {
      return Response.json(
        { error: "productId query parameter is required." },
        { status: 400 }
      );
    }

    const productId = Number(productIdParam);
    const rows = await db
      .select({
        id: productReviews.id,
        productId: productReviews.productId,
        authorName: productReviews.authorName,
        rating: productReviews.rating,
        headline: productReviews.headline,
        body: productReviews.body,
        createdAt: productReviews.createdAt,
      })
      .from(productReviews)
      .where(
        and(
          eq(productReviews.productId, productId),
          eq(productReviews.isApproved, true)
        )
      )
      .orderBy(desc(productReviews.createdAt))
      .limit(100);

    const avgRating =
      rows.length > 0
        ? Number(
            (
              rows.reduce((sum, r) => sum + r.rating, 0) / rows.length
            ).toFixed(1)
          )
        : 0;

    return Response.json({
      reviews: rows,
      stats: {
        count: rows.length,
        averageRating: avgRating,
      },
    });
  } catch (err) {
    console.error("GET /api/reviews error:", err);
    return Response.json(
      { error: "Unable to load reviews." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const rl = await checkRateLimit(req, "reviews:create", 8, 15 * 60 * 1000);
  if (!rl.ok) return rl.response;

  const bodyResult = await parseSafeJsonBody(req, 16 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    await ensureSeeded();
    const parsed = reviewCreateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "Invalid review." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [product] = await db
      .select({ id: products.id, title: products.title, isPublished: products.isPublished })
      .from(products)
      .where(eq(products.id, d.productId))
      .limit(1);

    if (!product || !product.isPublished) {
      return Response.json({ error: "Product not found." }, { status: 404 });
    }

    const [created] = await db
      .insert(productReviews)
      .values({
        productId: d.productId,
        authorName: d.authorName,
        authorEmail: d.authorEmail.toLowerCase(),
        rating: d.rating,
        headline: d.headline,
        body: d.body,
        isApproved: true,
      })
      .returning({
        id: productReviews.id,
        productId: productReviews.productId,
        authorName: productReviews.authorName,
        rating: productReviews.rating,
        headline: productReviews.headline,
        body: productReviews.body,
        createdAt: productReviews.createdAt,
      });

    await recordAuditLog({
      actor: d.authorEmail.toLowerCase(),
      action: "review.created",
      entityType: "review",
      entityId: created.id,
      summary: `${d.authorName} left a ${d.rating}/5 review on ${product.title}`,
    });

    return Response.json({ review: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/reviews error:", err);
    return Response.json(
      { error: "Unable to post review right now." },
      { status: 500 }
    );
  }
}
