import { HOUSE_NAME } from "@/lib/brand";
import React from "react";
import type { Metadata } from "next";
import { db } from "@/db";
import { ensureSeeded, getStoreSettingsSafe } from "@/db/bootstrap";
import { products } from "@/db/schema";
import { getOwnerSession } from "@/lib/auth";
import { asc } from "drizzle-orm";
import { OwnerStudioClient } from "@/components/OwnerStudioClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Private Portal — ${HOUSE_NAME}`,
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default async function OwnerStudioPage() {
  await ensureSeeded();
  const settings = await getStoreSettingsSafe();
  const owner = await getOwnerSession();

  const initialProducts = owner
    ? await db
        .select()
        .from(products)
        .orderBy(asc(products.sortOrder), asc(products.id))
    : [];

  return (
    <OwnerStudioClient
      initialSettings={settings}
      initialOwner={owner}
      initialProducts={initialProducts}
    />
  );
}
