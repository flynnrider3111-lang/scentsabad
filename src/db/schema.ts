import { HOUSE_LOGO, HOUSE_NAME } from "../lib/brand";
import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export interface OrderItem {
  productId: number;
  slug: string;
  title: string;
  volumeMl: string;
  priceCents: number;
  quantity: number;
  imageUrl: string;
}

export interface OrderStatusEvent {
  status: string;
  timestamp: string;
  note: string;
}

export const storeSettings = pgTable("store_settings", {
  id: serial("id").primaryKey(),
  brandName: text("brand_name").notNull().default(HOUSE_NAME),
  brandTagline: text("brand_tagline").notNull().default("Fine Fragrances"),
  showTempBadge: boolean("show_temp_badge").notNull().default(false),
  logoUrl: text("logo_url").default(HOUSE_LOGO),
  logoSubtext: text("logo_subtext").notNull().default("PERFUMES"),
  announcementText: text("announcement_text")
    .notNull()
    .default("Complimentary shipping & sample vial on orders over Rs 10,000"),
  heroEyebrow: text("hero_eyebrow").notNull().default("COLLECTION 01"),
  heroHeadline: text("hero_headline")
    .notNull()
    .default("Fragrance, distilled\nto its essence."),
  heroSubheadline: text("hero_subheadline")
    .notNull()
    .default(
      "Small-batch eau de parfum, pure botanical oils, and home scents compounded from raw woods, mineral resins, and cold-pressed extracts."
    ),
  heroCtaText: text("hero_cta_text").notNull().default("Shop Collection"),
  heroSecondaryCtaText: text("hero_secondary_cta_text")
    .notNull()
    .default("Our Craft"),
  heroImageUrl: text("hero_image_url")
    .notNull()
    .default("/images/scentsabad-campaign.jpg"),
  storyEyebrow: text("story_eyebrow").notNull().default(""),
  storyHeadline: text("story_headline").notNull().default(""),
  storyBody: text("story_body").notNull().default(""),
  storyImageUrl: text("story_image_url").notNull().default(""),
  contactEmail: text("contact_email")
    .notNull()
    .default("concierge@scentsabad.com"),
  contactPhone: text("contact_phone").notNull().default("+1 (555) 284-1904"),
  instagramHandle: text("instagram_handle").notNull().default("@scentsabad"),
  currencySymbol: text("currency_symbol").notNull().default("Rs"),
  currencyCode: text("currency_code").notNull().default("PKR"),
  freeShippingThresholdCents: integer("free_shipping_threshold_cents")
    .notNull()
    .default(1000000),
  flatShippingCents: integer("flat_shipping_cents").notNull().default(20000),
  footerNote: text("footer_note")
    .notNull()
    .default(
      "Independent fragrance house crafting small-batch eau de parfum, pure alcohol-free perfume oils, and objects for the home."
    ),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const ownerUsers = pgTable("owner_users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("owner"),
  isActive: boolean("is_active").notNull().default(true),
  isVerified: boolean("is_verified").notNull().default(false),
  mfaRequired: boolean("mfa_required").notNull().default(true),
  passwordChangedAt: timestamp("password_changed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const ownerSessions = pgTable("owner_sessions", {
  id: serial("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: integer("user_id").notNull().references(() => ownerUsers.id, { onDelete: "cascade" }),
  ipAddress: text("ip_address").notNull().default(""),
  userAgent: text("user_agent").notNull().default(""),
  uaHash: text("ua_hash").notNull().default(""),
  lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
  mfaVerifiedAt: timestamp("mfa_verified_at"),
  expiresAt: timestamp("expires_at").notNull(),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// RBAC: self-service sign-up can only receive the least-privilege "customer" role.
export const roles = pgTable("roles", {
  slug: text("slug").primaryKey(),
  label: text("label").notNull(),
  permissions: jsonb("permissions").$type<string[]>().notNull().default([]),
  isSystem: boolean("is_system").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash"),
  role: text("role").notNull().default("customer").references(() => roles.slug),
  status: text("status").notNull().default("pending_verification"),
  emailVerifiedAt: timestamp("email_verified_at"),
  passwordChangedAt: timestamp("password_changed_at"),
  lastLoginAt: timestamp("last_login_at"),
  failedLoginCount: integer("failed_login_count").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  emailIdx: index("users_email_idx").on(table.email),
  statusIdx: index("users_status_idx").on(table.status),
  roleIdx: index("users_role_idx").on(table.role),
}));

export const authSessions = pgTable("auth_sessions", {
  id: serial("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  ipAddress: text("ip_address").notNull().default("unknown"),
  userAgent: text("user_agent").notNull().default(""),
  uaHash: text("ua_hash").notNull().default(""),
  lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
  mfaVerifiedAt: timestamp("mfa_verified_at"),
  expiresAt: timestamp("expires_at").notNull(),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  userExpiryIdx: index("auth_sessions_user_expiry_idx").on(table.userId, table.expiresAt),
}));

export const emailVerificationTokens = pgTable("email_verification_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  // Optional six-digit code; HMAC-hashed, never stored as plaintext.
  codeHash: text("code_hash"),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at").notNull(),
  consumedAt: timestamp("consumed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  userIdx: index("email_verify_user_idx").on(table.userId, table.expiresAt),
}));

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  consumedAt: timestamp("consumed_at"),
  requestedIp: text("requested_ip").notNull().default("unknown"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  userIdx: index("password_reset_user_idx").on(table.userId, table.expiresAt),
}));

// TOTP secrets are AES-256-GCM encrypted at rest. Exactly one principal is set.
export const mfaAuthenticators = pgTable("mfa_authenticators", {
  id: serial("id").primaryKey(),
  ownerUserId: integer("owner_user_id").references(() => ownerUsers.id, { onDelete: "cascade" }),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  secretCiphertext: text("secret_ciphertext").notNull(),
  secretIv: text("secret_iv").notNull(),
  secretAuthTag: text("secret_auth_tag").notNull(),
  pending: boolean("pending").notNull().default(true),
  lastAcceptedStep: integer("last_accepted_step"),
  enabledAt: timestamp("enabled_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  ownerUnique: uniqueIndex("mfa_owner_unique").on(table.ownerUserId),
  userUnique: uniqueIndex("mfa_user_unique").on(table.userId),
  onePrincipalCheck: check("mfa_exactly_one_principal", sql`((${table.ownerUserId} IS NOT NULL)::int + (${table.userId} IS NOT NULL)::int) = 1`),
}));

export const mfaRecoveryCodes = pgTable("mfa_recovery_codes", {
  id: serial("id").primaryKey(),
  ownerUserId: integer("owner_user_id").references(() => ownerUsers.id, { onDelete: "cascade" }),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull().unique(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  onePrincipalCheck: check("mfa_recovery_exactly_one_principal", sql`((${table.ownerUserId} IS NOT NULL)::int + (${table.userId} IS NOT NULL)::int) = 1`),
  ownerIdx: index("mfa_recovery_owner_idx").on(table.ownerUserId, table.usedAt),
  userIdx: index("mfa_recovery_user_idx").on(table.userId, table.usedAt),
}));

export const authChallenges = pgTable("auth_challenges", {
  id: serial("id").primaryKey(),
  ownerUserId: integer("owner_user_id").references(() => ownerUsers.id, { onDelete: "cascade" }),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  type: text("type").notNull(),
  ipAddress: text("ip_address").notNull().default("unknown"),
  uaHash: text("ua_hash").notNull().default(""),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at").notNull(),
  consumedAt: timestamp("consumed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  expiryIdx: index("auth_challenges_expiry_idx").on(table.expiresAt),
  onePrincipalCheck: check("auth_challenge_exactly_one_principal", sql`((${table.ownerUserId} IS NOT NULL)::int + (${table.userId} IS NOT NULL)::int) = 1`),
}));

export const userPasswordHistory = pgTable("user_password_history", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  userIdx: index("user_password_history_user_idx").on(table.userId, table.createdAt),
}));

