import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatPrice(
  cents: number,
  currencySymbol: string = "$"
): string {
  const amount = cents / 100;
  const formatted = Number.isInteger(amount)
    ? amount.toLocaleString("en-US")
    : amount.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
  return `${currencySymbol}${formatted}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  if (/^\/images\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp|gif)$/i.test(trimmed)) {
    return !trimmed.includes("..");
  }
  if (/^\/api\/media\/[a-f0-9]{12,48}$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== "443") return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host === "0.0.0.0" ||
      host === "::1" ||
      /^\d+$/.test(host) ||
      /^0x[0-9a-f]+$/i.test(host)
    ) {
      return false;
    }
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const [a, b] = ipv4.slice(1).map(Number);
      if (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        (a === 100 && b >= 64 && b <= 127) ||
        a >= 224
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export function getBrandInitials(brandName: string): string {
  const words = brandName
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length === 0) return "SA";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export const PRODUCT_CATEGORIES = [
  { id: "all", label: "All" },
  { id: "eau-de-parfum", label: "Eau de Parfum" },
  { id: "attar-oils", label: "Perfume Oils" },
  { id: "home-incense", label: "Home" },
  { id: "discovery-sets", label: "Sets" },
] as const;

export type ProductCategoryId = (typeof PRODUCT_CATEGORIES)[number]["id"];

export function getCategoryLabel(category: string): string {
  const found = PRODUCT_CATEGORIES.find((c) => c.id === category);
  return found ? found.label : category.replace(/-/g, " ");
}

export const STUDIO_IMAGE_LIBRARY = [
  { url: "/images/product-sel-cedre.jpg", label: "Clear Flacon on Sand" },
  { url: "/images/product-sel-cedre-alt.jpg", label: "Flacon in Dune Light" },
  { url: "/images/product-bois-ambre.jpg", label: "Amber Spray in Hand" },
  { url: "/images/product-vetiver-mineral.jpg", label: "Celadon Bottle & Branches" },
  { url: "/images/pluie-de-pierre-signature.jpg", label: "SCENTSABAD · Stone Rain" },
  { url: "/images/scentsabad-campaign.jpg", label: "The signature campaign" },
  { url: "/images/product-rain-extrait.jpg", label: "Frosted Extrait in Rain" },
  { url: "/images/product-santal-brule.jpg", label: "Amber Oil on Travertine" },
  { url: "/images/product-oud-noir.jpg", label: "Dark Oil on Black Stone" },
  { url: "/images/product-ambre-cedar.jpg", label: "Amber Oils on Cedar Wood" },
  { url: "/images/product-lin-diffuser.jpg", label: "Minimal Reed Diffuser" },
  { url: "/images/product-amber-mist.jpg", label: "Room Mist on Walnut Tray" },
  { url: "/images/product-atelier-duo.jpg", label: "Amber Travel Duo" },
  { url: "/images/hero-marble.jpg", label: "Marble & River Stones Hero" },
  { url: "/images/hero-driftwood.jpg", label: "Driftwood & Smoke Campaign" },
  { url: "/images/atelier-lab.jpg", label: "Atelier Blending Lab" },
  { url: "/images/gallery-stones-amber.jpg", label: "Amber Bottle & Pebbles" },
] as const;

export const ORDER_STATUSES = [
  { id: "pending", label: "Pending" },
  { id: "confirmed", label: "Confirmed" },
  { id: "shipped", label: "Shipped" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
] as const;
