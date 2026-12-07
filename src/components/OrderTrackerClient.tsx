"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Loader2, Package, Truck } from "lucide-react";
import type { OrderItem, OrderStatusEvent, StoreSettings } from "@/db/schema";
import { cn, formatPrice } from "@/lib/utils";
import {
  localizeOrderStatus,
  localizeProductTitleBySlug,
  localizeVolume,
} from "@/lib/i18n";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { ShoppingBagDrawer } from "./ShoppingBagDrawer";
import { useStore } from "./StoreProvider";

interface TrackedOrder {
  orderNumber: string;
  customerName: string;
  status: string;
  carrier: string;
  trackingNumber: string;
  promoCode: string | null;
  discountCents: number;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  items: OrderItem[];
  statusHistory: OrderStatusEvent[];
  createdAt: string;
  updatedAt: string;
}

const PROGRESS_STEP_IDS = ["pending", "confirmed", "shipped", "completed"] as const;

export function OrderTrackerClient({
  settings,
  initialRef = "",
  initialEmail = "",
}: {
  settings: StoreSettings;
  initialRef?: string;
  initialEmail?: string;
}) {
  const { lang, isUrdu, t } = useStore();
  const [orderNumber, setOrderNumber] = useState(initialRef);
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackedOrder | null>(null);

  const sym = settings.currencySymbol || "$";

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResult(null);
        setError(
          isUrdu
            ? "اس ریفرنس نمبر اور ای میل کے ساتھ کوئی آرڈر نہیں ملا۔ براہِ کرم دونوں خانے دوبارہ چیک کریں۔"
            : data.error || "Order not found."
        );
        return;
      }
      setResult(data.order);
    } catch {
      setError(
        isUrdu
          ? "نیٹ ورک خرابی کے باعث آرڈر تلاش نہیں ہو سکا۔"
          : "Network error looking up your order."
      );
    } finally {
      setLoading(false);
    }
  };

  const currentStepIdx = result
    ? PROGRESS_STEP_IDS.findIndex((id) => id === result.status)
    : -1;

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#141413]">
      <SiteHeader settings={settings} />

      <main className="flex-1 max-w-3xl w-full mx-auto px-5 sm:px-8 py-14 lg:py-20 space-y-12">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#827F79] hover:text-[#141413] transition-colors mb-6"
          >
            <ArrowLeft className="h-3 w-3 rtl:rotate-180" />{" "}
            {t.track.backCollection}
          </Link>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#827F79]">
            {t.track.eyebrow}
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl font-light text-[#141413]">
            {t.track.heading}
          </h1>
          <p className="mt-3 text-sm text-[#5A5854] font-light max-w-lg leading-relaxed">
            {t.track.subtitle}
          </p>
        </div>

        <form
          onSubmit={handleLookup}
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
                {t.track.refLabel}
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
                placeholder="SA-4821A"
                className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm font-mono text-[#141413] focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                {t.track.emailLabel}
              </label>
              <input
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-7 py-3 bg-[#141413] text-white text-xs uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] disabled:opacity-50 transition-colors inline-flex items-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />{" "}
                {t.track.checking}
              </>
            ) : (
              t.track.checkStatus
            )}
          </button>
        </form>

        {result && (
          <div className="border border-[#E6E3DC] bg-white p-6 sm:p-8 space-y-8 animate-fade-up">
            {/* Order Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#827F79]">
                  {t.bag.reference}
                </p>
                <p
                  dir="ltr"
                  className="font-mono text-xl font-medium text-[#141413] mt-0.5 inline-block"
                >
                  {result.orderNumber}
                </p>
                <p className="text-xs text-[#6B6862] mt-1 font-light">
                  {t.track.placedOnFor(
                    new Date(result.createdAt).toLocaleDateString(),
                    result.customerName
                  )}
                </p>
              </div>
              <span
                className={cn(
                  "px-3 py-1.5 text-xs uppercase tracking-[0.14em] font-medium border",
                  result.status === "cancelled"
                    ? "border-[#7F2B28]/40 text-[#7F2B28] bg-[#7F2B28]/5"
                    : "border-[#141413] text-[#141413] bg-[#F7F6F2]"
                )}
              >
                {localizeOrderStatus(result.status, lang)}
              </span>
            </div>

            {/* Status Progress Stepper */}
            {result.status !== "cancelled" && (
              <div className="grid grid-cols-4 gap-2">
                {PROGRESS_STEP_IDS.map((stepId, idx) => {
                  const completed = currentStepIdx >= idx;
                  return (
                    <div key={stepId} className="space-y-2">
                      <div
                        className={cn(
                          "h-[2px] w-full transition-colors",
                          completed ? "bg-[#141413]" : "bg-[#E6E3DC]"
                        )}
                      />
                      <p
                        className={cn(
                          "text-[11px] uppercase tracking-[0.12em] flex items-center gap-1",
                          completed
                            ? "text-[#141413] font-medium"
                            : "text-[#9A968E]"
                        )}
                      >
                        {completed && <Check className="h-3 w-3 shrink-0" />}
                        <span className="truncate">
                          {t.track.steps[stepId]}
                        </span>
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Tracking Details */}
            {result.trackingNumber && (
              <div className="bg-[#F7F6F2] border border-[#E6E3DC] px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 text-[#5A5854]">
                  <Truck className="h-4 w-4 text-[#141413] stroke-[1.5]" />
                  <span>
                    {t.track.shipmentVia}{" "}
                    <strong className="text-[#141413]">
                      {result.carrier || t.track.courier}
                    </strong>
                  </span>
                </span>
                <span
                  dir="ltr"
                  className="font-mono font-medium text-[#141413]"
                >
                  {result.trackingNumber}
                </span>
              </div>
            )}

            {/* Items */}
            <div className="space-y-3">
              <h2 className="text-[11px] uppercase tracking-[0.18em] text-[#827F79] flex items-center gap-2">
                <Package className="h-3.5 w-3.5" /> {t.track.items}
              </h2>
              <ul className="divide-y divide-[#F0EEE9]">
                {result.items.map((item, i) => (
                  <li
                    key={i}
                    className="py-3 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="h-12 w-10 object-cover bg-[#F0EEE9] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-display text-lg text-[#141413] truncate">
                          {localizeProductTitleBySlug(
                            item.slug,
                            item.title,
                            lang
                          )}
                        </p>
                        <p className="text-xs text-[#827F79]">
                          {localizeVolume(item.volumeMl, lang)} · {t.bag.qty}{" "}
                          {item.quantity}
                        </p>
                      </div>
                    </div>
                    <span
                      dir="ltr"
                      className="tabular-nums text-xs text-[#141413] shrink-0"
                    >
                      {formatPrice(item.priceCents * item.quantity, sym)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="pt-3 border-t border-[#E6E3DC] space-y-1.5 text-xs">
                <div className="flex justify-between text-[#5A5854]">
                  <span>{t.bag.subtotal}</span>
                  <span dir="ltr" className="tabular-nums">
                    {formatPrice(result.subtotalCents, sym)}
                  </span>
                </div>
                {result.discountCents > 0 && (
                  <div className="flex justify-between text-[#2F4F3E]">
                    <span>
                      {t.bag.discount} ({result.promoCode})
                    </span>
                    <span dir="ltr" className="tabular-nums">
                      -{formatPrice(result.discountCents, sym)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#5A5854]">
                  <span>{t.bag.shipping}</span>
                  <span dir="ltr" className="tabular-nums">
                    {result.shippingCents === 0
                      ? t.bag.complimentary
                      : formatPrice(result.shippingCents, sym)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-medium text-[#141413] pt-2 border-t border-[#F0EEE9]">
                  <span>{t.bag.total}</span>
                  <span dir="ltr" className="tabular-nums">
                    {formatPrice(result.totalCents, sym)}
                  </span>
                </div>
              </div>
            </div>

            {/* Activity Timeline */}
            {result.statusHistory && result.statusHistory.length > 0 && (
              <div className="pt-6 border-t border-[#E6E3DC] space-y-3">
                <h2 className="text-[11px] uppercase tracking-[0.18em] text-[#827F79]">
                  {t.track.updates}
                </h2>
                <ol className="space-y-3 text-xs">
                  {[...result.statusHistory].reverse().map((ev, i) => (
                    <li
                      key={i}
                      className="flex items-start justify-between gap-4 border-s border-[#E6E3DC] ps-4"
                    >
                      <div>
                        <span className="uppercase tracking-[0.12em] text-[10.5px] font-medium text-[#141413]">
                          {localizeOrderStatus(ev.status, lang)}
                        </span>
                        <p className="text-[#5A5854] font-light mt-0.5">
                          {ev.note}
                        </p>
                      </div>
                      <span
                        dir="ltr"
                        className="text-[11px] text-[#827F79] shrink-0 tabular-nums"
                      >
                        {new Date(ev.timestamp).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </main>

      <SiteFooter settings={settings} />
      <ShoppingBagDrawer settings={settings} />
    </div>
  );
}
