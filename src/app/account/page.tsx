import React from "react";
import type { Metadata } from "next";
import { getStoreSettingsSafe } from "@/db/bootstrap";
import { AccountClient } from "@/components/AccountClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Customer Account — SCENTSABAD",
  description: "Manage your SCENTSABAD account, fragrance orders, sessions, and sign-in security.",
  robots: { index: false, follow: false, nocache: true },
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ token?: string; mode?: string; error?: string; google?: string }> }) {
  const settings = await getStoreSettingsSafe();
  const params = await searchParams;
  return <AccountClient settings={settings} verifyToken={params.mode === "verify" ? params.token || "" : ""} resetToken={params.mode === "reset" ? params.token || "" : ""} initialMessage={params.google === "success" ? "google_success" : params.error || ""} />;
}