export const ownerPasswordHistory = pgTable("owner_password_history", {
  id: serial("id").primaryKey(),
  ownerUserId: integer("owner_user_id").notNull().references(() => ownerUsers.id, { onDelete: "cascade" }),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  ownerIdx: index("owner_password_history_user_idx").on(table.ownerUserId, table.createdAt),
}));

export const ownerPasswordResetTokens = pgTable("owner_password_reset_tokens", {
  id: serial("id").primaryKey(),
  ownerUserId: integer("owner_user_id").notNull().references(() => ownerUsers.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  consumedAt: timestamp("consumed_at"),
  requestedIp: text("requested_ip").notNull().default("unknown"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  ownerExpiryIdx: index("owner_password_reset_expiry_idx").on(table.ownerUserId, table.expiresAt),
}));

export const securityEvents = pgTable("security_events", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  ownerUserId: integer("owner_user_id").references(() => ownerUsers.id, { onDelete: "set null" }),
  email: text("email").notNull().default(""),
  eventType: text("event_type").notNull(),
  classification: text("classification").notNull(),
  severity: text("severity").notNull().default("info"),
  outcome: text("outcome").notNull().default("success"),
  ipAddress: text("ip_address").notNull().default("unknown"),
  userAgent: text("user_agent").notNull().default(""),
  method: text("method").notNull().default(""),
  path: text("path").notNull().default(""),
  reason: text("reason").notNull(),
  metadata: jsonb("metadata").$type<Record<string, string | number | boolean | null>>().notNull().default({}),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  createdIdx: index("security_events_created_idx").on(table.createdAt),
  typeIdx: index("security_events_type_idx").on(table.eventType, table.createdAt),
  ipIdx: index("security_events_ip_idx").on(table.ipAddress, table.createdAt),
  userIdx: index("security_events_user_idx").on(table.userId, table.createdAt),
}));

