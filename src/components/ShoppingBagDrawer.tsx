"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import type { StoreSettings } from "@/db/schema";
import { formatPrice } from "@/lib/utils";
import {
  localizeProductTitleBySlug,
  localizeSettings,
  localizeVolume,
} from "@/lib/i18n";
import { useStore } from "./StoreProvider";

interface ShoppingBagDrawerProps {
  settings: StoreSettings;
}

interface PlacedOrderReceipt {
  orderNumber: string;
  promoCode: string | null;
  discountCents: number;
  totalCents: number;
  subtotalCents: number;
  shippingCents: number;
}

interface AppliedPromo {
  code: string;
  type: string;
  value: number;
  description: string;
  discountCents: number;
}

export function ShoppingBagDrawer({
  settings: rawSettings,
}: ShoppingBagDrawerProps) {
  const {
    lang,
    isUrdu,
    t,
    bag,
    bagSubtotalCents,
    bagOpen,
    setBagOpen,
    updateBagQty,
    removeFromBag,
    clearBag,
    showToast,
  } = useStore();

  const settings = localizeSettings(rawSettings, lang);

  const [step, setStep] = useState<"bag" | "checkout" | "confirmed">("bag");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PlacedOrderReceipt | null>(null);

  // Promo code state
  const [promoInput, setPromoInput] = useState("");
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [appliedPromo, setAppliedPromo] = useState<AppliedPromo | null>(null);

  useEffect(() => {
    if (!bagOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBagOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bagOpen, setBagOpen]);

  if (!bagOpen) return null;

  const activeStep = step === "confirmed" && bag.length > 0 ? "bag" : step;

  const sym = rawSettings.currencySymbol || "$";
  const threshold = rawSettings.freeShippingThresholdCents ?? 12000;
  const flatShipping = rawSettings.flatShippingCents ?? 1200;

  const discountCents = appliedPromo
    ? appliedPromo.type === "percentage"
      ? Math.round((bagSubtotalCents * appliedPromo.value) / 100)
      : Math.min(bagSubtotalCents, appliedPromo.value)
    : 0;

  const discountedSubtotal = Math.max(0, bagSubtotalCents - discountCents);
  const remainingForFree = Math.max(0, threshold - discountedSubtotal);
  const freeProgress =
    threshold > 0
      ? Math.min(100, (discountedSubtotal / threshold) * 100)
      : 100;
  const shippingCents =
    bag.length === 0 ? 0 : discountedSubtotal >= threshold ? 0 : flatShipping;
  const totalCents = discountedSubtotal + shippingCents;

  const handleApplyPromo = async () => {
    const trimmed = promoInput.trim().toUpperCase();
    if (!trimmed) return;
    setPromoError(null);
    setPromoLoading(true);
    try {
      const res = await fetch("/api/promos/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: trimmed,
          subtotalCents: bagSubtotalCents,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromoError(
          isUrdu
            ? "پرومو کوڈ درست نہیں یا اس آرڈر پر لاگو نہیں ہوتا۔"
            : data.error || "Invalid promo code."
        );
        return;
      }
      setAppliedPromo({
        code: data.code,
        type: data.type,
        value: data.value,
        description: data.description,
        discountCents: data.discountCents,
      });
      setPromoInput("");
      showToast(
        isUrdu
          ? `پرومو کوڈ ${data.code} لاگو کر دیا گیا۔`
          : `Applied code ${data.code}.`,
        "success"
      );
    } catch {
      setPromoError(
        isUrdu
          ? "پرومو کوڈ چیک نہیں ہو سکا۔"
          : "Unable to verify promo code."
      );
    } finally {
      setPromoLoading(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          shippingAddress,
          notes,
          promoCode: appliedPromo?.code ?? null,
          items: bag.map((b) => ({
            productId: b.productId,
            quantity: b.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          isUrdu
            ? data.error || "آرڈر مکمل کرنے میں دشواری پیش آئی۔"
            : data.error || "Unable to complete order request."
        );
        return;
      }
      setReceipt(data.order);
      clearBag();
      setAppliedPromo(null);
      setStep("confirmed");
      showToast(
        isUrdu
          ? `آپ کا آرڈر ${data.order.orderNumber} محفوظ ہو گیا۔`
          : `Order ${data.order.orderNumber} reserved.`,
        "success"
      );
    } catch {
      setError(
        isUrdu
          ? "نیٹ ورک خرابی کے باعث آرڈر بھیجا نہیں جا سکا۔"
          : "Network error submitting your order."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const totalQty = bag.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="fixed inset-0 z-[85] flex justify-end">
      <div
        className="fixed inset-0 bg-[#141413]/40 backdrop-blur-[1px]"
        onClick={() => setBagOpen(false)}
      />

      <aside className="relative z-10 w-full max-w-md bg-white border-s border-[#E6E3DC] drawer-shadow flex flex-col h-full animate-drawer-in">
        {/* Header */}
        <div className="px-6 py-5 bg-white text-[#141413] flex items-center justify-between border-b border-[#E6E3DC]">
          <div className="flex items-center gap-3">
            {activeStep === "checkout" && (
              <button
                type="button"
                onClick={() => setStep("bag")}
                className="p-1 -ms-1 text-[#5A5854] hover:text-[#141413]"
                aria-label="Back to bag"
              >
                <ArrowLeft className="h-4 w-4 stroke-[1.5] rtl:rotate-180" />
              </button>
            )}
            <h2 className="text-xs uppercase tracking-[0.18em] font-medium">
              {activeStep === "bag"
                ? `${t.bag.shoppingBag} (${totalQty})`
                : activeStep === "checkout"
                  ? t.bag.orderReservation
                  : t.bag.orderReceived}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setBagOpen(false)}
            className="p-1 text-[#5A5854] hover:text-[#141413] transition-colors"
            aria-label="Close bag"
          >
            <X className="h-5 w-5 stroke-[1.5]" />
          </button>
        </div>

        {/* Free shipping indicator */}
        {activeStep === "bag" && bag.length > 0 && threshold > 0 && (
          <div className="px-6 py-3 bg-[#F7F6F2] border-b border-[#E6E3DC]">
            <p className="text-[11.5px] text-[#5A5854] text-center mb-2">
              {remainingForFree === 0 ? (
                <span className="text-[#141413]">
                  {t.bag.freeShippingUnlocked}
                </span>
              ) : (
                t.bag.addMoreForFree(formatPrice(remainingForFree, sym))
              )}
            </p>
            <div className="h-[2px] w-full bg-[#E6E3DC] overflow-hidden">
              <div
                className="h-full bg-[#1B2420] transition-all duration-300"
                style={{ width: `${freeProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {activeStep === "confirmed" && receipt ? (
            <div className="text-center py-10 space-y-6">
              <div className="mx-auto h-12 w-12 flex items-center justify-center border border-[#141413] text-[#141413]">
                <Check className="h-5 w-5 stroke-[1.5]" />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#827F79]">
                  {t.bag.confirmationEyebrow}
                </p>
                <h3 className="font-display text-3xl font-normal text-[#141413] mt-2">
                  {t.bag.thankYou(
                    customerName.trim().split(" ")[0] || t.bag.guest
                  )}
                </h3>
                <p className="mt-3 text-[13px] text-[#5A5854] leading-relaxed max-w-xs mx-auto font-light">
                  {t.bag.confirmationBody(settings.brandName)}
                </p>
              </div>
              <div className="border-t border-b border-[#E6E3DC] py-4 text-start space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#827F79]">{t.bag.reference}</span>
                  <span
                    dir="ltr"
                    className="font-mono font-medium text-[#141413]"
                  >
                    {receipt.orderNumber}
                  </span>
                </div>
                {receipt.promoCode && receipt.discountCents > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#827F79]">
                      {t.bag.promo} ({receipt.promoCode})
                    </span>
                    <span dir="ltr" className="text-[#2F4F3E] tabular-nums">
                      -{formatPrice(receipt.discountCents, sym)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#827F79]">{t.bag.total}</span>
                  <span
                    dir="ltr"
                    className="font-medium text-[#141413] tabular-nums"
                  >
                    {formatPrice(receipt.totalCents, sym)}
                  </span>
                </div>
              </div>
              <div className="space-y-2.5">
                <Link
                  href={`/track?ref=${encodeURIComponent(receipt.orderNumber)}&email=${encodeURIComponent(customerEmail)}`}
                  onClick={() => {
                    setStep("bag");
                    setBagOpen(false);
                  }}
                  className="block w-full py-3.5 bg-[#141413] text-white text-xs uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] transition-colors text-center"
                >
                  {t.bag.trackOrderStatus}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setStep("bag");
                    setBagOpen(false);
                  }}
                  className="w-full py-3 border border-[#DCD8CE] text-[#141413] text-xs uppercase tracking-[0.16em] hover:border-[#141413] transition-colors"
                >
                  {t.bag.continueShopping}
                </button>
              </div>
            </div>
          ) : activeStep === "checkout" ? (
            <form
              id="bag-checkout-form"
              onSubmit={handleCheckout}
              className="space-y-4"
            >
              <p className="text-xs text-[#5A5854] leading-relaxed pb-2 font-light">
                {t.bag.checkoutIntro(settings.brandName)}
              </p>

              {error && (
                <div className="bg-[#7F2B28]/5 border border-[#7F2B28]/30 text-[#7F2B28] px-3 py-2 text-xs">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                  {t.bag.fullName}
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={isUrdu ? "آمنہ رحمٰن" : "Amina Rahman"}
                  className="w-full bg-white border border-[#D8D4CC] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                  {t.bag.email}
                </label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-white border border-[#D8D4CC] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                  {t.bag.phone}
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+92 300 1234567"
                  className="w-full bg-white border border-[#D8D4CC] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                  {t.bag.deliveryAddress}
                </label>
                <textarea
                  rows={2}
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder={t.bag.addressPlaceholder}
                  className="w-full bg-white border border-[#D8D4CC] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                  {t.bag.noteLabel}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t.bag.notePlaceholder}
                  className="w-full bg-white border border-[#D8D4CC] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                />
              </div>
            </form>
          ) : bag.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-5">
              <ShoppingBag className="h-7 w-7 stroke-[1.2] text-[#827F79]" />
              <div>
                <p className="font-display text-2xl font-normal text-[#141413]">
                  {t.bag.emptyTitle}
                </p>
                <p className="mt-1.5 text-xs text-[#6B6862] max-w-[230px] font-light leading-relaxed">
                  {t.bag.emptyBody}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                className="px-7 py-3 bg-[#141413] text-white text-xs uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] transition-colors"
              >
                {t.bag.exploreCollection}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <ul className="divide-y divide-[#E6E3DC]">
                {bag.map((item) => {
                  const localizedTitle = localizeProductTitleBySlug(
                    item.slug,
                    item.title,
                    lang
                  );
                  return (
                    <li
                      key={item.productId}
                      className="py-5 first:pt-0 flex gap-4"
                    >
                      <Link
                        href={`/product/${item.slug}`}
                        onClick={() => setBagOpen(false)}
                        className="h-24 w-20 shrink-0 bg-[#F0EEE9] overflow-hidden"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.imageUrl}
                          alt={localizedTitle}
                          className="h-full w-full object-cover"
                        />
                      </Link>
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/product/${item.slug}`}
                              onClick={() => setBagOpen(false)}
                              className="font-display text-lg font-normal text-[#141413] hover:text-[#8C7355] transition-colors truncate"
                            >
                              {localizedTitle}
                            </Link>
                            <button
                              type="button"
                              onClick={() => removeFromBag(item.productId)}
                              className="text-[#827F79] hover:text-[#141413] p-0.5 transition-colors"
                              aria-label={`Remove ${localizedTitle}`}
                            >
                              <Trash2 className="h-3.5 w-3.5 stroke-[1.5]" />
                            </button>
                          </div>
                          <p className="text-[11px] text-[#827F79]">
                            {localizeVolume(item.volumeMl, lang)}
                          </p>
                        </div>

                        <div className="flex items-center justify-between mt-3">
                          <div className="inline-flex items-center border border-[#E6E3DC]">
                            <button
                              type="button"
                              onClick={() =>
                                updateBagQty(item.productId, item.quantity - 1)
                              }
                              className="px-2.5 py-1 text-[#141413] hover:bg-[#F7F6F2]"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-3 text-xs tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateBagQty(item.productId, item.quantity + 1)
                              }
                              className="px-2.5 py-1 text-[#141413] hover:bg-[#F7F6F2]"
                              aria-label="Increase quantity"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                          <span
                            dir="ltr"
                            className="text-[13px] tabular-nums text-[#141413]"
                          >
                            {formatPrice(item.priceCents * item.quantity, sym)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Subtle Promo Code Section */}
              <div className="pt-4 border-t border-[#E6E3DC] space-y-2">
                {appliedPromo ? (
                  <div className="flex items-center justify-between gap-2 bg-[#F7F6F2] border border-[#E6E3DC] px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-2 text-[#141413]">
                      <Tag className="h-3.5 w-3.5 text-[#8C7355]" />
                      <strong className="font-mono">{appliedPromo.code}</strong>
                      <span className="text-[#6B6862]">
                        {appliedPromo.type === "percentage"
                          ? `${appliedPromo.value}% ${t.bag.off}`
                          : `${formatPrice(appliedPromo.value, sym)} ${t.bag.off}`}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setAppliedPromo(null)}
                      className="text-[11px] uppercase tracking-[0.12em] text-[#7F2B28] hover:underline"
                    >
                      {t.bag.remove}
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => {
                        setPromoInput(e.target.value.toUpperCase());
                        setPromoError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleApplyPromo();
                        }
                      }}
                      placeholder={t.bag.promoPlaceholder}
                      className="flex-1 bg-white border border-[#DCD8CE] px-3 py-2 text-xs font-mono uppercase text-[#141413] placeholder:font-sans placeholder:normal-case placeholder:text-[#827F79] focus:outline-none focus:border-[#141413]"
                    />
                    <button
                      type="button"
                      disabled={promoLoading || !promoInput.trim()}
                      onClick={() => void handleApplyPromo()}
                      className="px-4 py-2 border border-[#141413] text-[11px] uppercase tracking-[0.14em] font-medium text-[#141413] hover:bg-[#141413] hover:text-white disabled:opacity-40 transition-colors"
                    >
                      {promoLoading ? "…" : t.bag.apply}
                    </button>
                  </div>
                )}
                {promoError && (
                  <p className="text-[11px] text-[#7F2B28]">{promoError}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Totals */}
        {activeStep !== "confirmed" && bag.length > 0 && (
          <div className="px-6 py-5 bg-[#F7F6F2] border-t border-[#E6E3DC] space-y-4">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#5A5854]">
                <span>{t.bag.subtotal}</span>
                <span dir="ltr" className="tabular-nums">
                  {formatPrice(bagSubtotalCents, sym)}
                </span>
              </div>
              {appliedPromo && discountCents > 0 && (
                <div className="flex justify-between text-[#2F4F3E]">
                  <span>
                    {t.bag.discount} ({appliedPromo.code})
                  </span>
                  <span dir="ltr" className="tabular-nums">
                    -{formatPrice(discountCents, sym)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#5A5854]">
                <span>{t.bag.shipping}</span>
                <span dir="ltr" className="tabular-nums">
                  {shippingCents === 0
                    ? t.bag.complimentary
                    : formatPrice(shippingCents, sym)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-medium text-[#141413] pt-3 border-t border-[#E6E3DC]">
                <span className="uppercase tracking-[0.14em] text-xs">
                  {t.bag.total} ({rawSettings.currencyCode})
                </span>
                <span dir="ltr" className="tabular-nums">
                  {formatPrice(totalCents, sym)}
                </span>
              </div>
            </div>

            {activeStep === "bag" ? (
              <button
                type="button"
                onClick={() => setStep("checkout")}
                className="w-full py-3.5 bg-[#141413] text-white text-xs uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] transition-colors"
              >
                {t.bag.proceedToOrder}
              </button>
            ) : (
              <button
                type="submit"
                form="bag-checkout-form"
                disabled={submitting}
                className="w-full py-3.5 bg-[#141413] text-white text-xs uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />{" "}
                    {t.product.submitting}
                  </>
                ) : (
                  <>
                    {t.bag.confirmOrder} ·{" "}
                    <span dir="ltr" className="inline-block">
                      {formatPrice(totalCents, sym)}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
