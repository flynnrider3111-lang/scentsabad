import { HOUSE_NAME } from "@/lib/brand";
import React from "react";
import type { Metadata } from "next";
import { db } from "@/db";
import { ensureSeeded, getStoreSettingsSafe } from "@/db/bootstrap";
import { products } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { StorefrontClient } from "@/components/StorefrontClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const settings = await getStoreSettingsSafe();
    if (settings) {
      return {
        title: `${settings.brandName} — ${settings.brandTagline}`,
        description: settings.heroSubheadline,
      };
    }
  } catch {
    // fallback metadata during build before db init
  }
  return {
    title: `${HOUSE_NAME} — Fine Fragrances`,
    description:
      "Small-batch eau de parfum, pure botanical oils, and home scents.",
  };
}

export default async function HomePage() {
  await ensureSeeded();
  const settings = await getStoreSettingsSafe();
  const catalog = await db
    .select()
    .from(products)
    .where(eq(products.isPublished, true))
    .orderBy(asc(products.sortOrder), asc(products.id));

  return (
    <StorefrontClient initialSettings={settings} initialProducts={catalog} />
  );
}
