import { HOUSE_NAME } from "@/lib/brand";
import React from "react";
import type { Metadata } from "next";
import { getStoreSettingsSafe } from "@/db/bootstrap";
import { ContactClient } from "@/components/ContactClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Concierge — ${HOUSE_NAME}`,
  description: "Contact the atelier for scent consultations, gifting, or order support.",
};

export default async function ContactPage() {
  const settings = await getStoreSettingsSafe();
  return <ContactClient settings={settings} />;
}
