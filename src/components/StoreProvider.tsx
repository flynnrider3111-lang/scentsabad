"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { Check, AlertCircle, X } from "lucide-react";
import {
  LANG_COOKIE_NAME,
  LANG_STORAGE_KEY,
  UI_TEXT,
  type Language,
} from "@/lib/i18n";
import { secureFetch, setClientCsrfToken } from "@/lib/client-security";

export interface BagItem {
  productId: number;
  slug: string;
  title: string;
  volumeMl: string;
  priceCents: number;
  imageUrl: string;
  quantity: number;
}

export interface ClientOwner {
  id: number;
  email: string;
  name: string;
  role: string;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: "success" | "error" | "info";
}

interface StoreContextValue {
  lang: Language;
  isUrdu: boolean;
  dir: "ltr" | "rtl";
  t: (typeof UI_TEXT)[Language];
  setLang: (next: Language) => void;
  toggleLang: () => void;
  bag: BagItem[];
  bagCount: number;
  bagSubtotalCents: number;
  bagOpen: boolean;
  setBagOpen: (open: boolean) => void;
  addToBag: (item: Omit<BagItem, "quantity">, qty?: number) => void;
  updateBagQty: (productId: number, qty: number) => void;
  removeFromBag: (productId: number) => void;
  clearBag: () => void;
  owner: ClientOwner | null;
  authChecked: boolean;
  setOwner: (owner: ClientOwner | null) => void;
  refreshSession: () => Promise<ClientOwner | null>;
  logoutOwner: () => Promise<void>;
  editMode: boolean;
  setEditMode: (enabled: boolean) => void;
  showToast: (text: string, tone?: "success" | "error" | "info") => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);
const BAG_STORAGE_KEY = "scents_abad_bag_v1";

