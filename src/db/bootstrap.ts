import { HOUSE_NAME } from "@/lib/brand";
import { db } from "@/db";
import {
  ownerSessions,
  ownerUsers,
  productReviews,
  products,
  promoCodes,
  roles,
  storeSettings,
} from "@/db/schema";
import { count, eq } from "drizzle-orm";
import { hashPassword, isArgon2idHash } from "@/lib/passwords";
import crypto from "crypto";

export const INITIAL_PRODUCTS = [
  {
    slug: "sel-and-cedre",
    title: "Salt & Cedar",
    subtitle: "Sea salt, dry Atlas cedar & white ambrette",
    description:
      "Clean coastal air cut with dry timber. Salt & Cedar opens with crisp Calabrian bergamot and mineral sea salt before settling into pale Atlas cedar, papery orris, and warm skin musk. Designed for effortless daily wear in any season.",
    priceCents: 650000,
    compareAtPriceCents: null,
    volumeMl: "50 ml / 1.7 fl oz",
    category: "eau-de-parfum",
    concentration: "Eau de Parfum 22%",
    scentFamily: "Woody Mineral",
    topNotes: "Sea Salt, Calabrian Bergamot, Pink Pepper",
    heartNotes: "Driftwood, Orris Root, White Sage",
    baseNotes: "Atlas Cedar, Ambrette Seed, Dry Musk",
    longevity: "8–10 Hours",
    sillage: "Clean & Moderate",
    badge: "Signature",
    primaryImageUrl: "/images/product-sel-cedre.jpg",
    galleryImages: [
      "/images/product-sel-cedre.jpg",
      "/images/product-ambre-cedar.jpg",
      "/images/scentsabad-campaign.jpg",
    ],
    inStock: true,
    stockCount: 34,
    isFeatured: true,
    isPublished: true,
    sortOrder: 1,
  },
  {
    slug: "bois-ambre",
    title: "Amber Wood",
    subtitle: "Warm labdanum, smoked tea & spiced amber",
    description:
      "Quiet evening warmth housed in UV-protective amber glass. Crushed cardamom and dry black tea fold slowly into resinous labdanum, roasted tonka, and aged Virginia cedar. Rich without sweetness, grounded and tailored.",
    priceCents: 750000,
    compareAtPriceCents: null,
    volumeMl: "50 ml / 1.7 fl oz",
    category: "eau-de-parfum",
    concentration: "Extrait de Parfum 28%",
    scentFamily: "Amber Woody",
    topNotes: "Green Cardamom, Bitter Orange, Saffron",
    heartNotes: "Smoked Black Tea, Cistus Labdanum, Incense",
    baseNotes: "Warm Amber Resin, Virginia Cedar, Suede",
    longevity: "10–12 Hours",
    sillage: "Moderate & Warm",
    badge: "Bestseller",
    primaryImageUrl: "/images/product-bois-ambre.jpg",
    galleryImages: [
      "/images/product-bois-ambre.jpg",
      "/images/product-amber-mist.jpg",
      "/images/product-ambre-cedar.jpg",
    ],
    inStock: true,
    stockCount: 24,
    isFeatured: true,
    isPublished: true,
    sortOrder: 2,
  },
  {
    slug: "vetiver-mineral",
    title: "Mineral Vetiver",
    subtitle: "Crushed fig leaf, damp root & green cypress",
    description:
      "An architectural green composition built around earthy Haitian vetiver root. Sharp cypress needles and bruised fig leaf brighten the opening, resting over dry oakmoss, pale sandalwood, and cool river stone.",
    priceCents: 600000,
    compareAtPriceCents: null,
    volumeMl: "50 ml / 1.7 fl oz",
    category: "eau-de-parfum",
    concentration: "Eau de Parfum 20%",
    scentFamily: "Green Woody",
    topNotes: "Fig Leaf, Petitgrain, Lemon Rind",
    heartNotes: "Mediterranean Cypress, Angelica, Galbanum",
    baseNotes: "Haitian Vetiver, Oakmoss, Pale Sandalwood",
    longevity: "8–10 Hours",
    sillage: "Crisp & Composed",
    badge: "New",
    primaryImageUrl: "/images/product-vetiver-mineral.jpg",
    galleryImages: [
      "/images/product-vetiver-mineral.jpg",
      "/images/scentsabad-campaign.jpg",
    ],
    inStock: true,
    stockCount: 29,
    isFeatured: true,
    isPublished: true,
    sortOrder: 3,
  },
  {
    slug: "pluie-de-pierre",
    title: "Stone Rain",
    subtitle: "Rain on slate, juniper berry & cold incense",
    description:
      "Inspired by sudden rain over dark stone. Crisp juniper berry and crushed eucalyptus cool the skin immediately, giving way to dry Somalian frankincense, violet leaf, and silver birch.",
    priceCents: 850000,
    compareAtPriceCents: 950000,
    volumeMl: "50 ml / 1.7 fl oz",
    category: "eau-de-parfum",
    concentration: "Extrait de Parfum 30%",
    scentFamily: "Aromatic Mineral",
    topNotes: "Juniper Berry, Bergamot, Rain Accord",
    heartNotes: "Violet Leaf, Cold Frankincense, Black Pepper",
    baseNotes: "Silver Birch, Grey Amber, Cashmere Wood",
    longevity: "10–12 Hours",
    sillage: "Distinct & Crisp",
    badge: "Limited",
    primaryImageUrl: "/images/pluie-de-pierre-signature.jpg",
    galleryImages: [
      "/images/pluie-de-pierre-signature.jpg",
      "/images/scentsabad-campaign.jpg",
      "/images/product-amber-mist.jpg",
    ],
    inStock: true,
    stockCount: 16,
    isFeatured: true,
    isPublished: true,
    sortOrder: 4,
  },
  {
    slug: "santal-brule-oil",
    title: "Burnished Sandalwood Oil",
    subtitle: "Pure alcohol-free oil · Sandalwood & myrrh",
    description:
      "Concentrated botanical oil formulated without alcohol for close, slow diffusion with body heat. Creamy Mysore sandalwood, sweet myrrh tears, and faint toasted papyrus wear like a second skin alone or layered under any spray.",
    priceCents: 450000,
    compareAtPriceCents: null,
    volumeMl: "30 ml / 1.0 fl oz",
    category: "attar-oils",
    concentration: "Pure Perfume Oil",
    scentFamily: "Creamy Wood",
    topNotes: "Cardamom Seed, Elemi Resin",
    heartNotes: "Papyrus, Sweet Myrrh, Soft Iris",
    baseNotes: "Mysore Sandalwood, Benzoin, Skin Musk",
    longevity: "14+ Hours",
    sillage: "Intimate Aura",
    badge: null,
    primaryImageUrl: "/images/product-santal-brule.jpg",
    galleryImages: [
      "/images/product-santal-brule.jpg",
      "/images/product-ambre-cedar.jpg",
    ],
    inStock: true,
    stockCount: 19,
    isFeatured: false,
    isPublished: true,
    sortOrder: 5,
  },
  {
    slug: "oud-noir-oil",
    title: "Oud Noir Oil",
    subtitle: "Pure alcohol-free oil · Dark agarwood & rose",
    description:
      "Aged heartwood resin softened with a whisper of dry damask rose and saffron thread. Deep, composed, and remarkably smooth—one drop on the wrist carries cleanly from evening through morning.",
    priceCents: 550000,
    compareAtPriceCents: null,
    volumeMl: "15 ml / 0.5 fl oz",
    category: "attar-oils",
    concentration: "Pure Attar Oil",
    scentFamily: "Smoked Oud",
    topNotes: "Red Saffron, Clove Bud, Nutmeg",
    heartNotes: "Dry Damask Rose, Guaiac Smoke",
    baseNotes: "Aged Assam Oud, Patchouli, Labdanum",
    longevity: "16+ Hours",
    sillage: "Deep & Intimate",
    badge: "Limited",
    primaryImageUrl: "/images/product-oud-noir.jpg",
    galleryImages: [
      "/images/product-oud-noir.jpg",
      "/images/product-ambre-cedar.jpg",
    ],
    inStock: true,
    stockCount: 12,
    isFeatured: true,
    isPublished: true,
    sortOrder: 6,
  },
  {
    slug: "lin-and-iris-diffuser",
    title: "Lin & Iris Diffuser",
    subtitle: "Home fragrance vessel · Pressed linen & white cedar",
    description:
      "Understated continuous scent for living spaces and quiet studies. Crisp pressed cotton, powdery Florentine iris, and sunlit white cedar presented in a clean glass vessel with natural uncoated reeds.",
    priceCents: 350000,
    compareAtPriceCents: null,
    volumeMl: "200 ml / 6.7 fl oz",
    category: "home-incense",
    concentration: "Botanical Room Oil",
    scentFamily: "Clean Floral Wood",
    topNotes: "White Tea, Aldehydes, Lemon Leaf",
    heartNotes: "Florentine Iris, Pressed Linen, Mimosa",
    baseNotes: "White Cedar, Clean Musk, Tonka",
    longevity: "4–5 Months",
    sillage: "Balanced Room Scent",
    badge: null,
    primaryImageUrl: "/images/product-lin-diffuser.jpg",
    galleryImages: [
      "/images/product-lin-diffuser.jpg",
      "/images/product-amber-mist.jpg",
    ],
    inStock: true,
    stockCount: 28,
    isFeatured: false,
    isPublished: true,
    sortOrder: 7,
  },
  {
    slug: "atelier-oil-duo",
    title: "The Atelier Oil Duo",
    subtitle: "30 ml + 10 ml travel pairing · Santal & Oud",
    description:
      "Two signature alcohol-free perfume oils paired for home and transit. Wear Burnished Sandalwood Oil through daylight hours and layer Oud Noir into the evening for a bespoke woody-resinous signature.",
    priceCents: 500000,
    compareAtPriceCents: 600000,
    volumeMl: "30 ml + 10 ml",
    category: "discovery-sets",
    concentration: "Pure Perfume Oils",
    scentFamily: "Woody & Resinous",
    topNotes: "Cardamom, Saffron, Elemi",
    heartNotes: "Papyrus, Dry Rose, Myrrh",
    baseNotes: "Sandalwood, Aged Oud, Amber",
    longevity: "14+ Hours",
    sillage: "Layerable Wardrobe",
    badge: "Set",
    primaryImageUrl: "/images/product-atelier-duo.jpg",
    galleryImages: [
      "/images/product-atelier-duo.jpg",
      "/images/product-ambre-cedar.jpg",
    ],
    inStock: true,
    stockCount: 36,
    isFeatured: true,
    isPublished: true,
    sortOrder: 8,
  },
];

