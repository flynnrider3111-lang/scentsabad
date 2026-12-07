import "dotenv/config";
import { db, pool } from "@/db";
import { products, storeSettings } from "@/db/schema";
import { HOUSE_LOGO, HOUSE_NAME } from "@/lib/brand";
import { eq } from "drizzle-orm";

// A deliberate one-time branding change, never run from a storefront request.
// No catalog reseed, table reset, or changes to customer/order records.
async function applyIdentity() {
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(storeSettings).limit(1).for("update");
    if (!current) return; // Fresh installs receive the same identity during bootstrap.
    await tx.update(storeSettings).set({
      brandName: HOUSE_NAME,
      logoUrl: HOUSE_LOGO,
      showTempBadge: false,
      storyBody: current.storyBody.replace(/\bScents Abad\b/gi, HOUSE_NAME),
      heroImageUrl: current.heroImageUrl === "/images/hero-marble.jpg"
        ? "/images/scentsabad-campaign.jpg" : current.heroImageUrl,
      updatedAt: new Date(),
    }).where(eq(storeSettings.id, current.id));
    const [feature] = await tx.select().from(products).where(eq(products.slug, "pluie-de-pierre")).limit(1).for("update");
    if (feature && feature.primaryImageUrl === "/images/product-rain-extrait.jpg") {
      await tx.update(products).set({
        primaryImageUrl: "/images/pluie-de-pierre-signature.jpg",
        galleryImages: feature.galleryImages.map((url) => url === "/images/product-rain-extrait.jpg" ? "/images/pluie-de-pierre-signature.jpg" : url),
        updatedAt: new Date(),
      }).where(eq(products.id, feature.id));
    }
  });
  console.log("Applied the SCENTSABAD house identity.");
}
applyIdentity().catch((error: unknown) => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
