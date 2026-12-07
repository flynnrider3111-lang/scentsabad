import { z } from "zod";
import { isSafeImageUrl, sanitizeText } from "./security";

const cleanString = (minLen: number, maxLen: number, msg?: string) =>
  z
    .string()
    .transform(sanitizeText)
    .pipe(
      minLen > 0
        ? z.string().min(minLen, msg || `Must be at least ${minLen} characters`).max(maxLen)
        : z.string().max(maxLen)
    );

const safeImageSchema = z
  .string()
  .trim()
  .min(1, "Image URL is required")
  .max(1024)
  .refine(
    isSafeImageUrl,
    "Please upload an image or provide a valid https:// public image URL"
  );

const optionalSafeImageSchema = z
  .string()
  .trim()
  .max(1024)
  .nullable()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine(
    (val) => val === null || isSafeImageUrl(val),
    "Please upload an image or provide a valid https:// public image URL"
  );

// Invisible anti-bot honeypot field: legitimate browsers leave it empty or undefined
const honeypotField = z
  .string()
  .max(0, "Bot submission rejected")
  .optional()
  .default("");

export const productCreateSchema = z
  .object({
    title: cleanString(2, 120, "Title must be at least 2 characters"),
    slug: cleanString(0, 100).optional(),
    subtitle: cleanString(2, 180, "Subtitle is required"),
    description: cleanString(5, 4000, "Description is required"),
    priceCents: z
      .number()
      .int()
      .min(100, "Price must be at least $1.00")
      .max(10000000),
    compareAtPriceCents: z
      .number()
      .int()
      .min(100)
      .max(10000000)
      .nullable()
      .optional(),
    volumeMl: cleanString(1, 60).default("50 ml / 1.7 fl oz"),
    category: z
      .enum(["eau-de-parfum", "attar-oils", "home-incense", "discovery-sets"])
      .default("eau-de-parfum"),
    concentration: cleanString(1, 80).default("Eau de Parfum"),
    scentFamily: cleanString(1, 80).default("Woody Mineral"),
    topNotes: cleanString(0, 300).default(""),
    heartNotes: cleanString(0, 300).default(""),
    baseNotes: cleanString(0, 300).default(""),
    longevity: cleanString(0, 80).default("8–10 Hours"),
    sillage: cleanString(0, 80).default("Moderate"),
    badge: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().max(32))
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    primaryImageUrl: safeImageSchema,
    galleryImages: z.array(safeImageSchema).max(10).default([]),
    inStock: z.boolean().default(true),
    stockCount: z.number().int().min(0).max(100000).default(25),
    isFeatured: z.boolean().default(false),
    isPublished: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(10000).default(0),
  })
  .strict();

export const productUpdateSchema = productCreateSchema.partial().strict();

export const storeSettingsUpdateSchema = z
  .object({
    brandName: cleanString(2, 80, "Brand name is required").optional(),
    brandTagline: cleanString(2, 140).optional(),
    showTempBadge: z.boolean().optional(),
    logoUrl: optionalSafeImageSchema,
    logoSubtext: cleanString(0, 80).optional(),
    announcementText: cleanString(0, 240).optional(),
    heroEyebrow: cleanString(0, 120).optional(),
    heroHeadline: cleanString(2, 200).optional(),
    heroSubheadline: cleanString(0, 500).optional(),
    heroCtaText: cleanString(1, 60).optional(),
    heroSecondaryCtaText: cleanString(0, 60).optional(),
    heroImageUrl: safeImageSchema.optional(),
    storyEyebrow: cleanString(0, 120).optional(),
    storyHeadline: cleanString(2, 200).optional(),
    storyBody: cleanString(5, 3000).optional(),
    storyImageUrl: safeImageSchema.optional(),
    contactEmail: z
      .string()
      .trim()
      .max(120)
      .email("Enter a valid contact email")
      .optional(),
    contactPhone: cleanString(0, 40).optional(),
    instagramHandle: cleanString(0, 60).optional(),
    currencySymbol: cleanString(1, 6).optional(),
    currencyCode: cleanString(3, 6).optional(),
    freeShippingThresholdCents: z.number().int().min(0).max(1000000).optional(),
    flatShippingCents: z.number().int().min(0).max(100000).optional(),
    footerNote: cleanString(0, 400).optional(),
  })
  .strict();

export const orderCreateSchema = z
  .object({
    customerName: cleanString(2, 120, "Full name is required"),
    customerEmail: z
      .string()
      .trim()
      .max(120)
      .email("Valid email address is required"),
    customerPhone: cleanString(5, 40, "Phone number is required"),
    shippingAddress: cleanString(5, 400, "Shipping address is required"),
    notes: cleanString(0, 500).optional().default(""),
    promoCode: z
      .string()
      .trim()
      .max(40)
      .regex(/^[A-Za-z0-9_-]*$/, "Invalid promo code characters")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v.toUpperCase() : null)),
    items: z
      .array(
        z
          .object({
            productId: z.number().int().positive(),
            quantity: z.number().int().min(1).max(50),
          })
          .strict()
      )
      .min(1, "Your bag is empty")
      .max(30),
    _hp: honeypotField,
  })
  .strict();

