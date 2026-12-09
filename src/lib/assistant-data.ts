import { INITIAL_PRODUCTS } from "@/db/bootstrap";
import { HOUSE_NAME } from "@/lib/brand";

/**
 * Phase 1 catalog for the shop assistant: the static data built into the
 * code (the same products and settings the site seeds with). The assistant
 * answers from this, so it works without a live database connection.
 *
 * Phase 2 (live checking): swap getStaticStoreData() for a database query
 * in src/app/api/assistant/route.ts, so owner-portal edits reach the
 * assistant automatically. Nothing else in the route or widget changes.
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