let seedPromise: Promise<void> | null = null;

async function runSeedInternal(): Promise<void> {
  // 1. Ensure singleton store_settings exists
  const [{ total: settingsCount }] = await db
    .select({ total: count() })
    .from(storeSettings);

  if (Number(settingsCount) === 0) {
    await db.insert(storeSettings).values({
      brandName: HOUSE_NAME,
      brandTagline: "Fine Fragrances",
      showTempBadge: false,
      logoUrl: "/brand/scentsabad-logo-universal.png",
      logoSubtext: "PERFUMES",
      announcementText:
        "Complimentary shipping & sample vial on orders over Rs 10,000",
      currencySymbol: "Rs",
      currencyCode: "PKR",
      freeShippingThresholdCents: 1000000,
      flatShippingCents: 20000,
    });
  }

  // 2. Seed least-privilege RBAC roles. Registration can only assign "customer".
  await db.insert(roles).values([
    { slug: "customer", label: "Customer", permissions: ["orders:create", "reviews:create"], isSystem: true },
    { slug: "support", label: "Support", permissions: ["orders:read", "inquiries:read"], isSystem: true },
  ]).onConflictDoNothing();

  // 3. Initialize only the least-privilege customer role. Never seed a demo administrator.
  await db.insert(roles).values({
    slug: "customer",
    label: "Customer",
    permissions: ["orders:create", "reviews:create"],
    isSystem: true,
  }).onConflictDoNothing();

  // 4. Retire every pre-Argon2 administrator credential, including the previously
  // public demo password. Only the one-time deployment bootstrap may replace it.
  const legacyOwners = await db.select().from(ownerUsers);
  for (const administrator of legacyOwners) {
    if (administrator.isActive && !isArgon2idHash(administrator.passwordHash)) {
      const unavailableRandomPassword = crypto.randomBytes(48).toString("base64url");
      await db.update(ownerUsers).set({
        passwordHash: await hashPassword(unavailableRandomPassword),
        isActive: false,
        isVerified: false,
        mfaRequired: true,
        updatedAt: new Date(),
      }).where(eq(ownerUsers.id, administrator.id));
      await db.delete(ownerSessions).where(eq(ownerSessions.userId, administrator.id));
    }
  }

  // 4. Seed products only if catalog is empty
  const [{ total: productCount }] = await db
    .select({ total: count() })
    .from(products);

  if (Number(productCount) === 0) {
    for (const item of INITIAL_PRODUCTS) {
      await db.insert(products).values(item).onConflictDoNothing();
    }
  }

  // 4. Seed sample promo codes only if empty
  const [{ total: promoCount }] = await db
    .select({ total: count() })
    .from(promoCodes);

  if (Number(promoCount) === 0) {
    await db
      .insert(promoCodes)
      .values([
        {
          code: "WELCOME10",
          description: "10% off your first order",
          type: "percentage",
          value: 10,
          minOrderCents: 0,
          maxUses: null,
          usedCount: 0,
          isActive: true,
        },
        {
          code: "ATELIER25",
          description: "Rs 2,500 off orders over Rs 18,000",
          type: "fixed",
          value: 250000,
          minOrderCents: 1800000,
          maxUses: 100,
          usedCount: 0,
          isActive: true,
        },
      ])
      .onConflictDoNothing();
  }

  // 5. Seed a few authentic product reviews only if empty
  const [{ total: reviewCount }] = await db
    .select({ total: count() })
    .from(productReviews);

  if (Number(reviewCount) === 0) {
    const [selCedre] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, "sel-and-cedre"))
      .limit(1);
    const [boisAmbre] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, "bois-ambre"))
      .limit(1);
    const [oudNoir] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, "oud-noir-oil"))
      .limit(1);

    const seedReviews = [];
    if (selCedre) {
      seedReviews.push(
        {
          productId: selCedre.id,
          authorName: "Nadia K.",
          authorEmail: "nadia@example.com",
          rating: 5,
          headline: "Clean, dry, never sharp",
          body: "Wears like linen and sun-dried cedarwood. Subtle enough for the office yet still noticeable on my collar at the end of the day.",
          isApproved: true,
        },
        {
          productId: selCedre.id,
          authorName: "Daniel R.",
          authorEmail: "daniel@example.com",
          rating: 5,
          headline: "Quiet daily signature",
          body: "Zero synthetic sweetness. The salt opening settles into a very calm woody skin scent within twenty minutes.",
          isApproved: true,
        }
      );
    }
    if (boisAmbre) {
      seedReviews.push({
        productId: boisAmbre.id,
        authorName: "Sana M.",
        authorEmail: "sana@example.com",
        rating: 5,
        headline: "Warm smoked tea done right",
        body: "Most amber perfumes turn cloying on me, but the cardamom and dry black tea keep this tailored and composed well into the evening.",
        isApproved: true,
      });
    }
    if (oudNoir) {
      seedReviews.push({
        productId: oudNoir.id,
        authorName: "Tariq A.",
        authorEmail: "tariq@example.com",
        rating: 5,
        headline: "Remarkably smooth oil",
        body: "Two drops on the wrist last all evening. Deep agarwood balanced by dry rose without feeling loud.",
        isApproved: true,
      });
    }

    if (seedReviews.length > 0) {
      await db.insert(productReviews).values(seedReviews);
    }
  }
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeedInternal().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}

export async function getStoreSettingsSafe() {
  await ensureSeeded();
  const rows = await db.select().from(storeSettings).limit(1);
  return rows[0];
}
