import { db } from "@/db";
import { ensureSeeded } from "@/db/bootstrap";
import { inventoryLogs, products } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { getOwnerSession, requireOwnerMutation } from "@/lib/auth";
import { escapeLikePattern, parseSafeJsonBody } from "@/lib/security";
import { slugify } from "@/lib/utils";
import { productCreateSchema } from "@/lib/validation";
import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const url = new URL(req.url);
    const category = url.searchParams.get("category")?.trim();
    const featured = url.searchParams.get("featured");
    const q = url.searchParams.get("q")?.trim();
    const sort = url.searchParams.get("sort")?.trim() || "curated";
    const includeDrafts = url.searchParams.get("includeDrafts") === "true";

    const conditions = [];

    if (includeDrafts) {
      const owner = await getOwnerSession();
      if (!owner) {
        conditions.push(eq(products.isPublished, true));
      }
    } else {
      conditions.push(eq(products.isPublished, true));
    }

    if (category && category !== "all") {
      conditions.push(eq(products.category, category));
    }

    if (featured === "true") {
      conditions.push(eq(products.isFeatured, true));
    }

    if (q && q.length > 0) {
      const escaped = escapeLikePattern(q);
      const pattern = `%${escaped}%`;
      conditions.push(
        or(
          ilike(products.title, pattern),
          ilike(products.subtitle, pattern),
          ilike(products.description, pattern),
          ilike(products.topNotes, pattern),
          ilike(products.heartNotes, pattern),
          ilike(products.baseNotes, pattern),
          ilike(products.scentFamily, pattern)
        )
      );
    }

    const orderBy =
      sort === "price-asc"
        ? [asc(products.priceCents), asc(products.id)]
        : sort === "price-desc"
          ? [desc(products.priceCents), asc(products.id)]
          : sort === "newest"
            ? [desc(products.createdAt), desc(products.id)]
            : [asc(products.sortOrder), asc(products.id)];

    const rows =
      conditions.length > 0
        ? await db
            .select()
            .from(products)
            .where(and(...conditions))
            .orderBy(...orderBy)
        : await db
            .select()
            .from(products)
            .orderBy(...orderBy);

    return Response.json({ products: rows });
  } catch (err) {
    console.error("GET /api/products error:", err);
    return Response.json(
      { error: "Unable to load products." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth.response;

  const bodyResult = await parseSafeJsonBody(req, 64 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    await ensureSeeded();
    const parsed = productCreateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid product data",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const baseSlug = slugify(data.slug || data.title) || `scent-${Date.now()}`;

    let uniqueSlug = baseSlug;
    let attempt = 1;
    while (true) {
      const existing = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.slug, uniqueSlug))
        .limit(1);
      if (existing.length === 0) break;
      attempt += 1;
      uniqueSlug = `${baseSlug}-${attempt}`;
    }

    let sortOrder = data.sortOrder;
    if (!sortOrder) {
      const [maxRow] = await db
        .select({ maxSort: sql<number>`coalesce(max(${products.sortOrder}), 0)` })
        .from(products);
      sortOrder = Number(maxRow?.maxSort ?? 0) + 1;
    }

    const gallery =
      data.galleryImages.length > 0
        ? Array.from(new Set([data.primaryImageUrl, ...data.galleryImages]))
        : [data.primaryImageUrl];

    const [created] = await db
      .insert(products)
      .values({
        slug: uniqueSlug,
        title: data.title,
        subtitle: data.subtitle,
        description: data.description,
        priceCents: data.priceCents,
        compareAtPriceCents: data.compareAtPriceCents ?? null,
        volumeMl: data.volumeMl,
        category: data.category,
        concentration: data.concentration,
        scentFamily: data.scentFamily,
        topNotes: data.topNotes,
        heartNotes: data.heartNotes,
        baseNotes: data.baseNotes,
        longevity: data.longevity,
        sillage: data.sillage,
        badge: data.badge ?? null,
        primaryImageUrl: data.primaryImageUrl,
        galleryImages: gallery,
        inStock: data.inStock,
        stockCount: data.stockCount,
        isFeatured: data.isFeatured,
        isPublished: data.isPublished,
        sortOrder,
        updatedAt: new Date(),
      })
      .returning();

    await db.insert(inventoryLogs).values({
      productId: created.id,
      productTitle: created.title,
      changeQty: created.stockCount,
      previousStock: 0,
      newStock: created.stockCount,
      reason: "initial_stock",
      reference: created.slug,
    });

    await recordAuditLog({
      actor: auth.owner.email,
      action: "product.created",
      entityType: "product",
      entityId: created.id,
      summary: `Created product "${created.title}" (${(created.priceCents / 100).toFixed(2)})`,
    });

    return Response.json({ product: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/products error:", err);
    return Response.json(
      { error: "Unable to create product." },
      { status: 500 }
    );
  }
}
