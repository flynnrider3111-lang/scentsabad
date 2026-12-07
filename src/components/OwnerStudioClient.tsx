"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  LayoutTemplate,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Package,
  Palette,
  Pencil,
  Plus,
  Search,
  Shield,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
  Truck,
} from "lucide-react";
import type {
  AuditLog,
  ContactMessage,
  InventoryLog,
  OrderRecord,
  Product,
  PromoCode,
  StoreSettings,
} from "@/db/schema";
import {
  cn,
  formatPrice,
  getCategoryLabel,
  ORDER_STATUSES,
  STUDIO_IMAGE_LIBRARY,
} from "@/lib/utils";
import { secureFetch, setClientCsrfToken } from "@/lib/client-security";
import { BrandLogo } from "./BrandLogo";
import { AdminSecurityConsole } from "./AdminSecurityConsole";
import { HOUSE_LOGO, isHouseLogo } from "@/lib/brand";
import { LanguageToggleButton } from "./LanguageToggleButton";
import { ImageUploaderField } from "./ImageUploaderField";
import { ProductEditDrawer } from "./ProductEditDrawer";
import { useStore, type ClientOwner } from "./StoreProvider";

interface MediaAssetMeta {
  id: string;
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

interface SubscriberMeta {
  id: number;
  email: string;
  createdAt: string;
}

interface ActiveSessionItem {
  id: number;
  ipAddress: string;
  userAgent: string;
  lastSeenAt: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

interface OwnerReviewItem {
  id: number;
  productId: number;
  productTitle: string;
  productSlug: string;
  authorName: string;
  authorEmail: string;
  rating: number;
  headline: string;
  body: string;
  isApproved: boolean;
  createdAt: string;
}

interface AnalyticsPayload {
  kpis: {
    totalRevenueCents: number;
    totalDiscountsCents: number;
    averageOrderCents: number;
    totalOrders: number;
    pendingOrders: number;
    totalProducts: number;
    publishedProducts: number;
    totalInventoryUnits: number;
    subscriberCount: number;
    unreadInquiries: number;
    totalReviews: number;
    activePromos: number;
  };
  statusCounts: Record<string, number>;
  topProducts: {
    productId: number;
    title: string;
    unitsSold: number;
    revenueCents: number;
  }[];
  lowStockProducts: {
    id: number;
    title: string;
    slug: string;
    stockCount: number;
    inStock: boolean;
  }[];
  recentInventory: InventoryLog[];
  recentAudit: AuditLog[];
}

interface OwnerStudioClientProps {
  initialSettings: StoreSettings;
  initialOwner: ClientOwner | null;
  initialProducts: Product[];
}

type StudioTab =
  | "overview"
  | "products"
  | "orders"
  | "identity"
  | "promos"
  | "inbox"
  | "brand"
  | "homepage"
  | "media"
  | "security";

export function OwnerStudioClient({
  initialSettings,
  initialOwner,
  initialProducts,
}: OwnerStudioClientProps) {
  const router = useRouter();
  const {
    isUrdu,
    t,
    setOwner: setGlobalOwner,
    setEditMode,
    showToast,
  } = useStore();

  const [owner, setOwner] = useState<ClientOwner | null>(initialOwner);
  const [settings, setSettings] = useState<StoreSettings>(initialSettings);
  const [settingsDraft, setSettingsDraft] =
    useState<StoreSettings>(initialSettings);
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [reviews, setReviews] = useState<OwnerReviewItem[]>([]);
  const [inquiries, setInquiries] = useState<ContactMessage[]>([]);
  const [subscribers, setSubscribers] = useState<SubscriberMeta[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAssetMeta[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);

  const [activeTab, setActiveTab] = useState<StudioTab>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  // Login form state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [bootstrapAvailable, setBootstrapAvailable] = useState(false);
  const [bootstrapMode, setBootstrapMode] = useState(false);
  const [bootstrapSecret, setBootstrapSecret] = useState("");
  const [bootstrapName, setBootstrapName] = useState("");
  const [bootstrapPassword, setBootstrapPassword] = useState("");
  const [bootstrapConfirm, setBootstrapConfirm] = useState("");
  const [bootstrapBusy, setBootstrapBusy] = useState(false);
  const [mfaChallenge, setMfaChallenge] = useState(false);
  const [ownerOtp, setOwnerOtp] = useState("");
  const [ownerRecovery, setOwnerRecovery] = useState("");
  const [mfaSetup, setMfaSetup] = useState<{ qrDataUrl: string; secret: string } | null>(null);
  const [ownerMfaStatus, setOwnerMfaStatus] = useState<{ required: boolean; enabled: boolean; pending: boolean; remainingRecoveryCodes: number } | null>(null);
  const [ownerMfaCode, setOwnerMfaCode] = useState("");
  const [ownerRecoveryCodes, setOwnerRecoveryCodes] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/auth/bootstrap/status", { cache: "no-store" })
      .then((r) => r.ok ? r.json() : { available: false })
      .then((d) => setBootstrapAvailable(Boolean(d.available)))
      .catch(() => setBootstrapAvailable(false));
  }, []);

  // Product editor drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Settings save state
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);

  // Order tracking inline editor map
  const [trackingDrafts, setTrackingDrafts] = useState<
    Record<number, { carrier: string; trackingNumber: string }>
  >({});

  // New promo form state
  const [newPromoCode, setNewPromoCode] = useState("");
  const [newPromoDesc, setNewPromoDesc] = useState("");
  const [newPromoType, setNewPromoType] = useState<"percentage" | "fixed">(
    "percentage"
  );
  const [newPromoValue, setNewPromoValue] = useState("15");
  const [newPromoMin, setNewPromoMin] = useState("0");
  const [newPromoMaxUses, setNewPromoMaxUses] = useState("");
  const [creatingPromo, setCreatingPromo] = useState(false);

