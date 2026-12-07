import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Verify Email — SCENTSABAD",
  robots: { index: false, follow: false, nocache: true },
};

export default async function EmailVerificationPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  // Token is forwarded only to the same-origin verification page. It is consumed
  // by a one-time server mutation, not stored in localStorage or query history.
  const query = new URLSearchParams({ mode: "verify", token });
  redirect(`/account?${query.toString()}`);
}
