import { HOUSE_NAME } from "@/lib/brand";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies, headers } from "next/headers";
import {
  Cormorant_Garamond,
  Inter,
  Noto_Nastaliq_Urdu,
  Noto_Sans_Arabic,
} from "next/font/google";
import { AssistantChat } from "@/components/AssistantChat";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { StoreProvider } from "@/components/StoreProvider";
import { LANG_COOKIE_NAME, type Language } from "@/lib/i18n";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

const notoNastaliqUrdu = Noto_Nastaliq_Urdu({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-urdu-nastaliq",
  display: "swap",
});

const notoSansArabic = Noto_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-urdu-sans",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const incoming = (requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "").split(",")[0].trim();
  const host = /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(incoming) ? incoming : "localhost:3000";
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  let origin = new URL(`${local ? "http" : "https"}://${host}`);
  if (process.env.SITE_URL) {
    try {
      const configured = new URL(process.env.SITE_URL);
      if (["http:", "https:"].includes(configured.protocol)) origin = new URL(configured.origin);
    } catch { /* Keep the request origin if no valid canonical origin is set. */ }
  }
  return {
    metadataBase: origin,
    applicationName: HOUSE_NAME,
    title: `${HOUSE_NAME} — Fine Fragrances`,
    description: "Small-batch eau de parfum, pure botanical oils, and home scents compounded with natural extracts and quiet restraint.",
    openGraph: { siteName: HOUSE_NAME, type: "website" },
  };
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  let initialLang: Language = "en";
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(LANG_COOKIE_NAME)?.value;
    if (raw === "ur") initialLang = "ur";
  } catch {
    // static prerender fallback (e.g. _not-found)
  }

  return (
    <html
      lang={initialLang}
      dir={initialLang === "ur" ? "rtl" : "ltr"}
      className={`${cormorant.variable} ${inter.variable} ${notoNastaliqUrdu.variable} ${notoSansArabic.variable}`}
    >
      <body className="min-h-screen bg-white text-[#141413] font-sans antialiased">
        <StoreProvider initialLang={initialLang}>
          {children}
          <AssistantChat />
          <WhatsAppButton />
        </StoreProvider>
      </body>
    </html>
  );
}
