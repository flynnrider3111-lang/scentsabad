import { db } from "@/db";
import { products } from "@/db/schema";
import { requireOwnerSession } from "@/lib/auth";
import { sanitizeCsvCell } from "@/lib/security";
import { asc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  try {
    const rows = await db
      .select()
      .from(products)
      .orderBy(asc(products.sortOrder), asc(products.id));

    const header = [
      "ID",
      "Slug",
      "Title",
      "Subtitle",
      "Category",
      "Concentration",
      "Volume",
      "Price",
      "Compare At",
      "Stock Count",
      "In Stock",
      "Published",
      "Badge",
    ];

    const lines = [header.map(sanitizeCsvCell).join(",")];

    for (const p of rows) {
      lines.push(
        [
          p.id,
          p.slug,
          p.title,
          p.subtitle,
          p.category,
          p.concentration,
          p.volumeMl,
          (p.priceCents / 100).toFixed(2),
          p.compareAtPriceCents ? (p.compareAtPriceCents / 100).toFixed(2) : "",
          p.stockCount,
          p.inStock ? "Yes" : "No",
          p.isPublished ? "Yes" : "No",
          p.badge ?? "",
        ]
          .map(sanitizeCsvCell)
          .join(",")
      );
    }

    const csv = lines.join("\r\n");
    const stamp = new Date().toISOString().slice(0, 10);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="SCENTSABAD-catalog-${stamp}.csv"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("GET /api/export/products error:", err);
    return Response.json(
      { error: "Unable to export catalog CSV." },
      { status: 500 }
    );
  }
}