  // Security password form
  const [ownerName, setOwnerName] = useState(
    initialOwner?.name || "Store Owner"
  );
  const [ownerEmail, setOwnerEmail] = useState(initialOwner?.email || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [securityMsg, setSecurityMsg] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  const [activeSessions, setActiveSessions] = useState<ActiveSessionItem[]>([]);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const loadOwnerWorkspaceData = useCallback(async () => {
    try {
      const [
        sessCheckRes,
        prodRes,
        setRes,
        ordRes,
        promoRes,
        revRes,
        inqRes,
        mediaRes,
        subRes,
        anaRes,
        sessionsRes,
        mfaRes,
      ] = await Promise.all([
        fetch("/api/auth/session", { cache: "no-store" }),
        fetch("/api/products?includeDrafts=true", { cache: "no-store" }),
        fetch("/api/settings", { cache: "no-store" }),
        fetch("/api/orders", { cache: "no-store" }),
        fetch("/api/promos", { cache: "no-store" }),
        fetch("/api/reviews?all=true", { cache: "no-store" }),
        fetch("/api/inquiries", { cache: "no-store" }),
        fetch("/api/media", { cache: "no-store" }),
        fetch("/api/newsletter", { cache: "no-store" }),
        fetch("/api/analytics", { cache: "no-store" }),
        fetch("/api/auth/sessions", { cache: "no-store" }),
        fetch("/api/auth/mfa/status", { cache: "no-store" }),
      ]);

      if (sessCheckRes.ok) {
        const s = await sessCheckRes.json();
        if (s.csrfToken) setClientCsrfToken(s.csrfToken);
      }
      if (sessionsRes.ok) {
        const s = await sessionsRes.json();
        setActiveSessions(s.sessions ?? []);
      }
      if (mfaRes.ok) {
        const m = await mfaRes.json();
        setOwnerMfaStatus(m);
      }

      if (prodRes.ok) {
        const d = await prodRes.json();
        setProducts(d.products ?? []);
      }
      if (setRes.ok) {
        const d = await setRes.json();
        if (d.settings) {
          setSettings(d.settings);
          setSettingsDraft(d.settings);
        }
      }
      if (ordRes.ok) {
        const d = await ordRes.json();
        const rows: OrderRecord[] = d.orders ?? [];
        setOrders(rows);
        const drafts: Record<
          number,
          { carrier: string; trackingNumber: string }
        > = {};
        for (const o of rows) {
          drafts[o.id] = {
            carrier: o.carrier || "",
            trackingNumber: o.trackingNumber || "",
          };
        }
        setTrackingDrafts(drafts);
      }
      if (promoRes.ok) {
        const d = await promoRes.json();
        setPromos(d.promos ?? []);
      }
      if (revRes.ok) {
        const d = await revRes.json();
        setReviews(d.reviews ?? []);
      }
      if (inqRes.ok) {
        const d = await inqRes.json();
        setInquiries(d.inquiries ?? []);
      }
      if (mediaRes.ok) {
        const d = await mediaRes.json();
        setMediaAssets(d.assets ?? []);
      }
      if (subRes.ok) {
        const d = await subRes.json();
        setSubscribers(d.subscribers ?? []);
      }
      if (anaRes.ok) {
        const d = await anaRes.json();
        setAnalytics(d);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    if (!owner) return;
    let active = true;
    const run = async () => {
      if (!active) return;
      await loadOwnerWorkspaceData();
    };
    void run();
    return () => {
      active = false;
    };
  }, [owner, loadOwnerWorkspaceData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await secureFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Sign in failed.");
        return;
      }
      if (data.requiresMfa) {
        setMfaChallenge(true);
        return;
      }
      setClientCsrfToken(data.csrfToken || null);
      setOwner(data.owner);
      setOwnerName(data.owner.name);
      setOwnerEmail(data.owner.email);
      setGlobalOwner(data.owner);
      if (data.mfaSetupRequired) {
        setActiveTab("security");
        showToast("Enroll an authenticator to unlock administrator features.", "info");
      } else {
        showToast(`Signed in to ${settings.brandName} Studio.`, "success");
      }
    } catch {
      setLoginError("Network error signing in.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleOwnerMfaChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const credentials = ownerOtp ? { code: ownerOtp } : { recoveryCode: ownerRecovery };
      const res = await secureFetch("/api/auth/mfa/verify-owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Authenticator verification failed.");
        return;
      }
      setClientCsrfToken(data.csrfToken || null);
      setOwner(data.owner);
      setOwnerName(data.owner.name);
      setOwnerEmail(data.owner.email);
      setGlobalOwner(data.owner);
      setMfaChallenge(false);
      setOwnerOtp("");
      setOwnerRecovery("");
      showToast("Secure owner sign-in complete.", "success");
    } catch {
      setLoginError("Unable to verify authenticator code.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleOwnerBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (bootstrapPassword !== bootstrapConfirm) {
      setLoginError("Passwords do not match.");
      return;
    }
    setBootstrapBusy(true);
    try {
      const res = await secureFetch("/api/auth/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bootstrapToken: bootstrapSecret,
          displayName: bootstrapName,
          email: loginEmail,
          password: bootstrapPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "First-owner provisioning failed.");
        return;
      }
      setClientCsrfToken(data.csrfToken || null);
      setOwner(data.owner);
      setOwnerName(data.owner.name);
      setOwnerEmail(data.owner.email);
      setGlobalOwner(data.owner);
      setBootstrapAvailable(false);
      setActiveTab("security");
      showToast("Owner account created. Enroll TOTP before managing the store.", "success");
    } catch {
      setLoginError("Network error during first-owner setup.");
    } finally {
      setBootstrapBusy(false);
    }
  };

  const beginOwnerMfaSetup = async () => {
    setLoginError(null);
    try {
      const res = await secureFetch("/api/auth/mfa/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not start authenticator setup.", "error");
        return;
      }
      setMfaSetup({ qrDataUrl: data.qrDataUrl, secret: data.secret });
    } catch {
      showToast("Could not contact the MFA setup service.", "error");
    }
  };

  const confirmOwnerMfaSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await secureFetch("/api/auth/mfa/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: ownerMfaCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Authenticator code was not accepted.");
        return;
      }
      setClientCsrfToken(data.csrfToken || null);
      setOwnerRecoveryCodes(data.recoveryCodes || []);
      setOwnerMfaCode("");
      showToast("Administrator MFA enabled. Save your recovery codes now.", "success");
      void loadOwnerWorkspaceData();
    } catch {
      setLoginError("Could not confirm MFA enrollment.");
    }
  };

  const handleLogout = async () => {
    await secureFetch("/api/auth/logout", { method: "POST" });
    setClientCsrfToken(null);
    setOwner(null);
    setGlobalOwner(null);
    setEditMode(false);
    setLoginPassword("");
    showToast("Signed out of Owner Studio.", "info");
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSavedMsg(null);
    try {
      const res = await secureFetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName: settingsDraft.brandName,
          brandTagline: settingsDraft.brandTagline,
          showTempBadge: settingsDraft.showTempBadge,
          logoUrl: settingsDraft.logoUrl,
          logoSubtext: settingsDraft.logoSubtext,
          announcementText: settingsDraft.announcementText,
          heroEyebrow: settingsDraft.heroEyebrow,
          heroHeadline: settingsDraft.heroHeadline,
          heroSubheadline: settingsDraft.heroSubheadline,
          heroCtaText: settingsDraft.heroCtaText,
          heroSecondaryCtaText: settingsDraft.heroSecondaryCtaText,
          heroImageUrl: settingsDraft.heroImageUrl,
          storyEyebrow: settingsDraft.storyEyebrow,
          storyHeadline: settingsDraft.storyHeadline,
          storyBody: settingsDraft.storyBody,
          storyImageUrl: settingsDraft.storyImageUrl,
          contactEmail: settingsDraft.contactEmail,
          contactPhone: settingsDraft.contactPhone,
          instagramHandle: settingsDraft.instagramHandle,
          currencySymbol: settingsDraft.currencySymbol,
          currencyCode: settingsDraft.currencyCode,
          freeShippingThresholdCents: settingsDraft.freeShippingThresholdCents,
          flatShippingCents: settingsDraft.flatShippingCents,
          footerNote: settingsDraft.footerNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not save settings.", "error");
        return;
      }
      setSettings(data.settings);
      setSettingsDraft(data.settings);
      setSettingsSavedMsg("Changes saved live to your storefront.");
      showToast("Store settings updated.", "success");
    } catch {
      showToast("Network error saving settings.", "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const quickToggleProduct = async (
    product: Product,
    patch: Partial<Pick<Product, "isPublished" | "inStock" | "isFeatured">>
  ) => {
    try {
      const res = await secureFetch(`/api/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        showToast("Could not update product status.", "error");
        return;
      }
      const data = await res.json();
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? data.product : p))
      );
      showToast(`Updated "${product.title}".`, "success");
    } catch {
      showToast("Network error updating product.", "error");
    }
  };

  const moveProductOrder = async (index: number, direction: -1 | 1) => {
    const sorted = [...products].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id - b.id
    );
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;

    const a = sorted[index];
    const b = sorted[targetIdx];
    const nextSortA = targetIdx + 1;
    const nextSortB = index + 1;

    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === a.id) return { ...p, sortOrder: nextSortA };
        if (p.id === b.id) return { ...p, sortOrder: nextSortB };
        return p;
      })
    );

    await Promise.all([
      secureFetch(`/api/products/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sortOrder: nextSortA }),
      }),
      secureFetch(`/api/products/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sortOrder: nextSortB }),
      }),
    ]);
    showToast("Display order updated.", "info");
  };

  const updateOrder = async (
    orderId: number,
    payload: { status?: string; carrier?: string; trackingNumber?: string }
  ) => {
    try {
      const res = await secureFetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        showToast("Could not update order.", "error");
        return;
      }
      const data = await res.json();
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? data.order : o))
      );
      showToast(`Order ${data.order.orderNumber} updated.`, "success");
      void loadOwnerWorkspaceData();
    } catch {
      showToast("Network error updating order.", "error");
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingPromo(true);
    try {
      const rawValue = Number(newPromoValue);
      const value =
        newPromoType === "percentage"
          ? Math.round(rawValue)
          : Math.round(rawValue * 100);
      const minOrderCents = Math.round(Math.max(0, Number(newPromoMin) || 0) * 100);
      const maxUses = newPromoMaxUses.trim()
        ? parseInt(newPromoMaxUses, 10)
        : null;

      const res = await secureFetch("/api/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newPromoCode,
          description: newPromoDesc,
          type: newPromoType,
          value,
          minOrderCents,
          maxUses,
          isActive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not create promo code.", "error");
        return;
      }
      setPromos((prev) => [data.promo, ...prev]);
      setNewPromoCode("");
      setNewPromoDesc("");
      setNewPromoValue("15");
      setNewPromoMin("0");
      setNewPromoMaxUses("");
      showToast(`Promo code ${data.promo.code} created.`, "success");
    } catch {
      showToast("Network error creating promo code.", "error");
    } finally {
      setCreatingPromo(false);
    }
  };

  const togglePromo = async (promo: PromoCode) => {
    const res = await secureFetch(`/api/promos/${promo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !promo.isActive }),
    });
    if (res.ok) {
      const data = await res.json();
      setPromos((prev) =>
        prev.map((p) => (p.id === promo.id ? data.promo : p))
      );
      showToast(
        `${promo.code} ${data.promo.isActive ? "activated" : "paused"}.`,
        "info"
      );
    }
  };

  const deletePromo = async (id: number) => {
    const res = await secureFetch(`/api/promos/${id}`, { method: "DELETE" });
    if (res.ok) {
      setPromos((prev) => prev.filter((p) => p.id !== id));
      showToast("Promo code deleted.", "info");
    }
  };

  const toggleReviewApproved = async (rev: OwnerReviewItem) => {
    const res = await secureFetch(`/api/reviews/${rev.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isApproved: !rev.isApproved }),
    });
    if (res.ok) {
      setReviews((prev) =>
        prev.map((r) =>
          r.id === rev.id ? { ...r, isApproved: !rev.isApproved } : r
        )
      );
      showToast(
        `Review ${!rev.isApproved ? "published" : "hidden"}.`,
        "info"
      );
    }
  };

  const deleteReview = async (id: number) => {
    const res = await secureFetch(`/api/reviews/${id}`, { method: "DELETE" });
    if (res.ok) {
      setReviews((prev) => prev.filter((r) => r.id !== id));
      showToast("Review deleted.", "info");
    }
  };

  const updateInquiryStatus = async (id: number, status: string) => {
    const res = await secureFetch(`/api/inquiries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setInquiries((prev) =>
        prev.map((m) => (m.id === id ? { ...m, status } : m))
      );
      showToast(`Inquiry marked ${status}.`, "info");
    }
  };

  const deleteMediaAsset = async (id: string) => {
    try {
      const res = await secureFetch(`/api/media/${id}`, { method: "DELETE" });
      if (res.ok) {
        setMediaAssets((prev) => prev.filter((a) => a.id !== id));
        showToast("Photo removed.", "info");
      }
    } catch {
      showToast("Unable to delete photo.", "error");
    }
  };

  const revokeSessionById = async (sessionId: number) => {
    const res = await secureFetch(`/api/auth/sessions?id=${sessionId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setActiveSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showToast("Device session revoked.", "info");
    }
  };

  const revokeOtherDevices = async () => {
    const res = await secureFetch("/api/auth/sessions?scope=others", {
      method: "DELETE",
    });
    if (res.ok) {
      setActiveSessions((prev) => prev.filter((s) => s.isCurrent));
      showToast("Signed out of all other devices.", "success");
    }
  };

  const handleUpdateSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityMsg(null);
    setSavingSecurity(true);
    try {
      const payload: Record<string, string> = {
        currentPassword,
        newName: ownerName,
        newEmail: ownerEmail,
      };
      if (newPassword.trim()) payload.newPassword = newPassword.trim();

      const res = await secureFetch("/api/auth/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setSecurityMsg({
          tone: "err",
          text: data.error || "Could not update credentials.",
        });
        return;
      }
      if (data.csrfToken) setClientCsrfToken(data.csrfToken);
      setOwner(data.owner);
      setGlobalOwner(data.owner);
      setCurrentPassword("");
      setNewPassword("");
      setSecurityMsg({
        tone: "ok",
        text: "Owner credentials updated and all other sessions rotated.",
      });
      showToast("Credentials saved.", "success");
      void loadOwnerWorkspaceData();
    } catch {
      setSecurityMsg({
        tone: "err",
        text: "Network error updating credentials.",
      });
    } finally {
      setSavingSecurity(false);
    }
  };

  const orderedProducts = useMemo(
    () =>
      [...products].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orderedProducts.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) {
        return false;
      }
      if (q) {
        return (
          p.title.toLowerCase().includes(q) ||
          p.subtitle.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orderedProducts, searchQuery, categoryFilter]);

  const sym = settings.currencySymbol || "$";
  const pendingOrdersCount = orders.filter(
    (o) => o.status === "pending"
  ).length;
  const unreadInquiriesCount = inquiries.filter(
    (m) => m.status === "new"
  ).length;

  // ======================== LOGIN VIEW ========================
  if (!owner) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] text-[#141413] flex flex-col">
        {/* Consistent Sticky Top Utility Bar Across Mobile, Tablet & Desktop */}
        <div className="sticky top-0 z-40 bg-[#1B2420] text-[#ECEAE4] border-b border-[#29342F] px-4 sm:px-6 lg:px-10 min-h-[42px] py-1.5 flex items-center justify-between gap-3">
          <Link
            href="/"
            className={cn(
              "inline-flex items-center gap-2 text-[#ECEAE4]/90 hover:text-white transition-colors truncate",
              isUrdu ? "text-xs" : "text-[11px] uppercase tracking-[0.14em]"
            )}
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" />{" "}
            <span className="truncate">{t.owner.backToStore}</span>
          </Link>
          <LanguageToggleButton variant="dark-bar" />
        </div>

        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#E6E3DC] p-8 sm:p-10 space-y-7">
            <div className="text-center space-y-4">
              <div className="flex justify-center">
                <BrandLogo
                  brandName={settings.brandName}
                  logoUrl={settings.logoUrl}
                  subtext={t.owner.ownerStudio}
                  size="md"
                />
              </div>
              <p className="text-xs text-[#6B6862] leading-relaxed font-light">
                {t.owner.signInDesc}
              </p>
            </div>

            {loginError && (
              <div className="bg-[#7F2B28]/5 border border-[#7F2B28]/30 text-[#7F2B28] px-3.5 py-2.5 text-xs">
                {loginError}
              </div>
            )}

            {mfaChallenge ? (
              <form onSubmit={handleOwnerMfaChallenge} className="space-y-4">
                <h2 className="text-sm font-medium text-[#141413]">Administrator two-step verification</h2>
                <p className="text-xs text-[#6B6862] font-light">Enter a current code from your authenticator, or use one single-use recovery code.</p>
                <label className="block text-xs">Authenticator code
                  <input inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} value={ownerOtp} onChange={(e)=>setOwnerOtp(e.target.value.replace(/\\D/g,""))} placeholder="000000" className="mt-1 w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm font-mono" />
                </label>
                <div className="text-center text-xs text-[#888]">or one-time recovery code</div>
                <input dir="ltr" value={ownerRecovery} onChange={(e)=>setOwnerRecovery(e.target.value)} placeholder="XXXX-XXXX-XXXX" className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm font-mono" />
                <button disabled={loginLoading} className="w-full py-3 bg-[#141413] text-white text-xs uppercase tracking-[0.14em]">{loginLoading ? "Verifying…" : "Verify and sign in"}</button>
              </form>
            ) : bootstrapMode ? (
              <form onSubmit={handleOwnerBootstrap} className="space-y-4">
                <h2 className="text-sm font-medium">One-time first-owner setup</h2>
                <p className="text-xs text-[#6B6862] font-light">Available only before an active owner exists. Requires OWNER_BOOTSTRAP_TOKEN and MFA_ENCRYPTION_KEY configured privately in deployment settings. The setup token is never stored.</p>
                <label className="block text-xs">Private bootstrap token
                  <input required type="password" autoComplete="off" dir="ltr" value={bootstrapSecret} onChange={(e)=>setBootstrapSecret(e.target.value)} className="mt-1 w-full border border-[#DCD8CE] p-3 font-mono" />
                </label>
                <label className="block text-xs">Administrator name
                  <input required minLength={2} maxLength={80} value={bootstrapName} onChange={(e)=>setBootstrapName(e.target.value)} className="mt-1 w-full border border-[#DCD8CE] p-3" />
                </label>
                <label className="block text-xs">Administrator email
                  <input required type="email" autoComplete="username" dir="ltr" value={loginEmail} onChange={(e)=>setLoginEmail(e.target.value)} className="mt-1 w-full border border-[#DCD8CE] p-3" />
                </label>
                <label className="block text-xs">Strong password (12+ characters)
                  <input required type="password" minLength={12} autoComplete="new-password" dir="ltr" value={bootstrapPassword} onChange={(e)=>setBootstrapPassword(e.target.value)} className="mt-1 w-full border border-[#DCD8CE] p-3" />
                </label>
                <label className="block text-xs">Confirm password
                  <input required type="password" minLength={12} autoComplete="new-password" dir="ltr" value={bootstrapConfirm} onChange={(e)=>setBootstrapConfirm(e.target.value)} className="mt-1 w-full border border-[#DCD8CE] p-3" />
                </label>
                <button disabled={bootstrapBusy} className="w-full py-3 bg-[#141413] text-white text-xs uppercase tracking-[0.14em]">{bootstrapBusy ? "Creating secure owner…" : "Provision first owner"}</button>
                <button type="button" onClick={()=>{setBootstrapMode(false);setLoginError(null)}} className="w-full text-xs text-[#777] underline">Return to administrator sign-in</button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <label className="block text-xs">{t.owner.email}
                  <input type="email" required dir="ltr" autoComplete="username" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="name@domain.com" className="mt-1 w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]" />
                </label>
                <label className="block text-xs">{t.owner.password}
                  <input type="password" required dir="ltr" autoComplete="current-password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="••••••••••••" className="mt-1 w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]" />
                </label>
                <button type="submit" disabled={loginLoading} className="w-full py-3.5 bg-[#141413] text-white text-xs uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] disabled:opacity-50 flex items-center justify-center gap-2">
                  {loginLoading ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />{t.owner.signingIn}</> : <><Lock className="h-3.5 w-3.5" />{t.owner.signIn}</>}
                </button>
                {bootstrapAvailable && <button type="button" onClick={()=>{setBootstrapMode(true);setLoginError(null)}} className="w-full border border-[#DCD8CE] py-3 text-xs text-[#141413] hover:border-[#141413]">Secure initial owner setup</button>}
              </form>
            )}

            <div className="pt-5 border-t border-[#E6E3DC]">
              <p className="text-[11px] text-[#78756E] font-light text-center leading-relaxed">
                {t.owner.securityNotice}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ======================== AUTHENTICATED STUDIO ========================
  const navItems: {
    id: StudioTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "overview", label: t.owner.tabs.overview, icon: BarChart3 },
    {
      id: "products",
      label: t.owner.tabs.products,
      icon: Package,
      badge: products.length,
    },
    {
      id: "orders",
      label: t.owner.tabs.orders,
      icon: ShoppingBag,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
    { id: "identity", label: t.owner.tabs.identity, icon: Shield, badge: unreadInquiriesCount || undefined },
    {
      id: "promos",
      label: t.owner.tabs.promos,
      icon: Tag,
      badge: promos.length,
    },
    {
      id: "inbox",
      label: t.owner.tabs.inbox,
      icon: MessageSquare,
      badge: unreadInquiriesCount > 0 ? unreadInquiriesCount : undefined,
    },
    { id: "brand", label: t.owner.tabs.brand, icon: Palette },
    { id: "homepage", label: t.owner.tabs.homepage, icon: LayoutTemplate },
    { id: "media", label: t.owner.tabs.media, icon: ImageIcon },
    { id: "security", label: t.owner.tabs.security, icon: KeyRound },
  ];

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#141413] flex flex-col">
      {/* Unified Sticky Top Bar — Fits Mobile, Tablet & Desktop */}
      <div className="sticky top-0 z-40 bg-[#1B2420] text-[#ECEAE4] border-b border-[#29342F] px-4 sm:px-6 lg:px-8 min-h-[42px] py-1.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 sm:gap-5 min-w-0">
          <Link
            href="/"
            className={cn(
              "inline-flex items-center gap-1.5 text-[#ECEAE4]/90 hover:text-white transition-colors truncate",
              isUrdu ? "text-xs" : "text-[10.5px] uppercase tracking-[0.14em]"
            )}
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" />
            <span className="truncate">{t.owner.viewStore}</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setEditMode(true);
              router.push("/");
            }}
            className={cn(
              "hidden sm:inline-flex items-center gap-1.5 text-[#C6B39A] hover:text-white transition-colors whitespace-nowrap",
              isUrdu ? "text-xs" : "text-[10.5px] uppercase tracking-[0.14em]"
            )}
          >
            <Pencil className="h-3 w-3" /> {t.owner.editLiveSite}
          </button>
        </div>

        <LanguageToggleButton variant="dark-bar" />
      </div>

      <div className="flex-1 flex flex-col lg:flex-row">
        {/* Slim Architectural Obsidian Sidebar (Compact on Mobile & Tablet) */}
        <aside className="lg:w-64 bg-[#141413] text-[#F7F6F2] flex flex-col shrink-0">
          <div className="px-4 sm:px-6 py-3.5 lg:py-5 border-b border-[#262523] flex items-center justify-between gap-3">
            <Link href="/" className="block min-w-0">
              <BrandLogo
                brandName={settings.brandName}
                logoUrl={settings.logoUrl}
                subtext="ADMIN"
                variant="dark"
                size="sm"
              />
            </Link>

            <div className="flex lg:hidden items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditMode(true);
                  router.push("/");
                }}
                className="px-2.5 py-1.5 bg-white text-[#141413] text-[10px] uppercase tracking-[0.12em] font-medium"
              >
                {t.nav.editSite}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="p-1.5 text-[#D8D4CC] hover:text-white"
                title="Sign out"
              >
                <LogOut className="h-4 w-4 rtl:rotate-180" />
              </button>
            </div>
          </div>

          <nav className="flex lg:flex-col overflow-x-auto lg:overflow-visible px-3 py-2.5 lg:py-5 gap-1 flex-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setSettingsSavedMsg(null);
                  }}
                  className={cn(
                    "flex items-center justify-between gap-2 px-3 py-2 lg:py-2.5 text-start text-xs lg:text-[12.5px] transition-colors whitespace-nowrap shrink-0",
                    active
                      ? "bg-[#262523] text-white font-medium"
                      : "text-[#A8A39B] hover:bg-[#1E1D1B] hover:text-white"
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 stroke-[1.5]",
                        active ? "text-white" : "text-[#827F79]"
                      )}
                    />
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={cn(
                        "text-[10.5px] tabular-nums",
                        active ? "text-[#C6B39A]" : "text-[#78756E]"
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:block p-4 border-t border-[#262523] space-y-2">
            <button
              type="button"
              onClick={() => {
                setEditMode(true);
                router.push("/");
              }}
              className="w-full py-2.5 px-3 bg-white text-[#141413] text-xs uppercase tracking-[0.14em] font-medium hover:bg-[#E6E3DC] transition-colors flex items-center justify-center gap-2"
            >
              <Pencil className="h-3 w-3" /> {t.owner.editLiveSite}
            </button>

            <Link
              href="/"
              className="w-full py-2 px-3 text-[#A8A39B] hover:text-white text-xs uppercase tracking-[0.14em] flex items-center justify-center gap-1.5 transition-colors"
            >
              {t.owner.viewStore} <ExternalLink className="h-3 w-3" />
            </Link>

            <div className="pt-3 border-t border-[#262523] flex items-center justify-between gap-2 text-[11px] text-[#827F79]">
              <span dir="ltr" className="truncate">
                {owner.email}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 text-[#D8D4CC] hover:text-white shrink-0"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5 rtl:rotate-180" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 p-4 sm:p-8 lg:p-12 max-w-6xl">
        {/* ======================== TAB: OVERVIEW & ANALYTICS ======================== */}
        {activeTab === "overview" && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#827F79]">
                  Backend Console · PostgreSQL
                </p>
                <h1 className="font-display text-4xl font-light text-[#141413] mt-1">
                  Store Overview
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href="/api/export/orders"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[#DCD8CE] bg-white text-[10.5px] uppercase tracking-[0.14em] text-[#141413] hover:border-[#141413] transition-colors"
                >
                  <Download className="h-3.5 w-3.5" /> Orders CSV
                </a>
                <a
                  href="/api/export/products"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[#DCD8CE] bg-white text-[10.5px] uppercase tracking-[0.14em] text-[#141413] hover:border-[#141413] transition-colors"
                >
                  <Download className="h-3.5 w-3.5" /> Catalog CSV
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setDrawerOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#141413] text-white text-[10.5px] uppercase tracking-[0.14em] font-medium hover:bg-[#2E2D2A] transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Product
                </button>
              </div>
            </div>

            {/* Primary Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E6E3DC] p-5">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#827F79]">
                  Gross Revenue
                </p>
                <p className="mt-2 text-2xl font-light text-[#141413] tabular-nums">
                  {formatPrice(analytics?.kpis.totalRevenueCents ?? 0, sym)}
                </p>
                <p className="mt-1 text-[11px] text-[#827F79]">
                  Avg order{" "}
                  {formatPrice(analytics?.kpis.averageOrderCents ?? 0, sym)}
                </p>
              </div>

              <div className="bg-white border border-[#E6E3DC] p-5">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#827F79]">
                  Orders
                </p>
                <p className="mt-2 text-2xl font-light text-[#141413] tabular-nums">
                  {analytics?.kpis.totalOrders ?? orders.length}
                </p>
                <p className="mt-1 text-[11px] text-[#827F79]">
                  {analytics?.kpis.pendingOrders ?? pendingOrdersCount} pending
                  action
                </p>
              </div>

              <div className="bg-white border border-[#E6E3DC] p-5">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#827F79]">
                  Inventory Units
                </p>
                <p className="mt-2 text-2xl font-light text-[#141413] tabular-nums">
                  {analytics?.kpis.totalInventoryUnits ??
                    products.reduce((s, p) => s + p.stockCount, 0)}
                </p>
                <p className="mt-1 text-[11px] text-[#827F79]">
                  Across {products.length} SKUs
                </p>
              </div>

              <div className="bg-white border border-[#E6E3DC] p-5">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#827F79]">
                  Audience &amp; Inbox
                </p>
                <p className="mt-2 text-2xl font-light text-[#141413] tabular-nums">
                  {analytics?.kpis.subscriberCount ?? subscribers.length}
                </p>
                <p className="mt-1 text-[11px] text-[#827F79]">
                  {unreadInquiriesCount} new inquiries · {reviews.length}{" "}
                  reviews
                </p>
              </div>
            </div>

            {/* Top Sellers + Low Stock */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#E6E3DC] p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[#F0EEE9] pb-3">
                  <h2 className="text-[11px] uppercase tracking-[0.16em] font-medium text-[#141413]">
                    Top Selling Fragrances
                  </h2>
                  <span className="text-[10.5px] text-[#827F79]">
                    By revenue
                  </span>
                </div>
                {analytics?.topProducts && analytics.topProducts.length > 0 ? (
                  <ul className="divide-y divide-[#F0EEE9] text-xs">
                    {analytics.topProducts.map((tp) => (
                      <li
                        key={tp.productId}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-medium text-[#141413]">
                            {tp.title}
                          </p>
                          <p className="text-[11px] text-[#827F79] tabular-nums">
                            {tp.unitsSold} units sold
                          </p>
                        </div>
                        <span className="font-medium tabular-nums text-[#141413]">
                          {formatPrice(tp.revenueCents, sym)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#78756E] font-light py-4">
                    Sales rankings appear automatically once customer orders are
                    placed.
                  </p>
                )}
              </div>

              <div className="bg-white border border-[#E6E3DC] p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[#F0EEE9] pb-3">
                  <h2 className="text-[11px] uppercase tracking-[0.16em] font-medium text-[#141413]">
                    Low Stock Watchlist (≤ 8 units)
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("products")}
                    className="text-[10.5px] text-[#5A5854] hover:text-[#141413]"
                  >
                    Manage
                  </button>
                </div>
                {analytics?.lowStockProducts &&
                analytics.lowStockProducts.length > 0 ? (
                  <ul className="divide-y divide-[#F0EEE9] text-xs">
                    {analytics.lowStockProducts.map((item) => (
                      <li
                        key={item.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <span className="text-[#141413]">{item.title}</span>
                        <span className="text-[#7F2B28] font-medium tabular-nums">
                          {item.stockCount} left
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#2F4F3E] font-light py-4">
                    All products currently have healthy stock levels.
                  </p>
                )}
              </div>
            </div>

            {/* Recent Inventory Ledger + Audit Activity */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#E6E3DC] p-6 space-y-4">
                <h2 className="text-[11px] uppercase tracking-[0.16em] font-medium text-[#141413] border-b border-[#F0EEE9] pb-3">
                  Inventory Ledger
                </h2>
                {analytics?.recentInventory &&
                analytics.recentInventory.length > 0 ? (
                  <ul className="divide-y divide-[#F0EEE9] text-xs max-h-72 overflow-y-auto">
                    {analytics.recentInventory.map((log) => (
                      <li
                        key={log.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-[#141413] truncate">
                            {log.productTitle}
                          </p>
                          <p className="text-[10.5px] text-[#827F79]">
                            {log.reason.replace(/_/g, " ")}
                            {log.reference ? ` · ${log.reference}` : ""}
                          </p>
                        </div>
                        <div className="text-end shrink-0 tabular-nums">
                          <span
                            className={cn(
                              "font-medium",
                              log.changeQty < 0
                                ? "text-[#7F2B28]"
                                : "text-[#2F4F3E]"
                            )}
                          >
                            {log.changeQty > 0
                              ? `+${log.changeQty}`
                              : log.changeQty}
                          </span>
                          <span className="block text-[10px] text-[#827F79]">
                            {log.previousStock} → {log.newStock}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#78756E] font-light py-4">
                    Stock deductions and adjustments will be logged here
                    automatically.
                  </p>
                )}
              </div>

              <div className="bg-white border border-[#E6E3DC] p-6 space-y-4">
                <h2 className="text-[11px] uppercase tracking-[0.16em] font-medium text-[#141413] border-b border-[#F0EEE9] pb-3 flex items-center gap-2">
                  <Activity className="h-3.5 w-3.5 text-[#827F79]" />
                  Recent Activity Log
                </h2>
                {analytics?.recentAudit && analytics.recentAudit.length > 0 ? (
                  <ul className="divide-y divide-[#F0EEE9] text-xs max-h-72 overflow-y-auto">
                    {analytics.recentAudit.map((ev) => (
                      <li key={ev.id} className="py-2.5 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#141413]">{ev.summary}</span>
                          <span className="text-[10px] text-[#827F79] shrink-0 tabular-nums">
                            {new Date(ev.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#827F79] font-mono">
                          {ev.action} · {ev.actor}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#78756E] font-light py-4">
                    System activity will be recorded here as changes happen.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ======================== TAB: PRODUCTS ======================== */}
        {activeTab === "products" && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#827F79]">
                  Catalog &amp; Inventory
                </p>
                <h1 className="font-display text-4xl font-light text-[#141413] mt-1">
                  Products
                </h1>
              </div>
              <div className="flex items-center gap-2.5">
                <a
                  href="/api/export/products"
                  className="inline-flex items-center gap-1.5 px-4 py-3 border border-[#DCD8CE] bg-white text-[10.5px] uppercase tracking-[0.14em] text-[#141413] hover:border-[#141413] transition-colors"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setDrawerOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-[#141413] text-white text-[11px] uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] transition-colors shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Product
                </button>
              </div>
            </div>

            {/* Filter Toolbar */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#827F79] absolute start-3.5 top-1/2 -translate-y-1/2 stroke-[1.5]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isUrdu
                      ? "نام یا تفصیل سے مصنوعات تلاش کریں…"
                      : "Search by title or description…"
                  }
                  className="w-full bg-white border border-[#E6E3DC] ps-10 pe-4 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-white border border-[#E6E3DC] px-4 py-2.5 text-xs uppercase tracking-[0.12em] text-[#141413] focus:outline-none focus:border-[#141413]"
              >
                <option value="all">All Categories</option>
                <option value="eau-de-parfum">Eau de Parfum</option>
                <option value="attar-oils">Perfume Oils</option>
                <option value="home-incense">Home</option>
                <option value="discovery-sets">Sets</option>
              </select>
            </div>

            {/* Product List */}
            <div className="border border-[#E6E3DC] bg-white divide-y divide-[#E6E3DC]">
              {filteredProducts.length === 0 ? (
                <div className="py-16 px-6 text-center space-y-3">
                  <p className="font-display text-2xl font-light text-[#141413]">
                    No products match
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProduct(null);
                      setDrawerOpen(true);
                    }}
                    className="px-5 py-2.5 bg-[#141413] text-white text-[11px] uppercase tracking-[0.14em]"
                  >
                    Add Product
                  </button>
                </div>
              ) : (
                filteredProducts.map((product) => {
                  const fullIdx = orderedProducts.findIndex(
                    (p) => p.id === product.id
                  );
                  return (
                    <div
                      key={product.id}
                      className={cn(
                        "p-4 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center gap-4 justify-between hover:bg-[#FAFAF8] transition-colors",
                        !product.isPublished && "opacity-65"
                      )}
                    >
                      <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                        {categoryFilter === "all" && !searchQuery && (
                          <div className="hidden sm:flex flex-col gap-0.5 text-[#9A968E]">
                            <button
                              type="button"
                              disabled={fullIdx === 0}
                              onClick={() => void moveProductOrder(fullIdx, -1)}
                              className="p-0.5 hover:text-[#141413] disabled:opacity-20"
                              title="Move up"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={fullIdx === orderedProducts.length - 1}
                              onClick={() => void moveProductOrder(fullIdx, 1)}
                              className="p-0.5 hover:text-[#141413] disabled:opacity-20"
                              title="Move down"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(product);
                            setDrawerOpen(true);
                          }}
                          className="relative h-16 w-12 shrink-0 bg-[#F0EEE9] overflow-hidden group"
                          title="Edit photo & details"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={product.primaryImageUrl}
                            alt={product.title}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 bg-[#141413]/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Pencil className="h-3.5 w-3.5 text-white" />
                          </span>
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-xl font-normal text-[#141413] leading-tight">
                              {product.title}
                            </h3>
                            {product.badge && (
                              <span className="px-1.5 py-0.5 bg-[#F0EEE9] text-[#5A5854] text-[9px] uppercase tracking-[0.12em]">
                                {product.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#6B6862] font-light truncate mt-0.5">
                            {product.subtitle}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-[11px] text-[#827F79]">
                            <span>{getCategoryLabel(product.category)}</span>
                            <span>·</span>
                            <span className="text-[#141413] font-medium tabular-nums">
                              {formatPrice(product.priceCents, sym)}
                            </span>
                            <span>·</span>
                            <span
                              className={cn(
                                "tabular-nums",
                                product.stockCount <= 5
                                  ? "text-[#7F2B28] font-medium"
                                  : "text-[#5A5854]"
                              )}
                            >
                              {product.stockCount} in stock
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void quickToggleProduct(product, {
                              inStock: !product.inStock,
                            })
                          }
                          className={cn(
                            "px-2.5 py-1.5 text-[10px] uppercase tracking-[0.12em] border transition-colors",
                            product.inStock
                              ? "border-[#E6E3DC] bg-white text-[#2F4F3E] hover:border-[#141413]"
                              : "border-[#7F2B28]/35 bg-[#7F2B28]/5 text-[#7F2B28]"
                          )}
                        >
                          {product.inStock ? "In Stock" : "Sold Out"}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void quickToggleProduct(product, {
                              isPublished: !product.isPublished,
                            })
                          }
                          className={cn(
                            "inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.12em] border transition-colors",
                            product.isPublished
                              ? "border-[#E6E3DC] bg-[#F7F6F2] text-[#141413]"
                              : "border-[#DCD8CE] bg-white text-[#827F79]"
                          )}
                        >
                          {product.isPublished ? (
                            <>
                              <Eye className="h-3 w-3" /> Live
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3 w-3" /> Draft
                            </>
                          )}
                        </button>

                        <Link
                          href={`/product/${product.slug}`}
                          target="_blank"
                          className="p-2 border border-[#E6E3DC] text-[#6B6862] hover:text-[#141413] hover:border-[#141413]"
                          title="Open live page"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(product);
                            setDrawerOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#141413] text-white text-[10.5px] uppercase tracking-[0.14em] font-medium hover:bg-[#2E2D2A] transition-colors"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ======================== TAB: ORDERS & FULFILLMENT ======================== */}
        {activeTab === "orders" && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#827F79]">
                  Fulfillment &amp; Inventory Allocation
                </p>
                <h1 className="font-display text-4xl font-light text-[#141413] mt-1">
                  Orders ({orders.length})
                </h1>
              </div>
              <a
                href="/api/export/orders"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#DCD8CE] bg-white text-[10.5px] uppercase tracking-[0.14em] text-[#141413] hover:border-[#141413] transition-colors self-start sm:self-auto"
              >
                <Download className="h-3.5 w-3.5" /> Export Orders CSV
              </a>
            </div>

            {orders.length === 0 ? (
              <div className="bg-white border border-[#E6E3DC] p-12 text-center">
                <p className="font-display text-2xl font-light text-[#141413]">
                  No orders yet
                </p>
                <p className="text-xs text-[#6B6862] mt-1 font-light">
                  Customer bag reservations deduct inventory automatically and
                  appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => {
                  const td = trackingDrafts[order.id] ?? {
                    carrier: order.carrier || "",
                    trackingNumber: order.trackingNumber || "",
                  };
                  return (
                    <div
                      key={order.id}
                      className="bg-white border border-[#E6E3DC] p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F0EEE9]">
                        <div>
                          <span className="font-mono text-xs font-medium text-[#141413]">
                            {order.orderNumber}
                          </span>
                          <span className="mx-2 text-[#CFCBC2]">·</span>
                          <span className="font-medium text-sm text-[#141413]">
                            {order.customerName}
                          </span>
                          {order.promoCode && (
                            <span className="ms-2 px-1.5 py-0.5 bg-[#F0EEE9] text-[10px] font-mono text-[#2F4F3E]">
                              {order.promoCode} (-
                              {formatPrice(order.discountCents, sym)})
                            </span>
                          )}
                          <span className="block text-[11px] text-[#78756E] mt-0.5">
                            {new Date(order.createdAt).toLocaleString()} ·{" "}
                            {order.customerEmail} · {order.customerPhone}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-base font-medium tabular-nums text-[#141413]">
                            {formatPrice(order.totalCents, sym)}
                          </span>
                          <select
                            value={order.status}
                            onChange={(e) =>
                              void updateOrder(order.id, {
                                status: e.target.value,
                              })
                            }
                            className="bg-[#F7F6F2] border border-[#DCD8CE] px-3 py-1.5 text-[11px] uppercase tracking-[0.1em] text-[#141413] focus:outline-none focus:border-[#141413]"
                          >
                            {ORDER_STATUSES.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="space-y-1.5">
                          {(order.items ?? []).map((item, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-between gap-2 bg-[#F7F6F2] px-3 py-2"
                            >
                              <span className="text-[#141413]">
                                {item.quantity} × {item.title}{" "}
                                <span className="text-[#827F79]">
                                  ({item.volumeMl.split("/")[0]?.trim()})
                                </span>
                              </span>
                              <span className="tabular-nums font-medium">
                                {formatPrice(
                                  item.priceCents * item.quantity,
                                  sym
                                )}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="space-y-3 text-[#5A5854]">
                          <p>
                            <span className="text-[#827F79]">Ship to: </span>
                            {order.shippingAddress}
                          </p>
                          {order.notes && (
                            <p>
                              <span className="text-[#827F79]">Note: </span>
                              {order.notes}
                            </p>
                          )}

                          {/* Carrier & Tracking Bar */}
                          <div className="pt-2 border-t border-[#F0EEE9] flex flex-wrap items-center gap-2">
                            <Truck className="h-3.5 w-3.5 text-[#827F79] shrink-0" />
                            <input
                              type="text"
                              value={td.carrier}
                              onChange={(e) =>
                                setTrackingDrafts((prev) => ({
                                  ...prev,
                                  [order.id]: {
                                    ...td,
                                    carrier: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Carrier (DHL, UPS)"
                              className="w-32 bg-[#F7F6F2] border border-[#E6E3DC] px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-[#141413]"
                            />
                            <input
                              type="text"
                              value={td.trackingNumber}
                              onChange={(e) =>
                                setTrackingDrafts((prev) => ({
                                  ...prev,
                                  [order.id]: {
                                    ...td,
                                    trackingNumber: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Tracking number"
                              className="flex-1 min-w-[130px] bg-[#F7F6F2] border border-[#E6E3DC] px-2.5 py-1.5 text-[11px] font-mono focus:outline-none focus:border-[#141413]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void updateOrder(order.id, {
                                  carrier: td.carrier,
                                  trackingNumber: td.trackingNumber,
                                  status:
                                    td.trackingNumber &&
                                    order.status === "pending"
                                      ? "shipped"
                                      : order.status,
                                })
                              }
                              className="px-3 py-1.5 bg-[#141413] text-white text-[10px] uppercase tracking-[0.12em] hover:bg-[#2E2D2A]"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-3 pt-4">
              <h2 className="text-[11px] uppercase tracking-[0.16em] text-[#5A5854] font-medium flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-[#827F79]" />
                Newsletter Subscribers ({subscribers.length})
              </h2>
              {subscribers.length === 0 ? (
                <p className="text-xs text-[#6B6862] bg-white border border-[#E6E3DC] p-5 font-light">
                  No newsletter signups yet.
                </p>
              ) : (
                <div className="bg-white border border-[#E6E3DC] divide-y divide-[#F0EEE9]">
                  {subscribers.map((sub) => (
                    <div
                      key={sub.id}
                      className="px-4 py-3 flex items-center justify-between text-xs"
                    >
                      <span className="text-[#141413]">{sub.email}</span>
                      <span className="text-[#827F79]">
                        {new Date(sub.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================== TAB: IDENTITY / SECURITY MONITORING ======================== */}
        {activeTab === "identity" && (
          <AdminSecurityConsole />
        )}

        {/* ======================== TAB: PROMO CODES ======================== */}
        {activeTab === "promos" && (
          <div className="space-y-8">
            <div className="pb-6 border-b border-[#E6E3DC]">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#827F79]">
                Discounts Engine
              </p>
              <h1 className="font-display text-4xl font-light text-[#141413] mt-1">
                Promo Codes
              </h1>
            </div>

            <form
              onSubmit={handleCreatePromo}
              className="bg-white border border-[#E6E3DC] p-6 space-y-5"
            >
              <h2 className="text-[11px] uppercase tracking-[0.16em] font-medium text-[#141413] border-b border-[#F0EEE9] pb-3">
                Create New Discount Code
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#5A5854] mb-1.5">
                    Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={newPromoCode}
                    onChange={(e) =>
                      setNewPromoCode(e.target.value.toUpperCase())
                    }
                    placeholder="SPRING15"
                    className="w-full bg-white border border-[#DCD8CE] px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#5A5854] mb-1.5">
                    Discount Type
                  </label>
                  <select
                    value={newPromoType}
                    onChange={(e) =>
                      setNewPromoType(e.target.value as "percentage" | "fixed")
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount ({sym})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#5A5854] mb-1.5">
                    Value ({newPromoType === "percentage" ? "%" : sym}) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={newPromoType === "percentage" ? 90 : 10000}
                    required
                    value={newPromoValue}
                    onChange={(e) => setNewPromoValue(e.target.value)}
                    className="w-full bg-white border border-[#DCD8CE] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#5A5854] mb-1.5">
                    Description
                  </label>
                  <input
                    type="text"
                    value={newPromoDesc}
                    onChange={(e) => setNewPromoDesc(e.target.value)}
                    placeholder="Seasonal 15% offer"
                    className="w-full bg-white border border-[#DCD8CE] px-3 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#5A5854] mb-1.5">
                    Min Order ({sym})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newPromoMin}
                    onChange={(e) => setNewPromoMin(e.target.value)}
                    className="w-full bg-white border border-[#DCD8CE] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#5A5854] mb-1.5">
                    Usage Limit (Optional)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newPromoMaxUses}
                    onChange={(e) => setNewPromoMaxUses(e.target.value)}
                    placeholder="Unlimited"
                    className="w-full bg-white border border-[#DCD8CE] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingPromo}
                className="px-6 py-2.5 bg-[#141413] text-white text-[11px] uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] disabled:opacity-50 inline-flex items-center gap-2"
              >
                {creatingPromo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Create Code
              </button>
            </form>

            <div className="bg-white border border-[#E6E3DC] divide-y divide-[#E6E3DC]">
              {promos.length === 0 ? (
                <p className="p-8 text-center text-xs text-[#78756E] font-light">
                  No promo codes configured.
                </p>
              ) : (
                promos.map((promo) => (
                  <div
                    key={promo.id}
                    className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-sm font-semibold text-[#141413]">
                          {promo.code}
                        </span>
                        <span className="px-2 py-0.5 bg-[#F0EEE9] text-[10px] text-[#141413] tabular-nums">
                          {promo.type === "percentage"
                            ? `${promo.value}% off`
                            : `${formatPrice(promo.value, sym)} off`}
                        </span>
                        {!promo.isActive && (
                          <span className="text-[10px] uppercase tracking-[0.12em] text-[#827F79]">
                            Paused
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6B6862] font-light mt-0.5">
                        {promo.description || "Store discount"} · Min{" "}
                        {formatPrice(promo.minOrderCents, sym)} · Used{" "}
                        {promo.usedCount}
                        {promo.maxUses ? ` / ${promo.maxUses}` : ""} times
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void togglePromo(promo)}
                        className="px-3 py-1.5 border border-[#DCD8CE] text-[10px] uppercase tracking-[0.12em] text-[#141413] hover:border-[#141413]"
                      >
                        {promo.isActive ? "Pause" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deletePromo(promo.id)}
                        className="p-1.5 text-[#7F2B28] hover:opacity-70"
                        title="Delete promo code"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ======================== TAB: REVIEWS & CONCIERGE INBOX ======================== */}
        {activeTab === "inbox" && (
          <div className="space-y-10">
            <div className="pb-6 border-b border-[#E6E3DC]">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#827F79]">
                Moderation &amp; Concierge
              </p>
              <h1 className="font-display text-4xl font-light text-[#141413] mt-1">
                Reviews &amp; Client Inquiries
              </h1>
            </div>

            {/* Concierge Inquiries */}
            <div className="space-y-3">
              <h2 className="text-[11px] uppercase tracking-[0.16em] text-[#5A5854] font-medium">
                Concierge Messages ({inquiries.length})
              </h2>
              {inquiries.length === 0 ? (
                <p className="bg-white border border-[#E6E3DC] p-6 text-xs text-[#78756E] font-light">
                  No concierge inquiries submitted yet. Customers can message
                  you from <strong>/contact</strong>.
                </p>
              ) : (
                <div className="bg-white border border-[#E6E3DC] divide-y divide-[#E6E3DC]">
                  {inquiries.map((msg) => (
                    <div key={msg.id} className="p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-medium text-sm text-[#141413]">
                            {msg.name}
                          </span>
                          <span className="ms-2 px-1.5 py-0.5 bg-[#F0EEE9] text-[10px] uppercase tracking-[0.1em] text-[#5A5854]">
                            {msg.topic}
                          </span>
                          <span className="block text-[11px] text-[#78756E]">
                            {msg.email}
                            {msg.phone ? ` · ${msg.phone}` : ""} ·{" "}
                            {new Date(msg.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <select
                          value={msg.status}
                          onChange={(e) =>
                            void updateInquiryStatus(msg.id, e.target.value)
                          }
                          className="bg-[#F7F6F2] border border-[#DCD8CE] px-2.5 py-1 text-[10.5px] uppercase tracking-[0.1em]"
                        >
                          <option value="new">New</option>
                          <option value="read">Read</option>
                          <option value="replied">Replied</option>
                          <option value="archived">Archived</option>
                        </select>
                      </div>
                      <p className="text-xs text-[#3F3D39] leading-relaxed font-light">
                        {msg.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Product Reviews */}
            <div className="space-y-3">
              <h2 className="text-[11px] uppercase tracking-[0.16em] text-[#5A5854] font-medium">
                Product Reviews ({reviews.length})
              </h2>
              {reviews.length === 0 ? (
                <p className="bg-white border border-[#E6E3DC] p-6 text-xs text-[#78756E] font-light">
                  No product reviews yet.
                </p>
              ) : (
                <div className="bg-white border border-[#E6E3DC] divide-y divide-[#E6E3DC]">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className={cn(
                        "p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4",
                        !rev.isApproved && "opacity-60"
                      )}
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-medium text-[#141413]">
                            {rev.productTitle}
                          </span>
                          <span className="text-[#CFCBC2]">·</span>
                          <span className="inline-flex items-center gap-0.5 text-[#141413]">
                            {rev.rating}
                            <Star className="h-3 w-3 fill-[#141413]" />
                          </span>
                          <span className="text-[#CFCBC2]">·</span>
                          <span className="text-[#6B6862]">
                            {rev.authorName} ({rev.authorEmail})
                          </span>
                        </div>
                        {rev.headline && (
                          <p className="text-sm font-medium text-[#141413]">
                            {rev.headline}
                          </p>
                        )}
                        <p className="text-xs text-[#54524E] font-light leading-relaxed">
                          {rev.body}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void toggleReviewApproved(rev)}
                          className="px-3 py-1.5 border border-[#DCD8CE] text-[10px] uppercase tracking-[0.12em] hover:border-[#141413]"
                        >
                          {rev.isApproved ? "Hide" : "Approve"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteReview(rev.id)}
                          className="p-1.5 text-[#7F2B28] hover:opacity-70"
                          title="Delete review"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================== TAB: BRAND & LOGO ======================== */}
        {activeTab === "brand" && (
          <form onSubmit={saveSettings} className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#827F79]">
                  Identity
                </p>
                <h1 className="font-display text-4xl font-light text-[#141413] mt-1">
                  Brand &amp; Logo
                </h1>
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#141413] text-white text-[11px] uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] disabled:opacity-50 shrink-0"
              >
                {savingSettings ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" /> Save Changes
                  </>
                )}
              </button>
            </div>

            {settingsSavedMsg && (
              <div className="bg-[#1B2420] text-white px-4 py-3 text-xs flex items-center gap-2">
                <Check className="h-4 w-4 text-[#C6B39A]" />
                {settingsSavedMsg}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-[#E6E3DC] p-8 flex flex-col items-center justify-center gap-3">
                <span className="text-[9.5px] uppercase tracking-[0.18em] text-[#827F79]">
                  Header Preview
                </span>
                <BrandLogo
                  brandName={settingsDraft.brandName}
                  logoUrl={settingsDraft.logoUrl}
                  subtext={settingsDraft.logoSubtext}
                  variant="light"
                  size="lg"
                />
              </div>
              <div className="bg-[#141413] p-8 flex flex-col items-center justify-center gap-3">
                <span className="text-[9.5px] uppercase tracking-[0.18em] text-[#827F79]">
                  Footer Preview
                </span>
                <BrandLogo
                  brandName={settingsDraft.brandName}
                  logoUrl={settingsDraft.logoUrl}
                  subtext={settingsDraft.logoSubtext}
                  variant="dark"
                  seal
                  size="lg"
                />
              </div>
            </div>

            <div className="bg-white border border-[#E6E3DC] p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Store Name
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsDraft.brandName}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        brandName: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                  <p className="mt-1 text-[11px] text-[#827F79]">
                    The name appears beside your emblem across the store.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Logo Caption
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.logoSubtext}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        logoSubtext: e.target.value,
                      })
                    }
                    placeholder="PERFUMES"
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <ImageUploaderField
                label="House logo"
                helperText="Your SCENTSABAD signature is the default. Upload a new image to replace it, or clear your upload to restore the house mark."
                value={settingsDraft.logoUrl || HOUSE_LOGO}
                onChange={(url) =>
                  setSettingsDraft({ ...settingsDraft, logoUrl: url })
                }
                allowClear={!isHouseLogo(settingsDraft.logoUrl)}
                onClear={() =>
                  setSettingsDraft({ ...settingsDraft, logoUrl: HOUSE_LOGO })
                }
                aspectClass="aspect-square max-h-32"
                previewFit="contain"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3 border-t border-[#F0EEE9]">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Tagline
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.brandTagline}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        brandTagline: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Announcement Bar
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.announcementText}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        announcementText: e.target.value,
                      })
                    }
                    placeholder="Leave blank to hide"
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#E6E3DC] p-6 space-y-5">
              <h2 className="text-xs uppercase tracking-[0.16em] text-[#5A5854] font-medium border-b border-[#F0EEE9] pb-3">
                Contact, Currency &amp; Shipping
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={settingsDraft.contactEmail}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        contactEmail: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Phone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.contactPhone}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        contactPhone: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Instagram
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.instagramHandle}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        instagramHandle: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Symbol
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.currencySymbol}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        currencySymbol: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Code
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.currencyCode}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        currencyCode: e.target.value.toUpperCase(),
                      })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Free Ship Over
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={Math.round(
                      settingsDraft.freeShippingThresholdCents / 100
                    )}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        freeShippingThresholdCents:
                          Math.max(0, Number(e.target.value) || 0) * 100,
                      })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Flat Shipping
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={Math.round(settingsDraft.flatShippingCents / 100)}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        flatShippingCents:
                          Math.max(0, Number(e.target.value) || 0) * 100,
                      })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                  Footer Summary
                </label>
                <textarea
                  rows={2}
                  value={settingsDraft.footerNote}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      footerNote: e.target.value,
                    })
                  }
                  className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                />
              </div>
            </div>
          </form>
        )}

        {/* ======================== TAB: HERO & STORY ======================== */}
        {activeTab === "homepage" && (
          <form onSubmit={saveSettings} className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#827F79]">
                  Homepage
                </p>
                <h1 className="font-display text-4xl font-light text-[#141413] mt-1">
                  Hero Banner
                </h1>
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#141413] text-white text-[11px] uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] disabled:opacity-50 shrink-0"
              >
                {savingSettings ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" /> Save Changes
                  </>
                )}
              </button>
            </div>

            {settingsSavedMsg && (
              <div className="bg-[#1B2420] text-white px-4 py-3 text-xs flex items-center gap-2">
                <Check className="h-4 w-4 text-[#C6B39A]" />
                {settingsSavedMsg}
              </div>
            )}

            <div className="bg-white border border-[#E6E3DC] p-6 space-y-5">
              <h2 className="text-xs uppercase tracking-[0.16em] text-[#5A5854] font-medium border-b border-[#F0EEE9] pb-3">
                Hero Banner
              </h2>

              <ImageUploaderField
                label="Campaign Photograph"
                helperText="Recommended wide 16:9 image."
                value={settingsDraft.heroImageUrl}
                onChange={(url) =>
                  setSettingsDraft({ ...settingsDraft, heroImageUrl: url })
                }
                aspectClass="aspect-video max-h-40"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Eyebrow Label
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.heroEyebrow}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        heroEyebrow: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-xs uppercase tracking-[0.12em] focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                      Primary Button
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.heroCtaText}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          heroCtaText: e.target.value,
                        })
                      }
                      className="w-full bg-white border border-[#DCD8CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                      Secondary Link
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.heroSecondaryCtaText}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          heroSecondaryCtaText: e.target.value,
                        })
                      }
                      className="w-full bg-white border border-[#DCD8CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                  Headline (Line breaks allowed)
                </label>
                <textarea
                  rows={2}
                  value={settingsDraft.heroHeadline}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      heroHeadline: e.target.value,
                    })
                  }
                  className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 font-display text-2xl focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                  Subheadline
                </label>
                <textarea
                  rows={2}
                  value={settingsDraft.heroSubheadline}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      heroSubheadline: e.target.value,
                    })
                  }
                  className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                />
              </div>
            </div>


          </form>
        )}

        {/* ======================== TAB: MEDIA LIBRARY ======================== */}
        {activeTab === "media" && (
          <div className="space-y-8">
            <div className="pb-6 border-b border-[#E6E3DC]">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#827F79]">
                Assets
              </p>
              <h1 className="font-display text-4xl font-light text-[#141413] mt-1">
                Media Library
              </h1>
            </div>

            <div className="bg-white border border-[#E6E3DC] p-6">
              <ImageUploaderField
                label="Upload New Image"
                helperText="Uploaded photos are stored in PostgreSQL and immediately selectable inside any product."
                value={mediaAssets[0]?.url || ""}
                onChange={() => {
                  void loadOwnerWorkspaceData();
                  showToast("Image added to library.", "success");
                }}
              />
            </div>

            <div className="space-y-3">
              <h2 className="text-[11px] uppercase tracking-[0.16em] text-[#5A5854] font-medium">
                Uploaded Photos ({mediaAssets.length})
              </h2>
              {mediaAssets.length === 0 ? (
                <p className="text-xs text-[#6B6862] bg-white border border-[#E6E3DC] p-6 font-light">
                  No custom uploads yet.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {mediaAssets.map((asset) => (
                    <div
                      key={asset.id}
                      className="bg-white border border-[#E6E3DC] overflow-hidden flex flex-col"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={asset.url}
                        alt={asset.filename}
                        className="aspect-square w-full object-cover bg-[#F0EEE9]"
                      />
                      <div className="p-2.5 flex items-center justify-between gap-2 text-[10.5px] border-t border-[#F0EEE9]">
                        <span className="truncate text-[#141413]">
                          {asset.filename}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(asset.url);
                              setCopiedUrl(asset.url);
                              setTimeout(() => setCopiedUrl(null), 1500);
                            }}
                            className="p-1 text-[#5A5854] hover:text-[#141413]"
                            title="Copy URL"
                          >
                            {copiedUrl === asset.url ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteMediaAsset(asset.id)}
                            className="p-1 text-[#7F2B28] hover:opacity-70"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h2 className="text-[11px] uppercase tracking-[0.16em] text-[#5A5854] font-medium">
                Curated Studio Library ({STUDIO_IMAGE_LIBRARY.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                {STUDIO_IMAGE_LIBRARY.map((item) => (
                  <div
                    key={item.url}
                    className="bg-white border border-[#E6E3DC] overflow-hidden"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt={item.label}
                      className="aspect-square w-full object-cover bg-[#F0EEE9]"
                    />
                    <p className="p-2 text-[10px] text-[#5A5854] truncate border-t border-[#F0EEE9]">
                      {item.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ======================== TAB: SECURITY ======================== */}
        {activeTab === "security" && (
          <div className="space-y-8 max-w-4xl">
            <div className="pb-6 border-b border-[#E6E3DC]">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#827F79]">
                Defense-in-Depth Security Center
              </p>
              <h1 className="font-display text-4xl font-light text-[#141413] mt-1">
                Account &amp; Security
              </h1>
            </div>

            {ownerMfaStatus?.required && !ownerMfaStatus.enabled && (
              <section className="bg-[#FFFCF4] border-2 border-[#8C7355] p-6 sm:p-8 space-y-5">
                <div className="flex items-start gap-3">
                  <Shield className="mt-0.5 h-5 w-5 text-[#8C7355] shrink-0" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#141413]">Secure the administrator account</h2>
                    <p className="mt-1 text-xs text-[#5A5854]">Authenticator MFA is required before administrative APIs and store controls unlock. Scan this code using an authenticator app, then enter its current 6-digit code.</p>
                  </div>
                </div>
                {ownerRecoveryCodes.length > 0 ? (
                  <div className="bg-white border border-[#DCD8CE] p-5 space-y-3">
                    <h3 className="text-xs font-semibold">Save these one-time recovery codes now</h3>
                    <p className="text-xs text-[#6B6862]">Each code works once. SCENTSABAD stores only protected hashes; these recovery codes cannot be displayed again.</p>
                    <div className="grid grid-cols-2 gap-2 font-mono text-sm" dir="ltr">
                      {ownerRecoveryCodes.map((code) => <code key={code} className="bg-[#F7F6F2] px-3 py-2 text-center">{code}</code>)}
                    </div>
                    <button type="button" onClick={()=>setOwnerRecoveryCodes([])} className="px-4 py-2 bg-[#141413] text-white text-xs">I saved my codes</button>
                  </div>
                ) : mfaSetup ? (
                  <div className="bg-white border border-[#E6E3DC] p-5 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-5 items-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={mfaSetup.qrDataUrl} alt="SCENTSABAD authenticator enrollment QR" width={190} height={190} className="w-48 h-48 border border-[#E6E3DC]" />
                    <form onSubmit={confirmOwnerMfaSetup} className="space-y-3">
                      <p className="text-xs text-[#5A5854]">Scan with an RFC 6238 compatible authenticator. Or add this secret manually:</p>
                      <code dir="ltr" className="block select-all break-all bg-[#F7F6F2] p-3 text-xs font-mono">{mfaSetup.secret}</code>
                      <label className="block text-xs">Current six-digit code
                        <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} dir="ltr" value={ownerMfaCode} onChange={(e)=>setOwnerMfaCode(e.target.value.replace(/\\D/g,""))} className="mt-1 w-full border border-[#DCD8CE] p-3 font-mono" />
                      </label>
                      {loginError && <p className="text-xs text-[#7F2B28]">{loginError}</p>}
                      <button className="px-5 py-3 bg-[#141413] text-white text-xs">Verify &amp; enable MFA</button>
                    </form>
                  </div>
                ) : (
                  <div>
                    <p className="mb-3 text-[11px] text-[#5A5854]">TOTP secrets are encrypted using AES-256-GCM before being stored.</p>
                    <button type="button" onClick={()=>void beginOwnerMfaSetup()} className="px-5 py-3 bg-[#141413] text-white text-xs">Set up authenticator</button>
                  </div>
                )}
              </section>
            )}

            {/* Active Protection Status Matrix */}
            <div className="bg-white border border-[#E6E3DC] p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#F0EEE9] pb-3">
                <Shield className="h-4 w-4 text-[#2F4F3E]" />
                <h2 className="text-[11px] uppercase tracking-[0.16em] font-medium text-[#141413]">
                  Active Hardening Controls
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {[
                  {
                    title: "Edge WAF & CSP",
                    detail: "Strict Content-Security-Policy, HSTS, X-Frame-Options DENY, scanner block",
                  },
                  {
                    title: "HMAC CSRF Protection",
                    detail: "Session-bound HMAC-SHA256 token + Same-Origin & Sec-Fetch-Site verification",
                  },
                  {
                    title: "Device-Bound Sessions",
                    detail: "HttpOnly + SameSite=Strict cookie bound to User-Agent SHA-256 fingerprint",
                  },
                  {
                    title: "Dual Brute-Force Lockout",
                    detail: "PostgreSQL-persisted 5-attempt lockout on both IP address and target email",
                  },
                  {
                    title: "SSRF & Upload Guard",
                    detail: "Private IP / cloud metadata block + binary magic-byte & polyglot script scan",
                  },
                  {
                    title: "Injection & Pollution Guard",
                    detail: "Drizzle parameterized SQL, strict Zod schemas, __proto__ & CSV formula neutralization",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="bg-[#F7F6F2] border border-[#E6E3DC] p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#141413]">
                        {item.title}
                      </span>
                      <span className="text-[9.5px] uppercase tracking-[0.12em] text-[#2F4F3E] font-medium">
                        Active
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6B6862] font-light leading-snug">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Credentials Form */}
              <form
                onSubmit={handleUpdateSecurity}
                className="lg:col-span-7 bg-white border border-[#E6E3DC] p-6 space-y-5"
              >
                <h2 className="text-[11px] uppercase tracking-[0.16em] font-medium text-[#141413] border-b border-[#F0EEE9] pb-3">
                  Rotate Owner Credentials
                </h2>

                {securityMsg && (
                  <div
                    className={cn(
                      "px-4 py-3 text-xs border",
                      securityMsg.tone === "ok"
                        ? "bg-[#1B2420] text-white border-[#1B2420]"
                        : "bg-[#7F2B28]/5 text-[#7F2B28] border-[#7F2B28]/30"
                    )}
                  >
                    {securityMsg.text}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Sign-In Email
                  </label>
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Current Password *
                  </label>
                  <input
                    type="password"
                    required
                    dir="ltr"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Required to confirm changes"
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    New Password (Optional · Min 10 chars)
                  </label>
                  <input
                    type="password"
                    minLength={10}
                    dir="ltr"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Uppercase, lowercase, digit & symbol"
                    className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                  <p className="mt-1.5 text-[11px] text-[#78756E] font-light">
                    Must be 10+ characters with uppercase, lowercase, number,
                    and special symbol. Saving automatically revokes all other
                    signed-in devices.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={savingSecurity}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#141413] text-white text-[11px] uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] disabled:opacity-50"
                >
                  {savingSecurity ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Updating…
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" /> Save &amp; Rotate
                      Sessions
                    </>
                  )}
                </button>
              </form>

              {/* Active Device Sessions Panel */}
              <div className="lg:col-span-5 bg-white border border-[#E6E3DC] p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-[#F0EEE9] pb-3">
                  <h2 className="text-[11px] uppercase tracking-[0.16em] font-medium text-[#141413]">
                    Active Sessions ({activeSessions.length})
                  </h2>
                  {activeSessions.some((s) => !s.isCurrent) && (
                    <button
                      type="button"
                      onClick={() => void revokeOtherDevices()}
                      className="text-[10px] uppercase tracking-[0.12em] text-[#7F2B28] hover:underline"
                    >
                      Revoke Others
                    </button>
                  )}
                </div>

                {activeSessions.length === 0 ? (
                  <p className="text-xs text-[#78756E] font-light">
                    Current session active.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F0EEE9] text-xs">
                    {activeSessions.map((sess) => (
                      <li key={sess.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            dir="ltr"
                            className="font-mono text-[11px] font-medium text-[#141413]"
                          >
                            {sess.ipAddress}
                          </span>
                          {sess.isCurrent ? (
                            <span className="px-2 py-0.5 bg-[#1B2420] text-white text-[9.5px] uppercase tracking-[0.1em]">
                              This Device
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void revokeSessionById(sess.id)}
                              className="text-[10px] uppercase tracking-[0.12em] text-[#7F2B28] hover:underline"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-[#6B6862] truncate font-light">
                          {sess.userAgent}
                        </p>
                        <p className="text-[10px] text-[#827F79] tabular-nums">
                          Signed in{" "}
                          {new Date(sess.createdAt).toLocaleDateString()} ·
                          Expires{" "}
                          {new Date(sess.expiresAt).toLocaleDateString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
        </main>
      </div>

      <ProductEditDrawer
        open={drawerOpen}
        product={editingProduct}
        currencySymbol={sym}
        onClose={() => setDrawerOpen(false)}
        onSaved={(saved, isNew) => {
          setProducts((prev) =>
            isNew
              ? [...prev, saved]
              : prev.map((p) => (p.id === saved.id ? saved : p))
          );
          void loadOwnerWorkspaceData();
        }}
        onDeleted={(id) => {
          setProducts((prev) => prev.filter((p) => p.id !== id));
          void loadOwnerWorkspaceData();
        }}
      />
    </div>
  );
}
