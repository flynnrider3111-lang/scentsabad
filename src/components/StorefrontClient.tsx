"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, EyeOff, Lock, Pencil, Plus, X } from "lucide-react";
import type { Product, StoreSettings } from "@/db/schema";
import { cn, formatPrice, PRODUCT_CATEGORIES } from "@/lib/utils";
import {
  localizeCategory,
  localizeProduct,
  localizeSettings,
} from "@/lib/i18n";
import { SiteHeader } from "./SiteHeader";
import { HouseCampaign } from "./HouseCampaign";
import { SiteFooter } from "./SiteFooter";
import { ShoppingBagDrawer } from "./ShoppingBagDrawer";
import { ProductEditDrawer } from "./ProductEditDrawer";
import {
  StoreQuickEditDrawer,
  type QuickEditSection,
} from "./StoreQuickEditDrawer";
import { useStore } from "./StoreProvider";

interface StorefrontClientProps {
  initialSettings: StoreSettings;
  initialProducts: Product[];
}

export function StorefrontClient({
  initialSettings,
  initialProducts,
}: StorefrontClientProps) {
  const {
    lang,
    isUrdu,
    t,
    addToBag,
    owner,
    logoutOwner,
    editMode,
    setEditMode,
  } = useStore();

  const [rawSettings, setRawSettings] =
    useState<StoreSettings>(initialSettings);
  const [rawProducts, setRawProducts] = useState<Product[]>(initialProducts);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<
    "curated" | "price-asc" | "price-desc" | "newest"
  >("curated");

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productDrawerOpen, setProductDrawerOpen] = useState(false);
  const [quickEditOpen, setQuickEditOpen] = useState(false);
  const [quickEditSection, setQuickEditSection] =
    useState<QuickEditSection>("hero");

  useEffect(() => {
    if (!owner) return;
    let active = true;
    fetch("/api/products?includeDrafts=true", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.products) {
          setRawProducts(data.products);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [owner]);

  const settings = useMemo(
    () => localizeSettings(rawSettings, lang),
    [rawSettings, lang]
  );

  const sym = rawSettings.currencySymbol || "$";

  const visiblePairs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = rawProducts.filter((raw) => {
      if (!raw.isPublished && !(owner && editMode)) return false;
      if (selectedCategory !== "all" && raw.category !== selectedCategory) {
        return false;
      }
      if (q) {
        const urCopy = localizeProduct(raw, "ur");
        const hay = [
          raw.title,
          raw.subtitle,
          raw.description,
          raw.topNotes,
          raw.heartNotes,
          raw.baseNotes,
          raw.scentFamily,
          raw.concentration,
          urCopy.title,
          urCopy.subtitle,
          urCopy.description,
          urCopy.topNotes,
          urCopy.heartNotes,
          urCopy.baseNotes,
          urCopy.scentFamily,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    if (sortBy === "price-asc") {
      sorted.sort((a, b) => a.priceCents - b.priceCents);
    } else if (sortBy === "price-desc") {
      sorted.sort((a, b) => b.priceCents - a.priceCents);
    } else if (sortBy === "newest") {
      sorted.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } else {
      sorted.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    }

    return sorted.map((raw) => ({
      raw,
      display: localizeProduct(raw, lang),
    }));
  }, [rawProducts, selectedCategory, searchQuery, sortBy, owner, editMode, lang]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    for (const p of rawProducts) {
      if (!p.isPublished && !(owner && editMode)) continue;
      counts.all += 1;
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [rawProducts, owner, editMode]);

  const openQuickEdit = (section: QuickEditSection) => {
    setQuickEditSection(section);
    setQuickEditOpen(true);
  };

  const openEditProduct = (rawProduct: Product) => {
    setEditingProduct(rawProduct);
    setProductDrawerOpen(true);
  };

  const openNewProduct = () => {
    setEditingProduct(null);
    setProductDrawerOpen(true);
  };

  const handleProductSaved = (saved: Product, isNew: boolean) => {
    setRawProducts((prev) => {
      if (isNew) return [...prev, saved];
      return prev.map((p) => (p.id === saved.id ? saved : p));
    });
  };

  const handleProductDeleted = (id: number) => {
    setRawProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const jumpToCategory = (cat: string) => {
    setSelectedCategory(cat);
    setSearchQuery("");
    document
      .getElementById("collection")
      ?.scrollIntoView({ behavior: "smooth" });
  };


  return (
    <div className="min-h-screen flex flex-col bg-white text-[#141413]">
      <SiteHeader
        settings={rawSettings}
        onSelectCategory={setSelectedCategory}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onEditBrand={() => openQuickEdit("brand")}
      />

      <main className="flex-1">
        <HouseCampaign
          settings={settings}
          feature={rawProducts.find((p) => p.slug === "pluie-de-pierre")}
          onShop={() => jumpToCategory("all")}
          onEdit={() => openQuickEdit("hero")}
        />

        {/* ======================== PRODUCT CATALOG GRID ======================== */}
        <section
          id="collection"
          className="house-archive max-w-[1512px] mx-auto px-5 sm:px-8 lg:px-12 pt-16 lg:pt-20 pb-24 lg:pb-28"
        >
          {/* Centred Editorial Header */}
          <div className="text-center max-w-2xl mx-auto mb-10 lg:mb-12">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#8C7355] font-medium">
              {t.home.archiveEyebrow}
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-[2.9rem] leading-none font-light tracking-[-0.01em] text-[#141413]">
              {t.home.collectionHeading}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#6B6862] font-light">
              {t.home.collectionIntro}
            </p>
            <p className="mt-3 text-xs text-[#827F79] tabular-nums">
              {visiblePairs.length}{" "}
              {visiblePairs.length === 1 ? t.home.piece : t.home.pieces}
            </p>
            {owner && editMode && (
              <button
                type="button"
                onClick={openNewProduct}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-[#141413] text-white text-[11px] uppercase tracking-[0.14em] font-medium hover:bg-[#2E2D2A] transition-colors"
              >
                <Plus className="h-3.5 w-3.5" /> {t.home.newProduct}
              </button>
            )}
          </div>

          {/* Filter Underline Bar & Sort */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-b border-[#E6E3DC] py-3 mb-6">
            <div
              role="tablist"
              aria-label="Filter by category"
              className="flex items-center gap-6 overflow-x-auto no-scrollbar"
            >
              {PRODUCT_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                const num = categoryCounts[cat.id] || 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={cn(
                      "py-1 border-b transition-colors whitespace-nowrap shrink-0",
                      isUrdu
                        ? "text-[13px]"
                        : "text-[11px] uppercase tracking-[0.14em]",
                      active
                        ? "border-[#141413] text-[#141413] font-medium"
                        : "border-transparent text-[#78756E] hover:text-[#141413]"
                    )}
                  >
                    {localizeCategory(cat.id, lang)}
                    <span className="ms-1.5 text-[10px] text-[#9A968E] tabular-nums">
                      {num}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="inline-flex items-center gap-1.5 text-xs text-[#141413] bg-[#F0EEE9] px-2.5 py-1 hover:bg-[#E6E3DC] transition-colors"
                >
                  &ldquo;{searchQuery}&rdquo;
                  <X className="h-3 w-3" />
                </button>
              )}

              <label
                className={cn(
                  "inline-flex items-center gap-2 text-[#78756E]",
                  isUrdu
                    ? "text-xs"
                    : "text-[11px] uppercase tracking-[0.12em]"
                )}
              >
                <span className="hidden sm:inline">{t.home.sort}:</span>
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | "curated"
                        | "price-asc"
                        | "price-desc"
                        | "newest"
                    )
                  }
                  aria-label="Sort products"
                  className="bg-transparent text-[#141413] font-normal focus:outline-none cursor-pointer"
                >
                  <option value="curated">{t.home.sortFeatured}</option>
                  <option value="price-asc">{t.home.sortPriceAsc}</option>
                  <option value="price-desc">{t.home.sortPriceDesc}</option>
                  <option value="newest">{t.home.sortNewest}</option>
                </select>
              </label>
            </div>
          </div>

          {/* Best Sellers — two featured compositions */}
          {selectedCategory === "all" && !searchQuery.trim() && (
            <div className="mb-12 lg:mb-16">
              <div className="text-center max-w-xl mx-auto mb-8">
                <p className="text-[11px] uppercase tracking-[0.22em] text-[#8C7355] font-medium">
                  {t.home.bestSellersEyebrow}
                </p>
                <h3 className="mt-2 font-display text-2xl sm:text-3xl leading-tight font-light text-[#141413]">
                  {t.home.bestSellersHeading}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#6B6862] font-light">
                  {t.home.bestSellersIntro}
                </p>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
                {visiblePairs
                  .filter(({ raw }) => raw.isFeatured)
                  .sort((a, b) => a.raw.sortOrder - b.raw.sortOrder)
                  .slice(0, 2)
                  .map(({ raw, display: product }) => (
                    <article
                      key={raw.id}
                      className="group grid grid-cols-1 sm:grid-cols-2 bg-white border border-[#E6E3DC] overflow-hidden"
                    >
                      <Link
                        href={`/product/${raw.slug}`}
                        className="block aspect-[4/3] sm:aspect-auto sm:h-full overflow-hidden bg-[#F0EEE9]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={raw.primaryImageUrl}
                          alt={product.title}
                          className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                        />
                      </Link>
                      <div className="p-6 sm:p-8 flex flex-col">
                        {product.badge && (
                          <p className="text-[10px] uppercase tracking-[0.2em] text-[#8C7355] font-medium">
                            {product.badge}
                          </p>
                        )}
                        <h4 className="mt-2 font-display text-2xl leading-snug font-normal text-[#141413]">
                          <Link
                            href={`/product/${raw.slug}`}
                            className="hover:text-[#8C7355] transition-colors"
                          >
                            {product.title}
                          </Link>
                        </h4>
                        <p className="mt-1 text-[12px] text-[#6B6862] font-light leading-relaxed">
                          {product.subtitle}
                        </p>
                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {product.topNotes
                            .split(/[,،]/)
                            .map((n) => n.trim())
                            .filter(Boolean)
                            .slice(0, 3)
                            .map((note) => (
                              <span
                                key={note}
                                className="px-2.5 py-1 bg-[#F7F6F2] border border-[#E6E3DC] text-[10.5px] text-[#5A5854]"
                              >
                                {note}
                              </span>
                            ))}
                        </div>
                        <p className="mt-4 text-[11px] text-[#827F79]">
                          {product.concentration} ·{" "}
                          {product.volumeMl.split("/")[0]?.trim()}
                        </p>
                        <div className="mt-auto pt-5 flex items-center justify-between gap-3">
                          <span dir="ltr" className="flex items-baseline gap-2">
                            {raw.compareAtPriceCents &&
                              raw.compareAtPriceCents > raw.priceCents && (
                                <span className="text-[12px] line-through tabular-nums text-[#9A968E]">
                                  {formatPrice(raw.compareAtPriceCents, sym)}
                                </span>
                              )}
                            <span className="text-base tabular-nums text-[#141413]">
                              {formatPrice(raw.priceCents, sym)}
                            </span>
                          </span>
                          <button
                            type="button"
                            disabled={!raw.inStock}
                            onClick={() =>
                              addToBag({
                                productId: raw.id,
                                slug: raw.slug,
                                title: raw.title,
                                volumeMl: raw.volumeMl,
                                priceCents: raw.priceCents,
                                imageUrl: raw.primaryImageUrl,
                              })
                            }
                            className="px-5 py-2.5 bg-[#141413] text-white text-[11px] uppercase tracking-[0.14em] font-medium hover:bg-[#2E2D2A] disabled:opacity-40 transition-colors"
                          >
                            {raw.inStock ? t.home.addToBag : t.home.soldOut}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
              </div>
            </div>
          )}

          {/* Discreet Owner Live Edit Strip */}
          {owner && editMode && (
            <div className="mb-10 px-4 py-3 bg-[#F7F6F2] border border-[#141413] flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-[#141413]">
                <strong>{t.home.liveEditBannerStrong}</strong>{" "}
                {t.home.liveEditBannerBody}
              </span>
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="text-[11px] uppercase tracking-[0.14em] underline underline-offset-4 text-[#141413]"
              >
                {t.home.done}
              </button>
            </div>
          )}

          {/* 4-Column Borderless Gallery Grid */}
          {visiblePairs.length === 0 ? (
            <div className="bg-[#F7F6F2] py-24 px-6 text-center space-y-4">
              <p className="font-display text-3xl font-light text-[#141413]">
                {t.home.noProductsTitle}
              </p>
              <p className="text-xs text-[#6B6862] font-light">
                {t.home.noProductsBody}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("all");
                  setSearchQuery("");
                }}
                className="px-6 py-2.5 bg-[#141413] text-white text-[11px] uppercase tracking-[0.16em] hover:bg-[#2E2D2A] transition-colors"
              >
                {t.home.viewAll}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-12 lg:gap-y-16">
              {visiblePairs.map(({ raw, display: product }) => (
                <article
                  key={raw.id}
                  className={cn(
                    "group flex flex-col",
                    !raw.isPublished && "opacity-60"
                  )}
                >
                  {/* Flush Borderless Studio Frame */}
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#F0EEE9]">
                    <Link
                      href={`/product/${raw.slug}`}
                      className="block w-full h-full"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={raw.primaryImageUrl}
                        alt={product.title}
                        className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                      />
                    </Link>

                    {/* Minimal Corner Tag */}
                    <div className="absolute top-3 start-3 flex flex-col items-start gap-1 pointer-events-none">
                      {!raw.inStock ? (
                        <span className="px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] bg-white/95 text-[#7F2B28]">
                          {t.home.soldOut}
                        </span>
                      ) : product.badge ? (
                        <span className="px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] bg-white/92 text-[#141413]">
                          {product.badge}
                        </span>
                      ) : null}
                      {!raw.isPublished && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] bg-[#141413] text-white">
                          <EyeOff className="h-2.5 w-2.5" /> {t.home.draft}
                        </span>
                      )}
                    </div>

                    {/* Owner Live Edit Button */}
                    {owner && editMode && (
                      <button
                        type="button"
                        onClick={() => openEditProduct(raw)}
                        className="absolute top-3 end-3 z-10 inline-flex items-center gap-1 px-2.5 py-1 bg-[#141413] text-white text-[10px] uppercase tracking-[0.12em] font-medium hover:bg-[#2E2D2A] transition-colors"
                      >
                        <Pencil className="h-2.5 w-2.5" /> {t.home.edit}
                      </button>
                    )}

                    {/* Clean Flush Quick-Add on Desktop Hover */}
                    {raw.inStock && (
                      <div className="absolute inset-x-0 bottom-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200 hidden lg:block">
                        <button
                          type="button"
                          onClick={() =>
                            addToBag({
                              productId: raw.id,
                              slug: raw.slug,
                              title: raw.title,
                              volumeMl: raw.volumeMl,
                              priceCents: raw.priceCents,
                              imageUrl: raw.primaryImageUrl,
                            })
                          }
                          className={cn(
                            "w-full py-3 bg-[#141413]/92 hover:bg-[#141413] text-white font-medium transition-colors backdrop-blur-[2px]",
                            isUrdu
                              ? "text-xs"
                              : "text-[10px] uppercase tracking-[0.2em]"
                          )}
                        >
                          {t.home.quickAdd} —{" "}
                          <span dir="ltr" className="inline-block">
                            {formatPrice(raw.priceCents, sym)}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Clean Metadata Row */}
                  <div className="pt-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-baseline justify-between gap-3">
                        <h3
                          className={cn(
                            "font-display leading-snug font-normal text-[#141413] truncate",
                            isUrdu ? "text-[1.22rem]" : "text-[1.38rem]"
                          )}
                        >
                          <Link
                            href={`/product/${raw.slug}`}
                            className="hover:text-[#8C7355] transition-colors"
                          >
                            {product.title}
                          </Link>
                        </h3>
                        <div
                          dir="ltr"
                          className="flex items-baseline gap-1.5 shrink-0"
                        >
                          {raw.compareAtPriceCents &&
                            raw.compareAtPriceCents > raw.priceCents && (
                              <span className="text-[11px] line-through tabular-nums text-[#9A968E]">
                                {formatPrice(raw.compareAtPriceCents, sym)}
                              </span>
                            )}
                          <span className="text-[13px] tabular-nums text-[#141413] font-normal">
                            {formatPrice(raw.priceCents, sym)}
                          </span>
                        </div>
                      </div>

                      <p className="mt-1 text-[12px] text-[#6B6862] font-light leading-relaxed line-clamp-1">
                        {product.subtitle}
                      </p>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#8E8B84]">
                        {product.volumeMl.split("/")[0]?.trim()}
                      </span>
                      <button
                        type="button"
                        disabled={!raw.inStock}
                        onClick={() =>
                          addToBag({
                            productId: raw.id,
                            slug: raw.slug,
                            title: raw.title,
                            volumeMl: raw.volumeMl,
                            priceCents: raw.priceCents,
                            imageUrl: raw.primaryImageUrl,
                          })
                        }
                        className="lg:hidden text-[11px] uppercase tracking-[0.14em] text-[#141413] underline underline-offset-4 disabled:opacity-40"
                      >
                        {raw.inStock ? t.home.addToBag : t.home.soldOut}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* ======================== DUAL CATEGORY EDITORIAL BAND ======================== */}
        <section
          id="materials"
          className="bg-[#F7F6F2] border-t border-b border-[#E6E3DC]"
        >
          <div className="max-w-[1400px] mx-auto px-5 sm:px-8 lg:px-12 py-16 lg:py-24">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
              <button
                type="button"
                onClick={() => jumpToCategory("attar-oils")}
                className="group relative aspect-[4/3] w-full overflow-hidden bg-[#E9E6DF] text-start"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/product-ambre-cedar.jpg"
                  alt={t.home.purePerfumeOils}
                  className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-[#141413]/25 group-hover:bg-[#141413]/30 transition-colors" />
                <div className="absolute inset-x-0 bottom-0 p-7 sm:p-9 text-white flex items-end justify-between gap-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-white/85">
                      {t.home.alcoholFree}
                    </p>
                    <h3 className="mt-1.5 font-display text-2xl sm:text-4xl font-light">
                      {t.home.purePerfumeOils}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] border-b border-white/70 pb-0.5 shrink-0">
                    {t.home.explore}{" "}
                    <ArrowRight className="h-3 w-3 rtl:rotate-180" />
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => jumpToCategory("home-incense")}
                className="group relative aspect-[4/3] w-full overflow-hidden bg-[#E9E6DF] text-start"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/product-amber-mist.jpg"
                  alt={t.home.homeFragrances}
                  className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-[#141413]/25 group-hover:bg-[#141413]/30 transition-colors" />
                <div className="absolute inset-x-0 bottom-0 p-7 sm:p-9 text-white flex items-end justify-between gap-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-white/85">
                      {t.home.interiors}
                    </p>
                    <h3 className="mt-1.5 font-display text-2xl sm:text-4xl font-light">
                      {t.home.homeFragrances}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] border-b border-white/70 pb-0.5 shrink-0">
                    {t.home.explore}{" "}
                    <ArrowRight className="h-3 w-3 rtl:rotate-180" />
                  </span>
                </div>
              </button>
            </div>
          </div>
        </section>

        {/* ======================== HOUSE PROMISES ======================== */}
        <section className="bg-white border-b border-[#E6E3DC]">
          <div className="max-w-[1512px] mx-auto px-5 sm:px-8 lg:px-12 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-center">
            {[
              t.home.trustBatch,
              t.home.trustOils,
              rawProducts.length > 0 &&
              rawSettings.freeShippingThresholdCents <=
                Math.min(...rawProducts.map((p) => p.priceCents))
                ? t.home.trustFreeDelivery
                : t.home.trustShipping,
              t.home.trustCod,
              t.home.trustSample,
            ].map((promise) => (
              <p
                key={promise}
                className={cn(
                  "text-[#5A5854] leading-relaxed",
                  isUrdu
                    ? "text-xs"
                    : "text-[11px] uppercase tracking-[0.14em]"
                )}
              >
                {promise}
              </p>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter settings={rawSettings} />

      {/* Quiet Floating Owner Bar (only rendered for authenticated owner) */}
      {owner && (
        <div className="fixed bottom-5 start-5 z-[60] flex items-center bg-[#141413] text-white border border-[#2E2D2A] p-1">
          <button
            type="button"
            onClick={() => setEditMode(!editMode)}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 text-[10.5px] uppercase tracking-[0.14em] transition-colors",
              editMode
                ? "bg-white text-[#141413] font-medium"
                : "text-white hover:text-[#C6B39A]"
            )}
          >
            <Pencil className="h-3 w-3" />
            {editMode ? t.home.editingOn : t.home.editPage}
          </button>
          <button
            type="button"
            onClick={openNewProduct}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-[10.5px] uppercase tracking-[0.14em] text-white/85 hover:text-white border-s border-[#2E2D2A]"
          >
            <Plus className="h-3 w-3" /> {t.home.add}
          </button>
          <Link
            href="/owner"
            className="px-3 py-1.5 text-[10.5px] uppercase tracking-[0.14em] text-white/85 hover:text-white border-s border-[#2E2D2A]"
          >
            {t.nav.admin}
          </Link>
          <button
            type="button"
            onClick={() => void logoutOwner()}
            title="Lock & Sign Out"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[10.5px] uppercase tracking-[0.14em] text-[#E09B97] hover:text-white border-s border-[#2E2D2A]"
          >
            <Lock className="h-3 w-3" /> {t.owner.signOut}
          </button>
        </div>
      )}

      {/* Drawers */}
      <ShoppingBagDrawer settings={rawSettings} />

      <ProductEditDrawer
        open={productDrawerOpen}
        product={editingProduct}
        currencySymbol={sym}
        onClose={() => setProductDrawerOpen(false)}
        onSaved={handleProductSaved}
        onDeleted={handleProductDeleted}
      />

      <StoreQuickEditDrawer
        open={quickEditOpen}
        section={quickEditSection}
        settings={rawSettings}
        onClose={() => setQuickEditOpen(false)}
        onSaved={(next) => setRawSettings(next)}
      />
    </div>
  );
}
