"use client";

import React, { useEffect, useState } from "react";
import { Check, Loader2, Plus, Trash2, X } from "lucide-react";
import type { Product } from "@/db/schema";
import { secureFetch } from "@/lib/client-security";
import { cn, formatPrice, PRODUCT_CATEGORIES } from "@/lib/utils";
import { ImageUploaderField } from "./ImageUploaderField";
import { useStore } from "./StoreProvider";

interface ProductEditDrawerProps {
  open: boolean;
  product: Product | null;
  currencySymbol?: string;
  onClose: () => void;
  onSaved: (product: Product, isNew: boolean) => void;
  onDeleted?: (productId: number) => void;
}

const BADGE_PRESETS = ["", "Signature", "Bestseller", "New", "Limited", "Set"];

export function ProductEditDrawer(props: ProductEditDrawerProps) {
  if (!props.open) return null;
  const drawerKey = props.product
    ? `product-${props.product.id}-${String(props.product.updatedAt)}`
    : "product-new";
  return <ProductEditDrawerInner key={drawerKey} {...props} />;
}

function ProductEditDrawerInner({
  product,
  currencySymbol = "$",
  onClose,
  onSaved,
  onDeleted,
}: ProductEditDrawerProps) {
  const { showToast } = useStore();
  const isNew = !product;

  const [title, setTitle] = useState(product?.title ?? "");
  const [subtitle, setSubtitle] = useState(
    product?.subtitle ?? "Sea salt, Atlas cedar & ambrette"
  );
  const [description, setDescription] = useState(product?.description ?? "");
  const [priceStr, setPriceStr] = useState(
    product ? (product.priceCents / 100).toString() : "160"
  );
  const [compareAtStr, setCompareAtStr] = useState(
    product?.compareAtPriceCents
      ? (product.compareAtPriceCents / 100).toString()
      : ""
  );
  const [volumeMl, setVolumeMl] = useState(
    product?.volumeMl ?? "50 ml / 1.7 fl oz"
  );
  const [category, setCategory] = useState<string>(
    product?.category ?? "eau-de-parfum"
  );
  const [concentration, setConcentration] = useState(
    product?.concentration ?? "Eau de Parfum 22%"
  );
  const [scentFamily, setScentFamily] = useState(
    product?.scentFamily ?? "Woody Mineral"
  );
  const [topNotes, setTopNotes] = useState(
    product?.topNotes ?? "Bergamot, Pink Pepper"
  );
  const [heartNotes, setHeartNotes] = useState(
    product?.heartNotes ?? "Orris Root, White Sage"
  );
  const [baseNotes, setBaseNotes] = useState(
    product?.baseNotes ?? "Atlas Cedar, Amber, Dry Musk"
  );
  const [longevity, setLongevity] = useState(
    product?.longevity ?? "8–10 Hours"
  );
  const [sillage, setSillage] = useState(
    product?.sillage ?? "Clean & Moderate"
  );
  const [badge, setBadge] = useState(product ? product.badge || "" : "New");
  const [primaryImageUrl, setPrimaryImageUrl] = useState(
    product?.primaryImageUrl ?? "/images/product-sel-cedre.jpg"
  );
  const [galleryImages, setGalleryImages] = useState<string[]>(
    product
      ? (product.galleryImages ?? []).filter(
          (u) => u && u !== product.primaryImageUrl
        )
      : []
  );
  const [addingGallerySlot, setAddingGallerySlot] = useState(false);
  const [newGalleryUrl, setNewGalleryUrl] = useState("");
  const [inStock, setInStock] = useState(product?.inStock ?? true);
  const [stockCount, setStockCount] = useState(
    String(product?.stockCount ?? 25)
  );
  const [isFeatured, setIsFeatured] = useState(product?.isFeatured ?? false);
  const [isPublished, setIsPublished] = useState(product?.isPublished ?? true);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"basics" | "notes" | "gallery">(
    "basics"
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const parsedPriceCents = Math.round(Number(priceStr || 0) * 100);
  const parsedCompareAtCents = compareAtStr.trim()
    ? Math.round(Number(compareAtStr) * 100)
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 2) {
      setError("Please enter a product title (at least 2 characters).");
      setActiveTab("basics");
      return;
    }
    if (description.trim().length < 5) {
      setError("Please enter a product description.");
      setActiveTab("basics");
      return;
    }
    if (!Number.isFinite(parsedPriceCents) || parsedPriceCents < 100) {
      setError("Please enter a valid price (minimum 1.00).");
      setActiveTab("basics");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        subtitle: subtitle.trim() || "Fine Fragrance",
        description: description.trim(),
        priceCents: parsedPriceCents,
        compareAtPriceCents:
          parsedCompareAtCents && parsedCompareAtCents > parsedPriceCents
            ? parsedCompareAtCents
            : null,
        volumeMl: volumeMl.trim() || "50 ml / 1.7 fl oz",
        category,
        concentration: concentration.trim() || "Eau de Parfum",
        scentFamily: scentFamily.trim() || "Woody",
        topNotes: topNotes.trim(),
        heartNotes: heartNotes.trim(),
        baseNotes: baseNotes.trim(),
        longevity: longevity.trim() || "8–10 Hours",
        sillage: sillage.trim() || "Moderate",
        badge: badge.trim() || null,
        primaryImageUrl,
        galleryImages: [primaryImageUrl, ...galleryImages].filter(Boolean),
        inStock,
        stockCount: Math.max(0, parseInt(stockCount || "0", 10) || 0),
        isFeatured,
        isPublished,
      };

      const res = await secureFetch(
        isNew ? "/api/products" : `/api/products/${product.id}`,
        {
          method: isNew ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save product.");
        return;
      }

      showToast(
        isNew
          ? `Added "${data.product.title}".`
          : `Saved "${data.product.title}".`,
        "success"
      );
      onSaved(data.product, isNew);
      onClose();
    } catch {
      setError("Network error while saving product.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!product) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await secureFetch(`/api/products/${product.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Could not delete product.");
        return;
      }
      showToast(`Deleted "${product.title}".`, "info");
      onDeleted?.(product.id);
      onClose();
    } catch {
      setError("Network error while deleting product.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex justify-end">
      <div
        className="fixed inset-0 bg-[#141413]/45 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-2xl bg-[#F7F6F2] border-s border-[#E6E3DC] drawer-shadow flex flex-col h-full animate-drawer-in">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-[#E6E3DC]">
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#827F79]">
              Product Editor
            </p>
            <h2 className="font-display text-2xl font-normal text-[#141413]">
              {isNew ? "New Fragrance" : product.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#5A5854] hover:text-[#141413] transition-colors"
            aria-label="Close editor"
          >
            <X className="h-5 w-5 stroke-[1.5]" />
          </button>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex border-b border-[#E6E3DC] bg-white px-6 gap-6">
          {[
            { id: "basics", label: "Photo, Title & Copy" },
            { id: "notes", label: "Notes & Specs" },
            {
              id: "gallery",
              label: `Gallery (${1 + galleryImages.length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setActiveTab(tab.id as "basics" | "notes" | "gallery")
              }
              className={cn(
                "py-3 text-[11px] uppercase tracking-[0.12em] font-medium border-b-2 transition-colors whitespace-nowrap",
                activeTab === tab.id
                  ? "border-[#141413] text-[#141413]"
                  : "border-transparent text-[#827F79] hover:text-[#141413]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Form Body */}
        <form
          id="product-edit-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-6 py-6 space-y-6"
        >
          {error && (
            <div className="bg-[#7F2B28]/5 border border-[#7F2B28]/35 text-[#7F2B28] px-4 py-3 text-xs">
              {error}
            </div>
          )}

          {activeTab === "basics" && (
            <>
              <ImageUploaderField
                label="Primary Product Picture"
                helperText="Upload a photo from your device, choose from the Studio Library, or paste an image link."
                value={primaryImageUrl}
                onChange={(url) => setPrimaryImageUrl(url)}
              />

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Product Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Salt & Cedar"
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Short Summary Line
                  </label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="e.g., Sea salt, Atlas cedar & white ambrette"
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413]">
                      Description *
                    </label>
                    <span className="text-[10px] text-[#827F79] tabular-nums">
                      {description.length} chars
                    </span>
                  </div>
                  <textarea
                    required
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the ingredients, mood, and wear profile..."
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm leading-relaxed text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Price ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={priceStr}
                    onChange={(e) => setPriceStr(e.target.value)}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm tabular-nums text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Compare-At Price
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={compareAtStr}
                    onChange={(e) => setCompareAtStr(e.target.value)}
                    placeholder="Optional"
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm tabular-nums text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Size / Volume
                  </label>
                  <input
                    type="text"
                    value={volumeMl}
                    onChange={(e) => setVolumeMl(e.target.value)}
                    placeholder="50 ml / 1.7 fl oz"
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                  >
                    {PRODUCT_CATEGORIES.filter((c) => c.id !== "all").map(
                      (c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Label Tag
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {BADGE_PRESETS.map((preset) => (
                      <button
                        key={preset || "none"}
                        type="button"
                        onClick={() => setBadge(preset)}
                        className={cn(
                          "px-2.5 py-1.5 text-[10px] uppercase tracking-[0.1em] border transition-colors",
                          badge === preset
                            ? "bg-[#141413] text-white border-[#141413]"
                            : "bg-white text-[#5A5854] border-[#DCD8CE] hover:border-[#141413]"
                        )}
                      >
                        {preset || "None"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <label className="flex items-center gap-2.5 border border-[#E6E3DC] bg-white px-3.5 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                    className="accent-[#141413] h-4 w-4"
                  />
                  <div>
                    <span className="block text-xs font-medium text-[#141413]">
                      Published
                    </span>
                    <span className="block text-[10px] text-[#827F79]">
                      {isPublished ? "Visible on store" : "Hidden draft"}
                    </span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 border border-[#E6E3DC] bg-white px-3.5 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="accent-[#141413] h-4 w-4"
                  />
                  <div>
                    <span className="block text-xs font-medium text-[#141413]">
                      Featured
                    </span>
                    <span className="block text-[10px] text-[#827F79]">
                      Priority piece
                    </span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 border border-[#E6E3DC] bg-white px-3.5 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inStock}
                    onChange={(e) => setInStock(e.target.checked)}
                    className="accent-[#141413] h-4 w-4"
                  />
                  <div>
                    <span className="block text-xs font-medium text-[#141413]">
                      In Stock
                    </span>
                    <span className="block text-[10px] text-[#827F79]">
                      {inStock ? "Available" : "Sold out"}
                    </span>
                  </div>
                </label>
              </div>

              {/* Clean Live Preview */}
              <div className="border border-[#E6E3DC] bg-white p-4">
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#827F79] mb-3">
                  Storefront Preview
                </p>
                <div className="flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={primaryImageUrl}
                    alt={title || "Preview"}
                    className="h-20 w-16 object-cover bg-[#F0EEE9] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {badge && (
                        <span className="text-[9.5px] uppercase tracking-[0.14em] text-[#8C7355]">
                          {badge}
                        </span>
                      )}
                      {!isPublished && (
                        <span className="text-[9.5px] uppercase tracking-[0.14em] text-[#827F79]">
                          · Draft
                        </span>
                      )}
                    </div>
                    <p className="font-display text-xl text-[#141413] truncate">
                      {title || "Untitled Fragrance"}
                    </p>
                    <p className="text-xs text-[#6B6862] truncate">
                      {subtitle || "Summary line"}
                    </p>
                    <p className="mt-1 text-xs tabular-nums text-[#141413]">
                      {formatPrice(
                        Number.isFinite(parsedPriceCents) ? parsedPriceCents : 0,
                        currencySymbol
                      )}{" "}
                      <span className="text-[#827F79]">· {volumeMl}</span>
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === "notes" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Olfactory Family
                  </label>
                  <input
                    type="text"
                    value={scentFamily}
                    onChange={(e) => setScentFamily(e.target.value)}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Concentration
                  </label>
                  <input
                    type="text"
                    value={concentration}
                    onChange={(e) => setConcentration(e.target.value)}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                  Top Notes
                </label>
                <input
                  type="text"
                  value={topNotes}
                  onChange={(e) => setTopNotes(e.target.value)}
                  className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                  Heart Notes
                </label>
                <input
                  type="text"
                  value={heartNotes}
                  onChange={(e) => setHeartNotes(e.target.value)}
                  className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                  Base Notes
                </label>
                <input
                  type="text"
                  value={baseNotes}
                  onChange={(e) => setBaseNotes(e.target.value)}
                  className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Longevity
                  </label>
                  <input
                    type="text"
                    value={longevity}
                    onChange={(e) => setLongevity(e.target.value)}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Sillage
                  </label>
                  <input
                    type="text"
                    value={sillage}
                    onChange={(e) => setSillage(e.target.value)}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413] mb-1.5">
                    Inventory Qty
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={stockCount}
                    onChange={(e) => setStockCount(e.target.value)}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "gallery" && (
            <div className="space-y-4">
              <p className="text-xs text-[#6B6862] leading-relaxed">
                Add additional angles or packaging shots. Click &ldquo;Set
                Main&rdquo; on any photo to change the cover image.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="relative border-2 border-[#141413] bg-[#F0EEE9] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={primaryImageUrl}
                    alt="Primary photo"
                    className="w-full aspect-[4/5] object-cover"
                  />
                  <span className="absolute top-2 left-2 bg-[#141413] text-white text-[9px] uppercase tracking-[0.12em] px-2 py-0.5">
                    Main
                  </span>
                </div>

                {galleryImages.map((imgUrl, idx) => (
                  <div
                    key={`${imgUrl}-${idx}`}
                    className="relative border border-[#E6E3DC] bg-[#F0EEE9] overflow-hidden"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgUrl}
                      alt={`Gallery ${idx + 2}`}
                      className="w-full aspect-[4/5] object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-2 bg-[#141413]/80 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const prevMain = primaryImageUrl;
                          setPrimaryImageUrl(imgUrl);
                          setGalleryImages((prev) => [
                            prevMain,
                            ...prev.filter((u, i) => i !== idx && u !== imgUrl),
                          ]);
                        }}
                        className="text-[9.5px] uppercase tracking-[0.1em] text-white hover:underline"
                      >
                        Set Main
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setGalleryImages((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="text-white/80 hover:text-white"
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {!addingGallerySlot && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewGalleryUrl("");
                      setAddingGallerySlot(true);
                    }}
                    className="aspect-[4/5] border border-dashed border-[#CFCBC2] bg-white hover:border-[#141413] flex flex-col items-center justify-center gap-2 text-[#5A5854] hover:text-[#141413] transition-colors"
                  >
                    <Plus className="h-5 w-5 stroke-[1.5]" />
                    <span className="text-[10.5px] uppercase tracking-[0.12em]">
                      Add Photo
                    </span>
                  </button>
                )}
              </div>

              {addingGallerySlot && (
                <div className="border border-[#141413] bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#141413]">
                      Add Gallery Photo
                    </span>
                    <button
                      type="button"
                      onClick={() => setAddingGallerySlot(false)}
                      className="text-xs text-[#6B6862] hover:text-[#141413]"
                    >
                      Cancel
                    </button>
                  </div>
                  <ImageUploaderField
                    label="Select Photo"
                    value={newGalleryUrl}
                    onChange={(url) => {
                      if (url && url !== primaryImageUrl) {
                        setGalleryImages((prev) =>
                          prev.includes(url) ? prev : [...prev, url]
                        );
                      }
                      setAddingGallerySlot(false);
                      setNewGalleryUrl("");
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-white border-t border-[#E6E3DC] flex flex-wrap items-center justify-between gap-3">
          {!isNew ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#7F2B28]">
                  Delete permanently?
                </span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="px-3 py-1.5 bg-[#7F2B28] text-white text-[10.5px] uppercase tracking-[0.12em] font-medium hover:bg-[#631F1D]"
                >
                  {deleting ? "Deleting…" : "Confirm"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1.5 text-xs text-[#5A5854] hover:text-[#141413]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 text-xs text-[#7F2B28] hover:underline underline-offset-2"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            )
          ) : (
            <span className="text-xs text-[#827F79]">
              Saves immediately to database
            </span>
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 border border-[#DCD8CE] text-[11px] uppercase tracking-[0.14em] text-[#141413] hover:border-[#141413] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="product-edit-form"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#141413] text-white text-[11px] uppercase tracking-[0.14em] font-medium hover:bg-[#2E2D2A] disabled:opacity-50 transition-colors"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  {isNew ? "Publish Product" : "Save Changes"}
                </>
              )}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
