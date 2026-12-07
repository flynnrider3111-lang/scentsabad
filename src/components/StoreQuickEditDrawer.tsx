"use client";

import React, { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import type { StoreSettings } from "@/db/schema";
import { secureFetch } from "@/lib/client-security";
import { ImageUploaderField } from "./ImageUploaderField";
import { BrandLogo } from "./BrandLogo";
import { HOUSE_LOGO, isHouseLogo } from "@/lib/brand";
import { useStore } from "./StoreProvider";

export type QuickEditSection = "brand" | "hero";

interface StoreQuickEditDrawerProps {
  open: boolean;
  section: QuickEditSection;
  settings: StoreSettings;
  onClose: () => void;
  onSaved: (next: StoreSettings) => void;
}

export function StoreQuickEditDrawer(props: StoreQuickEditDrawerProps) {
  if (!props.open) return null;
  return (
    <StoreQuickEditDrawerInner
      key={`${props.section}-${String(props.settings.updatedAt)}`}
      {...props}
    />
  );
}

function StoreQuickEditDrawerInner({
  section,
  settings,
  onClose,
  onSaved,
}: StoreQuickEditDrawerProps) {
  const { showToast } = useStore();
  const [active, setActive] = useState<QuickEditSection>(section);
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await secureFetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName: form.brandName,
          brandTagline: form.brandTagline,
          showTempBadge: form.showTempBadge,
          logoUrl: form.logoUrl,
          logoSubtext: form.logoSubtext,
          announcementText: form.announcementText,
          heroEyebrow: form.heroEyebrow,
          heroHeadline: form.heroHeadline,
          heroSubheadline: form.heroSubheadline,
          heroCtaText: form.heroCtaText,
          heroSecondaryCtaText: form.heroSecondaryCtaText,
          heroImageUrl: form.heroImageUrl,
          storyEyebrow: form.storyEyebrow,
          storyHeadline: form.storyHeadline,
          storyBody: form.storyBody,
          storyImageUrl: form.storyImageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update storefront settings.");
        return;
      }
      onSaved(data.settings);
      showToast("Storefront updated.", "success");
      onClose();
    } catch {
      setError("Network error while saving storefront.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex justify-end">
      <div
        className="fixed inset-0 bg-[#141413]/45 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside className="relative z-10 w-full max-w-xl bg-[#F7F6F2] border-s border-[#E6E3DC] drawer-shadow flex flex-col h-full animate-drawer-in">
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-[#E6E3DC]">
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#827F79]">
              Storefront Editor
            </p>
            <h2 className="font-display text-2xl font-normal text-[#141413]">
              Brand, Hero &amp; Story
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#5A5854] hover:text-[#141413]"
            aria-label="Close"
          >
            <X className="h-5 w-5 stroke-[1.5]" />
          </button>
        </div>

        <div className="flex border-b border-[#E6E3DC] bg-white px-6 gap-6">
          {(
            [
              { id: "brand", label: "Brand & Logo" },
              { id: "hero", label: "Hero" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActive(t.id)}
              className={`py-3 text-[11px] uppercase tracking-[0.12em] font-medium border-b-2 transition-colors ${
                active === t.id
                  ? "border-[#141413] text-[#141413]"
                  : "border-transparent text-[#827F79] hover:text-[#141413]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form
          id="quick-settings-form"
          onSubmit={handleSave}
          className="flex-1 overflow-y-auto px-6 py-6 space-y-5"
        >
          {error && (
            <div className="bg-[#7F2B28]/5 border border-[#7F2B28]/35 text-[#7F2B28] px-4 py-3 text-xs">
              {error}
            </div>
          )}

          {active === "brand" && (
            <>
              <div className="p-6 border border-[#E6E3DC] bg-white flex items-center justify-center">
                <BrandLogo
                  brandName={form.brandName}
                  logoUrl={form.logoUrl}
                  subtext={form.logoSubtext}
                  size="lg"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                  Store Name
                </label>
                <input
                  type="text"
                  required
                  value={form.brandName}
                  onChange={(e) =>
                    setForm({ ...form, brandName: e.target.value })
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
                  value={form.logoSubtext}
                  onChange={(e) =>
                    setForm({ ...form, logoSubtext: e.target.value })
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
                  value={form.announcementText}
                  onChange={(e) =>
                    setForm({ ...form, announcementText: e.target.value })
                  }
                  className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                />
              </div>

              <ImageUploaderField
                label="House logo"
                helperText="Upload a new logo or clear your upload to restore the SCENTSABAD signature."
                value={form.logoUrl || HOUSE_LOGO}
                onChange={(url) => setForm({ ...form, logoUrl: url })}
                allowClear={!isHouseLogo(form.logoUrl)}
                onClear={() => setForm({ ...form, logoUrl: HOUSE_LOGO })}
                aspectClass="aspect-square max-h-32"
                previewFit="contain"
              />
            </>
          )}

          {active === "hero" && (
            <>
              <ImageUploaderField
                label="Hero Photograph"
                value={form.heroImageUrl}
                onChange={(url) => setForm({ ...form, heroImageUrl: url })}
                aspectClass="aspect-video max-h-40"
              />
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                  Eyebrow Label
                </label>
                <input
                  type="text"
                  value={form.heroEyebrow}
                  onChange={(e) =>
                    setForm({ ...form, heroEyebrow: e.target.value })
                  }
                  className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-xs uppercase tracking-[0.12em] focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                  Hero Headline
                </label>
                <textarea
                  rows={2}
                  required
                  value={form.heroHeadline}
                  onChange={(e) =>
                    setForm({ ...form, heroHeadline: e.target.value })
                  }
                  className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 font-display text-xl focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                  Hero Subheadline
                </label>
                <textarea
                  rows={3}
                  value={form.heroSubheadline}
                  onChange={(e) =>
                    setForm({ ...form, heroSubheadline: e.target.value })
                  }
                  className="w-full bg-white border border-[#DCD8CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Primary Button
                  </label>
                  <input
                    type="text"
                    value={form.heroCtaText}
                    onChange={(e) =>
                      setForm({ ...form, heroCtaText: e.target.value })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] font-medium mb-1.5">
                    Secondary Link
                  </label>
                  <input
                    type="text"
                    value={form.heroSecondaryCtaText}
                    onChange={(e) =>
                      setForm({ ...form, heroSecondaryCtaText: e.target.value })
                    }
                    className="w-full bg-white border border-[#DCD8CE] px-3 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>
            </>
          )}


        </form>

        <div className="px-6 py-4 bg-white border-t border-[#E6E3DC] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 border border-[#DCD8CE] text-[11px] uppercase tracking-[0.14em] hover:border-[#141413]"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="quick-settings-form"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#141413] text-white text-[11px] uppercase tracking-[0.14em] font-medium hover:bg-[#2E2D2A] disabled:opacity-50"
          >
            {saving ? (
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
      </aside>
    </div>
  );
}