export const orderUpdateSchema = z
  .object({
    status: z
      .enum(["pending", "confirmed", "shipped", "completed", "cancelled"])
      .optional(),
    carrier: cleanString(0, 80).optional(),
    trackingNumber: cleanString(0, 120).optional(),
    statusNote: cleanString(0, 240).optional(),
  })
  .strict();

export const orderTrackSchema = z
  .object({
    orderNumber: z
      .string()
      .trim()
      .min(3, "Order reference is required")
      .max(40)
      .regex(/^[A-Za-z0-9-]+$/, "Invalid order reference format"),
    email: z
      .string()
      .trim()
      .max(120)
      .email("Please enter the email used on the order"),
  })
  .strict();

export const promoCreateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, "Code must be at least 3 characters")
      .max(32)
      .regex(
        /^[A-Za-z0-9_-]+$/,
        "Code may only contain letters, numbers, - and _"
      )
      .transform((v) => v.toUpperCase()),
    description: cleanString(0, 160).optional().default(""),
    type: z.enum(["percentage", "fixed"]),
    value: z.number().int().positive("Discount value must be greater than 0"),
    minOrderCents: z.number().int().min(0).max(10000000).optional().default(0),
    maxUses: z.number().int().positive().max(1000000).nullable().optional(),
    isActive: z.boolean().optional().default(true),
    expiresAt: z.string().datetime().nullable().optional(),
  })
  .strict()
  .refine(
    (d) =>
      d.type === "percentage" ? d.value >= 1 && d.value <= 90 : d.value >= 100,
    {
      message:
        "Percentage discounts must be 1%–90%; fixed discounts must be at least 1.00.",
    }
  );

export const promoUpdateSchema = z
  .object({
    description: cleanString(0, 160).optional(),
    isActive: z.boolean().optional(),
    maxUses: z.number().int().positive().max(1000000).nullable().optional(),
    minOrderCents: z.number().int().min(0).max(10000000).optional(),
  })
  .strict();

export const promoValidateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, "Enter a promo code")
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, "Invalid promo code format")
      .transform((v) => v.toUpperCase()),
    subtotalCents: z.number().int().min(0).max(100000000),
  })
  .strict();

export const reviewCreateSchema = z
  .object({
    productId: z.number().int().positive(),
    authorName: cleanString(2, 80, "Your name is required"),
    authorEmail: z.string().trim().max(120).email("Valid email is required"),
    rating: z.number().int().min(1).max(5),
    headline: cleanString(0, 120).optional().default(""),
    body: cleanString(
      8,
      1500,
      "Please write at least a brief note (8+ characters)"
    ),
    _hp: honeypotField,
  })
  .strict();

export const reviewUpdateSchema = z
  .object({
    isApproved: z.boolean(),
  })
  .strict();

export const inquiryCreateSchema = z
  .object({
    name: cleanString(2, 100, "Name is required"),
    email: z.string().trim().max(120).email("Valid email address is required"),
    phone: cleanString(0, 40).optional().default(""),
    topic: z
      .enum(["general", "consultation", "bespoke", "wholesale", "order"])
      .optional()
      .default("general"),
    message: cleanString(
      10,
      2500,
      "Please share a few details in your message"
    ),
    _hp: honeypotField,
  })
  .strict();

export const inquiryUpdateSchema = z
  .object({
    status: z.enum(["new", "read", "replied", "archived"]),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .max(120)
      .email("Please enter a valid email"),
    password: z.string().min(4, "Password is required").max(200),
  })
  .strict();

export const strongPasswordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters")
  .max(128, "Password must not exceed 128 characters")
  .refine((p) => /[A-Z]/.test(p), "Must include at least one uppercase letter")
  .refine((p) => /[a-z]/.test(p), "Must include at least one lowercase letter")
  .refine((p) => /\d/.test(p), "Must include at least one number")
  .refine(
    (p) => /[^A-Za-z0-9\s]/.test(p),
    "Must include at least one special character (e.g. !@#$%^&*)"
  );

export const passwordUpdateSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required").max(200),
    newEmail: z.string().trim().max(120).email("Valid email required").optional(),
    newName: cleanString(2, 80).optional(),
    newPassword: strongPasswordSchema.optional(),
  })
  .strict();

export const newsletterSchema = z
  .object({
    email: z
      .string()
      .trim()
      .max(120)
      .email("Please enter a valid email address"),
    _hp: honeypotField,
  })
  .strict();
