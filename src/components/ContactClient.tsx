"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Loader2 } from "lucide-react";
import type { StoreSettings } from "@/db/schema";
import { localizeSettings } from "@/lib/i18n";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { ShoppingBagDrawer } from "./ShoppingBagDrawer";
import { useStore } from "./StoreProvider";

export function ContactClient({
  settings: rawSettings,
}: {
  settings: StoreSettings;
}) {
  const { lang, isUrdu, t, showToast } = useStore();
  const settings = localizeSettings(rawSettings, lang);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [topic, setTopic] = useState<
    "general" | "consultation" | "bespoke" | "wholesale" | "order"
  >("consultation");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, topic, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          isUrdu
            ? "براہِ کرم تمام خانے درست طریقے سے پُر کریں۔"
            : data.error || "Unable to send your inquiry."
        );
        return;
      }
      setSent(true);
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
      showToast(
        isUrdu
          ? "آپ کا پیغام ہماری ٹیم کو ارسال کر دیا گیا۔"
          : "Your message was sent to the concierge.",
        "success"
      );
    } catch {
      setError(
        isUrdu
          ? "نیٹ ورک خرابی کے باعث پیغام نہیں بھیجا جا سکا۔"
          : "Network error sending message."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#141413]">
      <SiteHeader settings={rawSettings} />

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-5 sm:px-8 lg:px-12 py-14 lg:py-20">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#827F79] hover:text-[#141413] transition-colors mb-8"
        >
          <ArrowLeft className="h-3 w-3 rtl:rotate-180" />{" "}
          {t.contact.backCollection}
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#827F79]">
                {t.contact.eyebrow}
              </p>
              <h1 className="mt-2 font-display text-4xl sm:text-5xl font-light text-[#141413]">
                {t.contact.heading}
              </h1>
              <p className="mt-4 text-sm text-[#5A5854] font-light leading-relaxed">
                {t.contact.subtitle}
              </p>
            </div>

            <dl className="pt-6 border-t border-[#E6E3DC] space-y-4 text-sm">
              <div>
                <dt className="text-[11px] uppercase tracking-[0.16em] text-[#827F79]">
                  {t.contact.emailLabel}
                </dt>
                <dd className="mt-1 font-light">
                  <a
                    href={`mailto:${rawSettings.contactEmail}`}
                    dir="ltr"
                    className="hover:text-[#8C7355] transition-colors inline-block"
                  >
                    {rawSettings.contactEmail}
                  </a>
                </dd>
              </div>
              {rawSettings.contactPhone && (
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.16em] text-[#827F79]">
                    {t.contact.phoneLabel}
                  </dt>
                  <dd dir="ltr" className="mt-1 font-light inline-block">
                    {rawSettings.contactPhone}
                  </dd>
                </div>
              )}
              {rawSettings.instagramHandle && (
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.16em] text-[#827F79]">
                    {t.contact.instagramLabel}
                  </dt>
                  <dd
                    dir="ltr"
                    className="mt-1 font-light text-[#5A5854] inline-block"
                  >
                    {rawSettings.instagramHandle}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <div className="lg:col-span-7">
            {sent ? (
              <div className="bg-[#F7F6F2] border border-[#E6E3DC] p-10 text-center space-y-5">
                <div className="mx-auto h-11 w-11 border border-[#141413] flex items-center justify-center">
                  <Check className="h-5 w-5 stroke-[1.5]" />
                </div>
                <h2 className="font-display text-3xl font-light text-[#141413]">
                  {t.contact.receivedHeading}
                </h2>
                <p className="text-sm text-[#5A5854] font-light max-w-sm mx-auto leading-relaxed">
                  {t.contact.receivedBody(settings.brandName)}
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="px-6 py-2.5 border border-[#141413] text-xs uppercase tracking-[0.16em] hover:bg-[#141413] hover:text-white transition-colors"
                >
                  {t.contact.sendAnother}
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="bg-[#F7F6F2] border border-[#E6E3DC] p-6 sm:p-8 space-y-5"
              >
                {error && (
                  <div className="bg-[#7F2B28]/5 border border-[#7F2B28]/30 text-[#7F2B28] px-4 py-3 text-xs">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                      {t.contact.nameField}
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                      {t.contact.emailField}
                    </label>
                    <input
                      type="email"
                      required
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                      {t.contact.phoneField}
                    </label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                      {t.contact.subjectField}
                    </label>
                    <select
                      value={topic}
                      onChange={(e) =>
                        setTopic(
                          e.target.value as
                            | "general"
                            | "consultation"
                            | "bespoke"
                            | "wholesale"
                            | "order"
                        )
                      }
                      className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                    >
                      <option value="consultation">
                        {t.contact.topicConsultation}
                      </option>
                      <option value="order">{t.contact.topicOrder}</option>
                      <option value="bespoke">{t.contact.topicBespoke}</option>
                      <option value="wholesale">
                        {t.contact.topicWholesale}
                      </option>
                      <option value="general">{t.contact.topicGeneral}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                    {t.contact.messageField}
                  </label>
                  <textarea
                    rows={5}
                    required
                    minLength={10}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={t.contact.messagePlaceholder}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm leading-relaxed focus:outline-none focus:border-[#141413]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-8 py-3.5 bg-[#141413] text-white text-xs uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] disabled:opacity-50 transition-colors inline-flex items-center gap-2"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />{" "}
                      {t.contact.sending}
                    </>
                  ) : (
                    t.contact.sendInquiry
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <SiteFooter settings={rawSettings} />
      <ShoppingBagDrawer settings={rawSettings} />
    </div>
  );
}
