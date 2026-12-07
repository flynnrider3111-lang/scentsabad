import { HOUSE_NAME } from "@/lib/brand";
import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { ensureSeeded, getStoreSettingsSafe } from "@/db/bootstrap";
import { productReviews, products } from "@/db/schema";
import { getOwnerSession } from "@/lib/auth";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { ProductDetailClient } from "@/components/ProductDetailClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  try {
    await ensureSeeded();
    const { slug } = await params;
    const settings = await getStoreSettingsSafe();
    const [product] = await db
      .select()
      .from(products)
      .where(eq(products.slug, slug))
      .limit(1);
    if (product) {
      return {
        title: `${product.title} — ${settings?.brandName || HOUSE_NAME}`,
        description: product.subtitle || product.description.slice(0, 155),
      };
    }
  } catch {
    // ignore
  }
  return { title: `Fragrance — ${HOUSE_NAME}` };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await ensureSeeded();
  const { slug } = await params;
  const settings = await getStoreSettingsSafe();

  const [product] = await db
    .select()
    .from(products)
    .where(eq(products.slug, slug))
    .limit(1);

  if (!product) {
    notFound();
  }

  if (!product.isPublished) {
    const owner = await getOwnerSession();
    if (!owner) {
      notFound();
    }
  }

  const [related, reviews] = await Promise.all([
    db
      .select()
      .from(products)
      .where(and(eq(products.isPublished, true), ne(products.id, product.id)))
      .orderBy(asc(products.sortOrder), asc(products.id))
      .limit(3),
    db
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
          eq(productReviews.productId, product.id),
          eq(productReviews.isApproved, true)
        )
      )
      .orderBy(desc(productReviews.createdAt))
      .limit(50),
  ]);

  return (
    <ProductDetailClient
      initialSettings={settings}
      initialProduct={product}
      relatedProducts={related}
      initialReviews={reviews.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      }))}
    />
  );
}
