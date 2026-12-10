"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Minus, Pencil, Plus, Star } from "lucide-react";
import type { Product, StoreSettings } from "@/db/schema";
import { cn, formatPrice } from "@/lib/utils";
import {
  localizeCategory,
  localizeProduct,
  localizeReview,
} from "@/lib/i18n";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { ShoppingBagDrawer } from "./ShoppingBagDrawer";
import { ProductEditDrawer } from "./ProductEditDrawer";
import { StoreQuickEditDrawer } from "./StoreQuickEditDrawer";
import { useStore } from "./StoreProvider";

export interface PublicProductReview {
  id: number;
  productId: number;
  authorName: string;
  rating: number;
  headline: string;
  body: string;
  createdAt: string;
}

interface ProductDetailClientProps {
  initialSettings: StoreSettings;
  initialProduct: Product;
  relatedProducts: Product[];
  initialReviews?: PublicProductReview[];
}

export function ProductDetailClient({
  initialSettings,
  initialProduct,
  relatedProducts,
  initialReviews = [],
}: ProductDetailClientProps) {
  const router = useRouter();
  const { lang, isUrdu, t, addToBag, owner, editMode, showToast } = useStore();

  const [rawSettings, setRawSettings] =
    useState<StoreSettings>(initialSettings);
  const [rawProduct, setRawProduct] = useState<Product>(initialProduct);
  const [quantity, setQuantity] = useState(1);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);

  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [brandDrawerOpen, setBrandDrawerOpen] = useState(false);

  // Reviews state
  const [reviews, setReviews] = useState<PublicProductReview[]>(initialReviews);
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [reviewName, setReviewName] = useState("");
  const [reviewEmail, setReviewEmail] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewHeadline, setReviewHeadline] = useState("");
  const [reviewBody, setReviewBody] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const product = useMemo(
    () => localizeProduct(rawProduct, lang),
    [rawProduct, lang]
  );

  const sym = rawSettings.currencySymbol || "$";

  // Delivery is free for every order the store can take when the
  // free-shipping threshold sits below the cheapest product's price.
  const deliveryIsFree =
    rawSettings.freeShippingThresholdCents <= rawProduct.priceCents;

  const gallery = useMemo(() => {
    const unique = new Set<string>();
    if (rawProduct.primaryImageUrl) unique.add(rawProduct.primaryImageUrl);
    for (const img of rawProduct.galleryImages ?? []) {
      if (img) unique.add(img);
    }
    return Array.from(unique);
  }, [rawProduct]);

  const activeImage = gallery[selectedImageIdx] || rawProduct.primaryImageUrl;

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return null;
    const avg =
      reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    return avg.toFixed(1);
  }, [reviews]);

  const localizedReviews = useMemo(
    () => reviews.map((rev) => localizeReview(rev, lang)),
    [reviews, lang]
  );

  const localizedRelated = useMemo(
    () =>
      relatedProducts.map((rel) => ({
        raw: rel,
        display: localizeProduct(rel, lang),
      })),
    [relatedProducts, lang]
  );

  const handleSaved = (updated: Product) => {
    setRawProduct(updated);
    setSelectedImageIdx(0);
    if (updated.slug !== initialProduct.slug) {
      router.replace(`/product/${updated.slug}`);
    }
  };

  const handleDeleted = () => {
    router.push("/");
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setReviewSubmitting(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: rawProduct.id,
          authorName: reviewName,
          authorEmail: reviewEmail,
          rating: reviewRating,
          headline: reviewHeadline,
          body: reviewBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewError(
          isUrdu
            ? "تبصرہ بھیجنے میں دشواری پیش آئی۔"
            : data.error || "Unable to post review."
        );
        return;
      }
      setReviews((prev) => [data.review, ...prev]);
      setReviewName("");
      setReviewEmail("");
      setReviewHeadline("");
      setReviewBody("");
      setReviewRating(5);
      setReviewFormOpen(false);
      showToast(
        isUrdu
          ? "آپ کی قیمتی رائے کا شکریہ۔"
          : "Thank you for sharing your impression.",
        "success"
      );
    } catch {
      setReviewError(
        isUrdu
          ? "نیٹ ورک خرابی کے باعث تبصرہ نہیں بھیجا جا سکا۔"
          : "Network error submitting review."
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#141413]">
      <SiteHeader
        settings={rawSettings}
        onEditBrand={() => setBrandDrawerOpen(true)}
      />

      <main className="flex-1">
        {/* Breadcrumb */}
        <div className="max-w-[1400px] mx-auto px-5 sm:px-8 lg:px-12 pt-6 pb-2 flex items-center justify-between gap-3">
          <nav
            aria-label="Breadcrumb"
            className={cn(
              "flex items-center gap-2 text-[#827F79]",
              isUrdu ? "text-xs" : "text-[11px] uppercase tracking-[0.14em]"
            )}
          >
            <Link
              href="/#collection"
              className="inline-flex items-center gap-1.5 text-[#141413] hover:text-[#8C7355] transition-colors"
            >
              <ArrowLeft className="h-3 w-3 rtl:rotate-180" />{" "}
              {t.product.backCollection}
            </Link>
            <span>/</span>
            <span>{localizeCategory(rawProduct.category, lang)}</span>
          </nav>

          {owner && (
            <button
              type="button"
              onClick={() => setEditDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#141413] text-white text-[10.5px] uppercase tracking-[0.14em] font-medium hover:bg-[#2E2D2A] transition-colors"
            >
              <Pencil className="h-3 w-3" /> {t.product.editProduct}
            </button>
          )}
        </div>

        {/* Main 2-Column Editorial Product Stage */}
        <section className="max-w-[1400px] mx-auto px-5 sm:px-8 lg:px-12 py-8 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
            {/* Gallery Column */}
            <div className="lg:col-span-7 space-y-4">
              <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#F0EEE9]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeImage}
                  alt={product.title}
                  className="w-full h-full object-cover object-center"
                />

                {owner && editMode && (
                  <button
                    type="button"
                    onClick={() => setEditDrawerOpen(true)}
                    className="absolute bottom-4 end-4 inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#141413] text-white text-[10.5px] uppercase tracking-[0.14em] font-medium hover:bg-[#2E2D2A]"
                  >
                    <Pencil className="h-3 w-3" /> {t.product.changePhoto}
                  </button>
                )}
              </div>

              {gallery.length > 1 && (
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
                  {gallery.map((imgUrl, idx) => (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => setSelectedImageIdx(idx)}
                      className={cn(
                        "aspect-[4/5] overflow-hidden bg-[#F0EEE9] border transition-all",
                        idx === selectedImageIdx
                          ? "border-[#141413]"
                          : "border-transparent opacity-65 hover:opacity-100"
                      )}
                      aria-label={`View image ${idx + 1}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgUrl}
                        alt={`${product.title} view ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Details Column */}
            <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-8">
              <div className="space-y-3 pb-7 border-b border-[#E6E3DC]">
                <div className="flex flex-wrap items-center gap-2.5 text-[11px] uppercase tracking-[0.16em] text-[#827F79]">
                  <span>{product.concentration}</span>
                  <span>·</span>
                  <span>{product.scentFamily}</span>
                  {avgRating && (
                    <>
                      <span>·</span>
                      <a
                        href="#reviews"
                        dir="ltr"
                        className="text-[#141413] hover:text-[#8C7355] transition-colors inline-block"
                      >
                        {avgRating} / 5 ({reviews.length})
                      </a>
                    </>
                  )}
                  {!rawProduct.isPublished && (
                    <span className="px-2 py-0.5 bg-[#141413] text-white text-[9.5px]">
                      {t.home.draft}
                    </span>
                  )}
                </div>

                <h1
                  className={cn(
                    "font-display font-light text-[#141413]",
                    isUrdu
                      ? "text-3xl sm:text-4xl"
                      : "text-4xl sm:text-5xl leading-[1.05]"
                  )}
                >
                  {product.title}
                </h1>

                <p className="text-[14px] text-[#5A5854] font-light">
                  {product.subtitle}
                </p>

                <div className="pt-3 flex items-baseline justify-between gap-4">
                  <div dir="ltr" className="flex items-baseline gap-2.5">
                    <span className="text-xl tabular-nums text-[#141413] font-normal">
                      {formatPrice(rawProduct.priceCents, sym)}
                    </span>
                    {rawProduct.compareAtPriceCents &&
                      rawProduct.compareAtPriceCents >
                        rawProduct.priceCents && (
                        <span className="text-sm line-through tabular-nums text-[#9A968E]">
                          {formatPrice(rawProduct.compareAtPriceCents, sym)}
                        </span>
                      )}
                  </div>
                  <span className="text-xs text-[#6B6862]">
                    {product.volumeMl}
                  </span>
                </div>
              </div>

              {/* Description */}
              <p className="text-[14.5px] leading-[1.9] text-[#3F3D39] font-light whitespace-pre-line">
                {product.description}
              </p>

              {/* Quantity & Add to Bag */}
              <div className="space-y-3">
                <div className="flex gap-3">
                  <div className="inline-flex items-center justify-between border border-[#D8D4CC] w-28 shrink-0">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="px-3 py-3.5 text-[#141413] hover:bg-[#F7F6F2] transition-colors"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-xs tabular-nums">{quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuantity((q) =>
                          Math.min(
                            Math.max(1, rawProduct.stockCount || 20),
                            q + 1
                          )
                        )
                      }
                      className="px-3 py-3.5 text-[#141413] hover:bg-[#F7F6F2] transition-colors"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!rawProduct.inStock || rawProduct.stockCount <= 0}
                    onClick={() =>
                      addToBag(
                        {
                          productId: rawProduct.id,
                          slug: rawProduct.slug,
                          title: rawProduct.title,
                          volumeMl: rawProduct.volumeMl,
                          priceCents: rawProduct.priceCents,
                          imageUrl: rawProduct.primaryImageUrl,
                        },
                        quantity
                      )
                    }
                    className={cn(
                      "flex-1 py-3.5 px-6 bg-[#141413] text-white font-medium hover:bg-[#2E2D2A] disabled:bg-[#A8A39B] disabled:cursor-not-allowed transition-colors",
                      isUrdu
                        ? "text-xs"
                        : "text-[11px] uppercase tracking-[0.18em]"
                    )}
                  >
                    {rawProduct.inStock && rawProduct.stockCount > 0 ? (
                      <>
                        {t.product.addToBag} —{" "}
                        <span dir="ltr" className="inline-block">
                          {formatPrice(rawProduct.priceCents * quantity, sym)}
                        </span>
                      </>
                    ) : (
                      t.product.soldOut
                    )}
                  </button>
                </div>

                <p className="text-[12px] text-[#78756E] font-light">
                  {rawProduct.inStock && rawProduct.stockCount > 0
                    ? rawProduct.stockCount <= 5
                      ? deliveryIsFree
                        ? t.product.lowStockFreeDelivery(rawProduct.stockCount)
                        : t.product.lowStockNotice(
                            rawProduct.stockCount,
                            formatPrice(
                              rawSettings.freeShippingThresholdCents,
                              sym
                            )
                          )
                      : deliveryIsFree
                        ? t.product.inStockFreeDelivery
                        : t.product.inStockNotice(
                            formatPrice(
                              rawSettings.freeShippingThresholdCents,
                              sym
                            )
                          )
                    : t.product.outOfStockNotice}
                </p>
              </div>

              {/* Olfactory Notes */}
              {(product.topNotes || product.heartNotes || product.baseNotes) && (
                <div className="pt-6 border-t border-[#E6E3DC] space-y-4">
                  <h2 className="text-[11px] uppercase tracking-[0.18em] text-[#827F79]">
                    {t.product.notesHeading}
                  </h2>
                  <dl className="divide-y divide-[#F0EEE9] text-[13.5px]">
                    {product.topNotes && (
                      <div className="py-2.5 grid grid-cols-[96px_1fr] gap-3">
                        <dt className="text-[#827F79]">{t.product.top}</dt>
                        <dd className="text-[#141413] font-light">
                          {product.topNotes}
                        </dd>
                      </div>
                    )}
                    {product.heartNotes && (
                      <div className="py-2.5 grid grid-cols-[96px_1fr] gap-3">
                        <dt className="text-[#827F79]">{t.product.heart}</dt>
                        <dd className="text-[#141413] font-light">
                          {product.heartNotes}
                        </dd>
                      </div>
                    )}
                    {product.baseNotes && (
                      <div className="py-2.5 grid grid-cols-[96px_1fr] gap-3">
                        <dt className="text-[#827F79]">{t.product.base}</dt>
                        <dd className="text-[#141413] font-light">
                          {product.baseNotes}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}

              {/* Specifications */}
              <div className="pt-6 border-t border-[#E6E3DC] space-y-4">
                <h2 className="text-[11px] uppercase tracking-[0.18em] text-[#827F79]">
                  {t.product.detailsHeading}
                </h2>
                <dl className="grid grid-cols-2 gap-y-4 gap-x-6 text-[13.5px]">
                  <div>
                    <dt className="text-[11px] text-[#827F79]">
                      {t.product.longevity}
                    </dt>
                    <dd className="mt-0.5 text-[#141413] font-light">
                      {product.longevity}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#827F79]">
                      {t.product.sillage}
                    </dt>
                    <dd className="mt-0.5 text-[#141413] font-light">
                      {product.sillage}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#827F79]">
                      {t.product.family}
                    </dt>
                    <dd className="mt-0.5 text-[#141413] font-light">
                      {product.scentFamily}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#827F79]">
                      {t.product.volume}
                    </dt>
                    <dd className="mt-0.5 text-[#141413] font-light">
                      {product.volumeMl}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* ======================== CLIENT IMPRESSIONS / REVIEWS ======================== */}
        <section id="reviews" className="border-t border-[#E6E3DC] bg-white">
          <div className="max-w-[1400px] mx-auto px-5 sm:px-8 lg:px-12 py-16 lg:py-20">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E6E3DC]">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#827F79]">
                  {t.product.impressionsEyebrow}
                </p>
                <div className="mt-2 flex items-baseline gap-4">
                  <h2 className="font-display text-3xl font-light text-[#141413]">
                    {t.product.reviewsHeading}
                  </h2>
                  {avgRating && (
                    <span className="text-xs text-[#6B6862] tabular-nums">
                      {avgRating} {t.product.outOf5} · {reviews.length}{" "}
                      {reviews.length === 1
                        ? t.product.noteSingular
                        : t.product.notePlural}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setReviewFormOpen((v) => !v)}
                className={cn(
                  "px-5 py-2.5 border border-[#141413] font-medium text-[#141413] hover:bg-[#141413] hover:text-white transition-colors self-start sm:self-auto",
                  isUrdu ? "text-xs" : "text-[10.5px] uppercase tracking-[0.16em]"
                )}
              >
                {reviewFormOpen ? t.product.cancel : t.product.writeReview}
              </button>
            </div>

            {reviewFormOpen && (
              <form
                onSubmit={handleReviewSubmit}
                className="mt-8 bg-[#F7F6F2] border border-[#E6E3DC] p-6 sm:p-8 max-w-2xl space-y-5"
              >
                {reviewError && (
                  <div className="bg-[#7F2B28]/5 border border-[#7F2B28]/30 text-[#7F2B28] px-3.5 py-2.5 text-xs">
                    {reviewError}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-2">
                    {t.product.ratingLabel}
                  </label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        className="p-1"
                        aria-label={`Rate ${star} out of 5`}
                      >
                        <Star
                          className={cn(
                            "h-4 w-4 transition-colors",
                            star <= reviewRating
                              ? "fill-[#141413] text-[#141413]"
                              : "text-[#CFCBC2]"
                          )}
                        />
                      </button>
                    ))}
                    <span
                      dir="ltr"
                      className="ms-2 text-xs text-[#6B6862] tabular-nums inline-block"
                    >
                      {reviewRating} / 5
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                      {t.product.nameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={reviewName}
                      onChange={(e) => setReviewName(e.target.value)}
                      placeholder={t.product.namePlaceholder}
                      className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                      {t.product.emailPrivateLabel}
                    </label>
                    <input
                      type="email"
                      required
                      value={reviewEmail}
                      onChange={(e) => setReviewEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                    {t.product.headlineLabel}
                  </label>
                  <input
                    type="text"
                    value={reviewHeadline}
                    onChange={(e) => setReviewHeadline(e.target.value)}
                    placeholder={t.product.headlinePlaceholder}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#5A5854] mb-1.5">
                    {t.product.impressionLabel}
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={8}
                    value={reviewBody}
                    onChange={(e) => setReviewBody(e.target.value)}
                    placeholder={t.product.impressionPlaceholder}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm leading-relaxed focus:outline-none focus:border-[#141413]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={reviewSubmitting}
                  className="px-7 py-3 bg-[#141413] text-white text-xs uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {reviewSubmitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />{" "}
                      {t.product.submitting}
                    </>
                  ) : (
                    t.product.postReview
                  )}
                </button>
              </form>
            )}

            {localizedReviews.length === 0 ? (
              <p className="mt-8 text-sm text-[#78756E] font-light">
                {t.product.noReviewsYet(product.title)}
              </p>
            ) : (
              <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {localizedReviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="border-t border-[#E6E3DC] pt-5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={cn(
                              "h-3 w-3",
                              s <= rev.rating
                                ? "fill-[#141413] text-[#141413]"
                                : "text-[#DCD8CE]"
                            )}
                          />
                        ))}
                      </div>
                      <span
                        dir="ltr"
                        className="text-[11px] text-[#827F79] tabular-nums"
                      >
                        {new Date(rev.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    {rev.headline && (
                      <h3 className="font-display text-xl font-normal text-[#141413]">
                        {rev.headline}
                      </h3>
                    )}
                    <p className="text-[13.5px] text-[#54524E] font-light leading-relaxed">
                      {rev.body}
                    </p>
                    <p className="text-[11.5px] uppercase tracking-[0.14em] text-[#827F79] pt-1">
                      {rev.authorName}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Related Fragrances */}
        {localizedRelated.length > 0 && (
          <section className="border-t border-[#E6E3DC] bg-[#F7F6F2] py-20">
            <div className="max-w-[1400px] mx-auto px-5 sm:px-8 lg:px-12">
              <div className="flex items-end justify-between gap-4 mb-10">
                <h2 className="font-display text-3xl font-light text-[#141413]">
                  {t.product.relatedHeading}
                </h2>
                <Link
                  href="/#collection"
                  className="text-xs uppercase tracking-[0.14em] text-[#5A5854] hover:text-[#141413] transition-colors"
                >
                  {t.product.viewAll}
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 lg:gap-8">
                {localizedRelated.map(({ raw: relRaw, display: rel }) => (
                  <Link
                    key={relRaw.id}
                    href={`/product/${relRaw.slug}`}
                    className="group flex flex-col"
                  >
                    <div className="aspect-[3/4] overflow-hidden bg-[#EAE7E0]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={relRaw.primaryImageUrl}
                        alt={rel.title}
                        className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="pt-4 flex items-baseline justify-between gap-3">
                      <div>
                        <h3 className="font-display text-xl font-normal text-[#141413] group-hover:text-[#8C7355] transition-colors">
                          {rel.title}
                        </h3>
                        <p className="text-xs text-[#6B6862] font-light mt-0.5 line-clamp-1">
                          {rel.subtitle}
                        </p>
                      </div>
                      <span
                        dir="ltr"
                        className="text-[13px] tabular-nums text-[#141413] shrink-0"
                      >
                        {formatPrice(relRaw.priceCents, sym)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <SiteFooter settings={rawSettings} />
      <ShoppingBagDrawer settings={rawSettings} />

      <ProductEditDrawer
        open={editDrawerOpen}
        product={rawProduct}
        currencySymbol={sym}
        onClose={() => setEditDrawerOpen(false)}
        onSaved={handleSaved}
        onDeleted={handleDeleted}
      />

      <StoreQuickEditDrawer
        open={brandDrawerOpen}
        section="brand"
        settings={rawSettings}
        onClose={() => setBrandDrawerOpen(false)}
        onSaved={(next) => setRawSettings(next)}
      />
    </div>
  );
}
