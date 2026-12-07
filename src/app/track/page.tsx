import { HOUSE_NAME } from "@/lib/brand";
import React from "react";
import type { Metadata } from "next";
import { getStoreSettingsSafe } from "@/db/bootstrap";
import { OrderTrackerClient } from "@/components/OrderTrackerClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Track Order — ${HOUSE_NAME}`,
  description: "Check live order status and shipping updates.",
};

export default async function TrackOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; email?: string }>;
}) {
  const settings = await getStoreSettingsSafe();
  const params = await searchParams;
  return (
    <OrderTrackerClient
      settings={settings}
      initialRef={params.ref || ""}
      initialEmail={params.email || ""}
    />
  );
}
