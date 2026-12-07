"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import type { StoreSettings } from "@/db/schema";
import { BrandLogo } from "./BrandLogo";
import { useStore } from "./StoreProvider";
import { localizeSettings } from "@/lib/i18n";

interface SiteFooterProps {
  settings: StoreSettings;
}

export function SiteFooter({ settings: rawSettings }: SiteFooterProps) {
  const { lang, isUrdu, t } = useStore();
  const settings = localizeSettings(rawSettings, lang);

  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">(
    "idle"
  );
  const [message, setMessage] = useState("");

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("loading");
    setMessage("");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setMessage(
          isUrdu
            ? "براہِ کرم درست ای میل ایڈریس درج کریں۔"
            : data.error || "Please enter a valid email."
        );
        return;
      }
      setStatus("done");
      setMessage(
        isUrdu
          ? "شکریہ! آپ ہماری خصوصی فہرست میں شامل ہو گئے ہیں۔"
          : data.message || "Thank you for subscribing."
      );
      setEmail("");
    } catch {
      setStatus("error");
      setMessage(
        isUrdu
          ? "اس وقت سبسکرائب کرنا ممکن نہیں۔"
          : "Unable to subscribe right now."
      );
    }
  };

  return (
    <footer className="bg-[#141413] text-[#F7F6F2]">
      <div className="max-w-[1400px] mx-auto px-5 sm:px-8 lg:px-12 py-16 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-5">
            <BrandLogo
              brandName={settings.brandName}
              logoUrl={settings.logoUrl}
              subtext={settings.logoSubtext}
              variant="dark"
              seal
              size="md"
            />
            <p className="text-[13px] text-[#A8A39B] leading-relaxed max-w-xs font-light">
              {settings.footerNote}
            </p>
          </div>

          {/* Shop & House */}
          <div className="lg:col-span-4 grid grid-cols-2 gap-8 text-[13px] font-light">
            <div className="space-y-4">
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#827F79] font-medium">
                {t.footer.explore}
              </p>
              <ul className="space-y-2.5 text-[#D8D4CC]">
                <li>
                  <Link
                    href="/#collection"
                    className="hover:text-white transition-colors"
                  >
                    {t.footer.allFragrances}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#materials"
                    className="hover:text-white transition-colors"
                  >
                    {t.footer.rawMaterials}
                  </Link>
                </li>
                <li>
                  <Link href="/account" className="hover:text-white transition-colors">
                    {isUrdu ? "کسٹمر اکاؤنٹ" : "My Account"}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#827F79] font-medium">
                {t.footer.clientCare}
              </p>
              <ul className="space-y-2.5 text-[#D8D4CC]">
                <li>
                  <Link
                    href="/track"
                    className="hover:text-white transition-colors"
                  >
                    {t.footer.trackOrder}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/contact"
                    className="hover:text-white transition-colors"
                  >
                    {t.footer.conciergeInquiries}
                  </Link>
                </li>
                <li>
                  <a
                    href={`mailto:${settings.contactEmail}`}
                    dir="ltr"
                    className="hover:text-white transition-colors break-all inline-block"
                  >
                    {settings.contactEmail}
                  </a>
                </li>
                {settings.instagramHandle && (
                  <li dir="ltr" className="text-[#A8A39B] inline-block">
                    {settings.instagramHandle}
                  </li>
                )}
              </ul>
            </div>
          </div>

          {/* Newsletter */}
          <div className="lg:col-span-4 space-y-4">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#827F79] font-medium">
              {t.footer.newsletter}
            </p>
            <p className="text-[13px] text-[#D8D4CC] leading-relaxed font-light max-w-sm">
              {t.footer.newsletterBody}
            </p>
            <form
              onSubmit={handleSubscribe}
              className="flex items-center border-b border-[#403E3A] focus-within:border-[#F7F6F2] transition-colors pb-2 pt-1 gap-3"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t.footer.emailPlaceholder}
                className="flex-1 min-w-0 bg-transparent text-[13px] text-white placeholder:text-[#78756E] focus:outline-none"
              />
              <button
                type="submit"
                disabled={status === "loading"}
                className="text-[11px] uppercase tracking-[0.16em] text-[#F7F6F2] hover:text-[#C6B39A] disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 shrink-0"
              >
                {status === "loading" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : status === "done" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <>
                    {t.footer.subscribe}{" "}
                    <ArrowRight className="h-3 w-3 rtl:rotate-180" />
                  </>
                )}
              </button>
            </form>
            {message && (
              <p
                className={`text-xs font-light ${
                  status === "error" ? "text-[#E09B97]" : "text-[#C6B39A]"
                }`}
              >
                {message}
              </p>
            )}
          </div>
        </div>

        <div className="mt-16 pt-8 border-t border-[#262523] flex flex-col sm:flex-row items-center justify-between gap-4 text-[11.5px] text-[#827F79]">
          <p>
            &copy; {new Date().getFullYear()} {settings.brandName}.{" "}
            {t.footer.rightsReserved}
          </p>
          {settings.showTempBadge && (
            <span className="text-[10.5px] uppercase tracking-[0.14em] text-[#8C7355]">
              {t.footer.tempIdentity}
            </span>
          )}
        </div>
      </div>
    </footer>
  );
}
