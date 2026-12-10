import { db } from "@/db";
import { getStoreSettingsSafe, INITIAL_PRODUCTS } from "@/db/bootstrap";
import { HOUSE_NAME } from "@/lib/brand";
import { products, promoCodes } from "@/db/schema";
import { and, asc, eq, gt, isNull, or } from "drizzle-orm";

/**
 * Shop assistant data.
 *
 * Live data is the default: getLiveStoreData() reads the same database
 * tables the storefront shows (published products, store settings, active
 * promo codes), so anything changed in the owner portal reaches the
 * assistant automatically — including prices.
 *
 * getStaticStoreData() is only a fallback when the database read fails, so
 * the assistant still answers instead of erroring. It holds the seed
 * catalog built into the code (the same products and settings the site
 * seeds with).
 */
export function getStaticStoreData() {
  const products = INITIAL_PRODUCTS.filter((p) => p.isPublished).map((p) => ({
    slug: p.slug,
    title: p.title,
    subtitle: p.subtitle,
    description: p.description,
    priceCents: p.priceCents,
    compareAtPriceCents: p.compareAtPriceCents,
    volumeMl: p.volumeMl,
    category: p.category,
    concentration: p.concentration,
    scentFamily: p.scentFamily,
    topNotes: p.topNotes,
    heartNotes: p.heartNotes,
    baseNotes: p.baseNotes,
    longevity: p.longevity,
    sillage: p.sillage,
    badge: p.badge,
    inStock: p.inStock,
  }));

  const settings = {
    brandName: HOUSE_NAME,
    brandTagline: "Fine Fragrances",
    announcementText:
      "Complimentary shipping & sample vial on orders over Rs 10,000",
    heroSubheadline:
      "Small-batch eau de parfum, pure botanical oils, and home scents compounded from raw woods, mineral resins, and cold-pressed extracts.",
    storyHeadline: "",
    storyBody: "",
    footerNote:
      "Independent fragrance house crafting small-batch eau de parfum, pure alcohol-free perfume oils, and objects for the home.",
    contactEmail: "concierge@scentsabad.com",
    contactPhone: "+1 (555) 284-1904",
    instagramHandle: "@scentsabad",
    currencySymbol: "Rs",
    currencyCode: "PKR",
    freeShippingThresholdCents: 1000000,
    flatShippingCents: 20000,
  };

  const promos = [
    {
      code: "WELCOME10",
      description: "10% off your first order",
      type: "percentage",
      value: 10,
      minOrderCents: 0,
    },
    {
      code: "ATELIER25",
      description: "Rs 2,500 off orders over Rs 18,000",
      type: "fixed",
      value: 250000,
      minOrderCents: 1800000,
    },
  ];

  return { products, settings, promos };
}

/** Live store data: the same rows the storefront shows, read from the
 * database on every question. Owner-portal edits (prices, descriptions,
 * settings, promos) are picked up automatically. */
export async function getLiveStoreData() {
  const [liveProducts, settingsRow, livePromos] = await Promise.all([
    db
      .select()
      .from(products)
      .where(eq(products.isPublished, true))
      .orderBy(asc(products.sortOrder), asc(products.id)),
    getStoreSettingsSafe(),
    db
      .select()
      .from(promoCodes)
      .where(
        and(
          eq(promoCodes.isActive, true),
          or(
            isNull(promoCodes.expiresAt),
            gt(promoCodes.expiresAt, new Date())
          )
        )
      ),
  ]);

  const productRows = liveProducts.map((p) => ({
    slug: p.slug,
    title: p.title,
    subtitle: p.subtitle,
    description: p.description,
    priceCents: p.priceCents,
    compareAtPriceCents: p.compareAtPriceCents,
    volumeMl: p.volumeMl,
    category: p.category,
    concentration: p.concentration,
    scentFamily: p.scentFamily,
    topNotes: p.topNotes,
    heartNotes: p.heartNotes,
    baseNotes: p.baseNotes,
    longevity: p.longevity,
    sillage: p.sillage,
    badge: p.badge,
    inStock: p.inStock,
  }));

  const settings = settingsRow
    ? {
        brandName: settingsRow.brandName,
        brandTagline: settingsRow.brandTagline,
        announcementText: settingsRow.announcementText,
        heroSubheadline: settingsRow.heroSubheadline,
        storyHeadline: settingsRow.storyHeadline,
        storyBody: settingsRow.storyBody,
        footerNote: settingsRow.footerNote,
        contactEmail: settingsRow.contactEmail,
        contactPhone: settingsRow.contactPhone,
        instagramHandle: settingsRow.instagramHandle,
        currencySymbol: settingsRow.currencySymbol,
        currencyCode: settingsRow.currencyCode,
        freeShippingThresholdCents: settingsRow.freeShippingThresholdCents,
        flatShippingCents: settingsRow.flatShippingCents,
      }
    : null;

  const promos = livePromos.map((promo) => ({
    code: promo.code,
    description: promo.description,
    type: promo.type,
    value: promo.value,
    minOrderCents: promo.minOrderCents,
  }));

  return { products: productRows, settings, promos };
}
