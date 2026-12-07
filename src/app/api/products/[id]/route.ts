import { db } from "@/db";
import { ensureSeeded } from "@/db/bootstrap";
import { inventoryLogs, products } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { getOwnerSession, requireOwnerMutation } from "@/lib/auth";
import { parseSafeJsonBody } from "@/lib/security";
import { slugify } from "@/lib/utils";
import { productUpdateSchema } from "@/lib/validation";
import { and, eq, ne } from "drizzle-orm";

export const dynamic = "force-dynamic";

async function findProductByIdOrSlug(idOrSlug: string) {
  if (/^\d+$/.test(idOrSlug)) {
    const numId = Number(idOrSlug);
    if (!Number.isSafeInteger(numId) || numId <= 0) return null;
    const rows = await db
      .select()
      .from(products)
      .where(eq(products.id, numId))
      .limit(1);
    return rows[0] ?? null;
  }
  if (!/^[a-z0-9-]{1,100}$/i.test(idOrSlug)) return null;
  const rows = await db
    .select()
    .from(products)
    .where(eq(products.slug, idOrSlug))
    .limit(1);
  return rows[0] ?? null;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const product = await findProductByIdOrSlug(id);
    if (!product) {
      return Response.json({ error: "Product not found." }, { status: 404 });
    }
    if (!product.isPublished) {
      const owner = await getOwnerSession();
      if (!owner) {
        return Response.json({ error: "Product not found." }, { status: 404 });
      }
    }
    return Response.json({ product });
  } catch (err) {
    console.error("GET /api/products/[id] error:", err);
    return Response.json(
      { error: "Unable to load product." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth.response;

  const bodyResult = await parseSafeJsonBody(req, 64 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    await ensureSeeded();
    const { id } = await context.params;
    const existing = await findProductByIdOrSlug(id);
    if (!existing) {
      return Response.json({ error: "Product not found." }, { status: 404 });
    }

    const parsed = productUpdateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid update payload",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const updates: Partial<typeof products.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (data.title !== undefined) updates.title = data.title;
    if (data.subtitle !== undefined) updates.subtitle = data.subtitle;
    if (data.description !== undefined) updates.description = data.description;
    if (data.priceCents !== undefined) updates.priceCents = data.priceCents;
    if (data.compareAtPriceCents !== undefined) {
      updates.compareAtPriceCents = data.compareAtPriceCents;
    }
    if (data.volumeMl !== undefined) updates.volumeMl = data.volumeMl;
    if (data.category !== undefined) updates.category = data.category;
    if (data.concentration !== undefined)
      updates.concentration = data.concentration;
    if (data.scentFamily !== undefined) updates.scentFamily = data.scentFamily;
    if (data.topNotes !== undefined) updates.topNotes = data.topNotes;
    if (data.heartNotes !== undefined) updates.heartNotes = data.heartNotes;
    if (data.baseNotes !== undefined) updates.baseNotes = data.baseNotes;
    if (data.longevity !== undefined) updates.longevity = data.longevity;
    if (data.sillage !== undefined) updates.sillage = data.sillage;
    if (data.badge !== undefined) updates.badge = data.badge;
    if (data.inStock !== undefined) updates.inStock = data.inStock;
    if (data.stockCount !== undefined) updates.stockCount = data.stockCount;
    if (data.isFeatured !== undefined) updates.isFeatured = data.isFeatured;
    if (data.isPublished !== undefined) updates.isPublished = data.isPublished;
    if (data.sortOrder !== undefined) updates.sortOrder = data.sortOrder;

    if (data.slug !== undefined && data.slug.trim().length > 0) {
      const candidate = slugify(data.slug);
      if (candidate && candidate !== existing.slug) {
        const collision = await db
          .select({ id: products.id })
          .from(products)
          .where(and(eq(products.slug, candidate), ne(products.id, existing.id)))
          .limit(1);
        if (collision.length > 0) {
          return Response.json(
            { error: "That URL slug is already used by another product." },
            { status: 409 }
          );
        }
        updates.slug = candidate;
      }
    }

    if (data.primaryImageUrl !== undefined) {
      updates.primaryImageUrl = data.primaryImageUrl;
    }

    if (data.galleryImages !== undefined) {
      const nextPrimary = data.primaryImageUrl ?? existing.primaryImageUrl;
      const merged = Array.from(new Set([nextPrimary, ...data.galleryImages]));
      updates.galleryImages = merged;
    } else if (data.primaryImageUrl !== undefined) {
      const remaining = (existing.galleryImages ?? []).filter(
        (u) => u !== existing.primaryImageUrl && u !== data.primaryImageUrl
      );
      updates.galleryImages = [data.primaryImageUrl, ...remaining];
    }

    const [updated] = await db
      .update(products)
      .set(updates)
      .where(eq(products.id, existing.id))
      .returning();

    if (
      data.stockCount !== undefined &&
      data.stockCount !== existing.stockCount
    ) {
      await db.insert(inventoryLogs).values({
        productId: updated.id,
        productTitle: updated.title,
        changeQty: updated.stockCount - existing.stockCount,
        previousStock: existing.stockCount,
        newStock: updated.stockCount,
        reason: "manual_adjustment",
        reference: auth.owner.email,
      });
    }

    await recordAuditLog({
      actor: auth.owner.email,
      action: "product.updated",
      entityType: "product",
      entityId: updated.id,
      summary: `Updated product "${updated.title}"`,
    });

    return Response.json({ product: updated });
  } catch (err) {
    console.error("PATCH /api/products/[id] error:", err);
    return Response.json(
      { error: "Unable to update product." },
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
    await ensureSeeded();
    const { id } = await context.params;
    const existing = await findProductByIdOrSlug(id);
    if (!existing) {
      return Response.json({ error: "Product not found." }, { status: 404 });
    }

    await db.delete(products).where(eq(products.id, existing.id));

    await recordAuditLog({
      actor: auth.owner.email,
      action: "product.deleted",
      entityType: "product",
      entityId: existing.id,
      summary: `Deleted product "${existing.title}"`,
    });

    return Response.json({ ok: true, id: existing.id });
  } catch (err) {
    console.error("DELETE /api/products/[id] error:", err);
    return Response.json(
      { error: "Unable to delete product." },
      { status: 500 }
    );
  }
}