export const emailNotifications = pgTable("email_notifications", {
  id: serial("id").primaryKey(),
  recipientHash: text("recipient_hash").notNull(),
  eventType: text("event_type").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  providerId: text("provider_id").notNull().default(""),
  status: text("status").notNull().default("sent"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Trusted identity provider subjects are immutable and unique. We do not store OAuth tokens.
export const oauthIdentities = pgTable("oauth_identities", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  providerSubject: text("provider_subject").notNull(),
  providerEmail: text("provider_email").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  subjectUnique: uniqueIndex("oauth_provider_subject_unique").on(table.provider, table.providerSubject),
  userProviderUnique: uniqueIndex("oauth_user_provider_unique").on(table.userId, table.provider),
}));

export const rateLimitEntries = pgTable("rate_limit_entries", {
  id: serial("id").primaryKey(),
  bucketKey: text("bucket_key").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  bucketCreatedIdx: index("rate_limit_bucket_created_idx").on(table.bucketKey, table.createdAt),
}));

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  subtitle: text("subtitle").notNull(),
  description: text("description").notNull(),
  priceCents: integer("price_cents").notNull(),
  compareAtPriceCents: integer("compare_at_price_cents"),
  volumeMl: text("volume_ml").notNull().default("50 ml"),
  category: text("category").notNull().default("eau-de-parfum"),
  concentration: text("concentration").notNull().default("Eau de Parfum"),
  scentFamily: text("scent_family").notNull().default("Woody Mineral"),
  topNotes: text("top_notes").notNull().default(""),
  heartNotes: text("heart_notes").notNull().default(""),
  baseNotes: text("base_notes").notNull().default(""),
  longevity: text("longevity").notNull().default("8–10 Hours"),
  sillage: text("sillage").notNull().default("Intimate to Moderate"),
  badge: text("badge"),
  primaryImageUrl: text("primary_image_url").notNull(),
  galleryImages: jsonb("gallery_images").$type<string[]>().notNull().default([]),
  inStock: boolean("in_stock").notNull().default(true),
  stockCount: integer("stock_count").notNull().default(25),
  isFeatured: boolean("is_featured").notNull().default(false),
  isPublished: boolean("is_published").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const mediaAssets = pgTable("media_assets", {
  id: text("id").primaryKey(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  dataBase64: text("data_base64").notNull(),
  altText: text("alt_text").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const promoCodes = pgTable("promo_codes", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  description: text("description").notNull().default(""),
  type: text("type").notNull().default("percentage"), // "percentage" | "fixed"
  value: integer("value").notNull(), // percent (1-90) or cents for fixed
  minOrderCents: integer("min_order_cents").notNull().default(0),
  maxUses: integer("max_uses"),
  usedCount: integer("used_count").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  orderNumber: text("order_number").notNull().unique(),
  customerName: text("customer_name").notNull(),
  customerEmail: text("customer_email").notNull(),
  customerPhone: text("customer_phone").notNull(),
  shippingAddress: text("shipping_address").notNull(),
  notes: text("notes").notNull().default(""),
  items: jsonb("items").$type<OrderItem[]>().notNull(),
  promoCode: text("promo_code"),
  discountCents: integer("discount_cents").notNull().default(0),
  subtotalCents: integer("subtotal_cents").notNull(),
  shippingCents: integer("shipping_cents").notNull(),
  totalCents: integer("total_cents").notNull(),
  status: text("status").notNull().default("pending"),
  carrier: text("carrier").notNull().default(""),
  trackingNumber: text("tracking_number").notNull().default(""),
  statusHistory: jsonb("status_history")
    .$type<OrderStatusEvent[]>()
    .notNull()
    .default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const productReviews = pgTable("product_reviews", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  authorName: text("author_name").notNull(),
  authorEmail: text("author_email").notNull(),
  rating: integer("rating").notNull(),
  headline: text("headline").notNull().default(""),
  body: text("body").notNull(),
  isApproved: boolean("is_approved").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const contactMessages = pgTable("contact_messages", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull().default(""),
  topic: text("topic").notNull().default("general"),
  message: text("message").notNull(),
  status: text("status").notNull().default("new"), // "new" | "read" | "replied" | "archived"
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const inventoryLogs = pgTable("inventory_logs", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  productTitle: text("product_title").notNull(),
  changeQty: integer("change_qty").notNull(),
  previousStock: integer("previous_stock").notNull(),
  newStock: integer("new_stock").notNull(),
  reason: text("reason").notNull(),
  reference: text("reference").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  actor: text("actor").notNull().default("system"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull().default(""),
  summary: text("summary").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const newsletterSubscribers = pgTable("newsletter_subscribers", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type StoreSettings = typeof storeSettings.$inferSelect;
export type Product = typeof products.$inferSelect;
export type PromoCode = typeof promoCodes.$inferSelect;
export type OrderRecord = typeof orders.$inferSelect;
export type ProductReview = typeof productReviews.$inferSelect;
export type ContactMessage = typeof contactMessages.$inferSelect;
export type InventoryLog = typeof inventoryLogs.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
export type OwnerUser = typeof ownerUsers.$inferSelect;