export function StoreProvider({
  children,
  initialLang = "en",
}: {
  children: React.ReactNode;
  initialLang?: Language;
}) {
  const router = useRouter();
  const [lang, setLangState] = useState<Language>(initialLang);
  const [bag, setBag] = useState<BagItem[]>([]);
  const [bagHydrated, setBagHydrated] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);

  const [owner, setOwner] = useState<ClientOwner | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [editMode, setEditMode] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback(
    (text: string, tone: "success" | "error" | "info" = "success") => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  // Sync HTML attributes + cookie + localStorage whenever language changes
  useEffect(() => {
    const dir = lang === "ur" ? "rtl" : "ltr";
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
    document.cookie = `${LANG_COOKIE_NAME}=${lang}; path=/; max-age=31536000; SameSite=Lax`;
  }, [lang]);

  // Hydrate bag (and stored language if cookie wasn't present on static route)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const storedLang = window.localStorage.getItem(LANG_STORAGE_KEY);
        if (
          (storedLang === "ur" || storedLang === "en") &&
          storedLang !== initialLang
        ) {
          setLangState(storedLang);
        }
        const raw = window.localStorage.getItem(BAG_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setBag(parsed);
          }
        }
      } catch {
        // ignore invalid storage
      } finally {
        setBagHydrated(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialLang]);

  useEffect(() => {
    if (!bagHydrated) return;
    try {
      window.localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(bag));
    } catch {
      // ignore quota error
    }
  }, [bag, bagHydrated]);

  const setLang = useCallback(
    (next: Language) => {
      setLangState(next);
      showToast(UI_TEXT[next].switchedToast, "info");
    },
    [showToast]
  );

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: Language = prev === "en" ? "ur" : "en";
      showToast(UI_TEXT[next].switchedToast, "info");
      return next;
    });
  }, [showToast]);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) {
        setOwner(null);
        setClientCsrfToken(null);
        setAuthChecked(true);
        return null;
      }
      const data = await res.json();
      const nextOwner = data.authenticated ? data.owner : null;
      setClientCsrfToken(data.csrfToken || null);
      setOwner(nextOwner);
      if (!nextOwner) setEditMode(false);
      setAuthChecked(true);
      return nextOwner;
    } catch {
      setOwner(null);
      setClientCsrfToken(null);
      setAuthChecked(true);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const nextOwner = data?.authenticated ? data.owner : null;
        setClientCsrfToken(data?.csrfToken || null);
        setOwner(nextOwner);
        if (!nextOwner) setEditMode(false);
        setAuthChecked(true);
      })
      .catch(() => {
        if (!active) return;
        setClientCsrfToken(null);
        setOwner(null);
        setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Private owner keyboard shortcut (Ctrl+Shift+O / Cmd+Shift+O) — invisible to visitors
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        e.preventDefault();
        router.push("/owner");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  const logoutOwner = useCallback(async () => {
    try {
      await secureFetch("/api/auth/logout", { method: "POST" });
    } finally {
      setClientCsrfToken(null);
      setOwner(null);
      setEditMode(false);
      showToast(
        lang === "ur"
          ? "اونر اسٹوڈیو سے سائن آؤٹ کر دیا گیا۔"
          : "Signed out of Owner Studio.",
        "info"
      );
    }
  }, [showToast, lang]);

  const addToBag = useCallback(
    (item: Omit<BagItem, "quantity">, qty: number = 1) => {
      setBag((prev) => {
        const existing = prev.find((b) => b.productId === item.productId);
        if (existing) {
          return prev.map((b) =>
            b.productId === item.productId
              ? {
                  ...b,
                  ...item,
                  quantity: Math.min(50, b.quantity + qty),
                }
              : b
          );
        }
        return [...prev, { ...item, quantity: Math.min(50, Math.max(1, qty)) }];
      });
      setBagOpen(true);
      showToast(
        lang === "ur"
          ? `${item.title} آپ کے بیگ میں شامل کر دیا گیا۔`
          : `Added ${item.title} to your bag.`,
        "success"
      );
    },
    [showToast, lang]
  );

  const updateBagQty = useCallback((productId: number, qty: number) => {
    if (qty <= 0) {
      setBag((prev) => prev.filter((b) => b.productId !== productId));
      return;
    }
    setBag((prev) =>
      prev.map((b) =>
        b.productId === productId
          ? { ...b, quantity: Math.min(50, qty) }
          : b
      )
    );
  }, []);

  const removeFromBag = useCallback((productId: number) => {
    setBag((prev) => prev.filter((b) => b.productId !== productId));
  }, []);

  const clearBag = useCallback(() => {
    setBag([]);
  }, []);

  const bagCount = useMemo(
    () => bag.reduce((sum, item) => sum + item.quantity, 0),
    [bag]
  );

  const bagSubtotalCents = useMemo(
    () => bag.reduce((sum, item) => sum + item.priceCents * item.quantity, 0),
    [bag]
  );

  const isUrdu = lang === "ur";
  const dir: "ltr" | "rtl" = isUrdu ? "rtl" : "ltr";

  const value = useMemo<StoreContextValue>(
    () => ({
      lang,
      isUrdu,
      dir,
      t: UI_TEXT[lang],
      setLang,
      toggleLang,
      bag,
      bagCount,
      bagSubtotalCents,
      bagOpen,
      setBagOpen,
      addToBag,
      updateBagQty,
      removeFromBag,
      clearBag,
      owner,
      authChecked,
      setOwner,
      refreshSession,
      logoutOwner,
      editMode,
      setEditMode,
      showToast,
    }),
    [
      lang,
      isUrdu,
      dir,
      setLang,
      toggleLang,
      bag,
      bagCount,
      bagSubtotalCents,
      bagOpen,
      addToBag,
      updateBagQty,
      removeFromBag,
      clearBag,
      owner,
      authChecked,
      refreshSession,
      logoutOwner,
      editMode,
      showToast,
    ]
  );

  return (
    <StoreContext.Provider value={value}>
      {children}
      {/* Minimal Notification Stack (End-aligned in both LTR and RTL) */}
      <div
        aria-live="polite"
        className="fixed bottom-5 end-5 z-[100] flex flex-col gap-2 pointer-events-none max-w-sm"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 text-xs border animate-fade-up ${
              toast.tone === "error"
                ? "bg-[#7F2B28] text-white border-[#7F2B28]"
                : "bg-[#141413] text-[#F7F6F2] border-[#2E2D2A]"
            }`}
          >
            {toast.tone === "error" ? (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-white/90" />
            ) : (
              <Check className="h-3.5 w-3.5 shrink-0 text-[#C6B39A]" />
            )}
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((t) => t.id !== toast.id))
              }
              className="opacity-60 hover:opacity-100 transition-opacity"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useStore must be used inside StoreProvider");
  }
  return ctx;
}
