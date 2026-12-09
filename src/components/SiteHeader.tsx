"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, Pencil, Search, ShoppingBag, UserRound, X } from "lucide-react";
import type { StoreSettings } from "@/db/schema";
import { BrandLogo } from "./BrandLogo";
import { LanguageToggleButton } from "./LanguageToggleButton";
import { useStore } from "./StoreProvider";
import { localizeSettings } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface SiteHeaderProps {
  settings: StoreSettings;
  onSelectCategory?: (category: string) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onEditBrand?: () => void;
}

const DEFAULT_EN_ANNOUNCEMENT =
  "Complimentary shipping & sample vial on orders over Rs 10,000";

export function SiteHeader({
  settings: rawSettings,
  onSelectCategory,
  searchQuery = "",
  onSearchChange,
  onEditBrand,
}: SiteHeaderProps) {
  const {
    lang,
    isUrdu,
    t,
    bagCount,
    setBagOpen,
    owner,
    editMode,
    setEditMode,
  } = useStore();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const settings = localizeSettings(rawSettings, lang);
  const isDefaultAnnouncement =
    rawSettings.announcementText === DEFAULT_EN_ANNOUNCEMENT;

  const handleNavClick = (category: string) => {
    setMobileMenuOpen(false);
    if (onSelectCategory) {
      onSelectCategory(category);
      const el = document.getElementById("collection");
      if (el) el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-white">
      {/* Dedicated Top Utility & Language Bar — Fits Mobile, Tablet & Desktop */}
      <div className="bg-[#202b25] text-[#ECEAE4] border-b border-[#2c362f]">
        <div className="max-w-[1512px] mx-auto px-4 sm:px-6 lg:px-12 min-h-[38px] py-0.5 grid grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[1fr_auto_1fr] items-center gap-3">
          {/* Desktop Start Utility Links */}
          <div
            className={cn(
              "hidden lg:flex items-center gap-5 text-[#C9C5BC]",
              isUrdu ? "text-xs" : "text-[10.5px] uppercase tracking-[0.14em]"
            )}
          >
            <Link
              href="/track"
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              {t.nav.trackOrder}
            </Link>
            <span className="text-[#4E5A54]">·</span>
            <Link
              href="/contact"
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              {t.nav.concierge}
            </Link>
          </div>

          {/* Announcement Message (Start on Mobile/Tablet, Centered on Desktop) */}
          <div className="min-w-0 flex items-center gap-2 lg:justify-center">
            {settings.announcementText ? (
              <>
                {isDefaultAnnouncement ? (
                  <>
                    <p
                      className={cn(
                        "sm:hidden truncate text-[#ECEAE4]/90",
                        isUrdu
                          ? "text-xs"
                          : "text-[10.5px] uppercase tracking-[0.12em]"
                      )}
                    >
                      {t.nav.mobileShippingDefault}
                    </p>
                    <p
                      className={cn(
                        "hidden sm:block truncate text-[#ECEAE4]/95",
                        isUrdu
                          ? "text-xs"
                          : "text-[10.5px] uppercase tracking-[0.14em]"
                      )}
                    >
                      {settings.announcementText}
                    </p>
                  </>
                ) : (
                  <p
                    className={cn(
                      "truncate text-[#ECEAE4]/95",
                      isUrdu
                        ? "text-xs"
                        : "text-[10.5px] uppercase tracking-[0.14em]"
                    )}
                  >
                    {settings.announcementText}
                  </p>
                )}
              </>
            ) : (
              <span
                className={cn(
                  "truncate text-[#C9C5BC]",
                  isUrdu
                    ? "text-xs"
                    : "text-[10.5px] uppercase tracking-[0.14em]"
                )}
              >
                {settings.brandTagline}
              </span>
            )}

            {owner && editMode && onEditBrand && (
              <button
                type="button"
                onClick={onEditBrand}
                className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 bg-white text-[#141413] text-[9px] uppercase tracking-[0.12em] font-medium hover:bg-[#E6E3DC] transition-colors shrink-0"
              >
                <Pencil className="h-2.5 w-2.5" /> {t.home.edit}
              </button>
            )}
          </div>

          {/* Single Site-Wide Urdu / English Toggle Button */}
          <div className="justify-self-end flex items-center">
            <LanguageToggleButton variant="dark-bar" />
          </div>
        </div>
      </div>

      {/* Main Symmetric 3-Column Brand & Navigation Bar */}
      <div className="bg-[#FCFBF8] border-b border-[#E3E3DA]">
        <div className="max-w-[1512px] mx-auto px-4 sm:px-6 lg:px-12 h-[70px] sm:h-[84px] grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4">
          {/* Column 1: Start Controls (Mobile/Tablet Menu + Search | Desktop Nav) */}
          <div className="justify-self-start flex items-center gap-2 sm:gap-4 min-w-0 lg:col-start-2 lg:row-start-1 lg:justify-self-center">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-1.5 -ms-1.5 text-[#141413] hover:opacity-60 transition-opacity"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5 stroke-[1.5]" />
              ) : (
                <Menu className="h-5 w-5 stroke-[1.5]" />
              )}
            </button>

            {onSearchChange && (
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                className={cn(
                  "lg:hidden text-[#141413] hover:text-[#8C7355] transition-colors p-1.5",
                  searchOpen && "text-[#8C7355]"
                )}
                aria-label="Search fragrances"
              >
                <Search className="h-[17px] w-[17px] stroke-[1.5]" />
              </button>
            )}

            <nav
              aria-label="Primary"
              className={cn(
                "masthead-nav hidden lg:flex items-center gap-6 xl:gap-8 font-normal text-[#141413]",
                isUrdu
                  ? "text-[13.5px]"
                  : "text-[11px] uppercase tracking-[0.14em]"
              )}
            >
              {onSelectCategory ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleNavClick("all")}
                    className="whitespace-nowrap hover:text-[#8C7355] transition-colors"
                  >
                    {t.nav.collection}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick("eau-de-parfum")}
                    className="whitespace-nowrap hover:text-[#8C7355] transition-colors"
                  >
                    {t.nav.parfum}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick("attar-oils")}
                    className="whitespace-nowrap hover:text-[#8C7355] transition-colors"
                  >
                    {t.nav.oils}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick("home-incense")}
                    className="whitespace-nowrap hover:text-[#8C7355] transition-colors"
                  >
                    {t.nav.home}
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/#collection"
                    className="whitespace-nowrap hover:text-[#8C7355] transition-colors"
                  >
                    {t.nav.collection}
                  </Link>
                </>
              )}
              <a
                href={onSelectCategory ? "#materials" : "/#materials"}
                className="whitespace-nowrap hover:text-[#8C7355] transition-colors"
              >
                {t.nav.atelier}
              </a>
            </nav>
          </div>

          {/* Column 2: Mathematically Centered Brand Mark */}
          <div className="justify-self-center flex items-center shrink-0 lg:col-start-1 lg:row-start-1 lg:justify-self-start">
            <Link
              href="/"
              className="focus-visible:outline-offset-4 hover:opacity-80 transition-opacity"
              aria-label={`${settings.brandName} Home`}
            >
              <BrandLogo
                brandName={settings.brandName}
                logoUrl={settings.logoUrl}
                subtext={settings.logoSubtext}
                size="md"
                responsiveMark
              />
            </Link>
            {owner && editMode && onEditBrand && (
              <button
                type="button"
                onClick={onEditBrand}
                title="Change brand name or upload custom logo"
                className="ms-2 inline-flex items-center gap-1 px-2 py-1 bg-[#141413] text-white text-[9px] uppercase tracking-[0.12em] font-medium hover:bg-[#2E2D2A] transition-colors"
              >
                <Pencil className="h-2.5 w-2.5" /> Logo
              </button>
            )}
          </div>

          {/* Column 3: Account & Shopping Bag */}
          <div className="justify-self-end flex items-center gap-3 sm:gap-5 min-w-0">
            <Link
              href="/account"
              aria-label={isUrdu ? "اکاؤنٹ" : "Customer account"}
              title={isUrdu ? "اکاؤنٹ" : "Account"}
              className="inline-flex items-center gap-1.5 text-[#141413] hover:text-[#8C7355] transition-colors"
            >
              <UserRound className="h-[18px] w-[18px] stroke-[1.45]" />
              <span className="hidden xl:inline text-[10.5px] uppercase tracking-[0.14em]">{isUrdu ? "اکاؤنٹ" : "Account"}</span>
            </Link>

            {onSearchChange && (
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                className={cn(
                  "hidden lg:inline-flex items-center gap-2 text-[#141413] hover:text-[#8C7355] transition-colors p-1",
                  searchOpen && "text-[#8C7355]"
                )}
                aria-label="Search fragrances"
              >
                <Search className="h-[17px] w-[17px] stroke-[1.5]" />
                <span className="hidden xl:inline text-[10.5px] uppercase tracking-[0.14em]">{isUrdu ? "تلاش" : "Search"}</span>
              </button>
            )}

            {owner && (
              <div className="hidden sm:flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => setEditMode(!editMode)}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1 border transition-colors whitespace-nowrap",
                    isUrdu
                      ? "text-xs"
                      : "text-[10.5px] uppercase tracking-[0.14em]",
                    editMode
                      ? "bg-[#141413] text-white border-[#141413]"
                      : "text-[#141413] border-[#D6D2C8] hover:border-[#141413]"
                  )}
                >
                  <Pencil className="h-2.5 w-2.5" />
                  {editMode ? t.nav.editing : t.nav.editSite}
                </button>
                <Link
                  href="/owner"
                  className={cn(
                    "hidden md:inline-block text-[#141413] hover:text-[#8C7355] transition-colors whitespace-nowrap",
                    isUrdu ? "text-xs" : "text-[11px] uppercase tracking-[0.14em]"
                  )}
                >
                  {t.nav.admin}
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setBagOpen(true)}
              className={cn(
                "inline-flex items-center gap-1.5 text-[#141413] hover:text-[#8C7355] transition-colors whitespace-nowrap py-1 lg:ps-5 lg:border-s lg:border-[#D4D5CA]",
                isUrdu ? "text-xs" : "text-[11px] uppercase tracking-[0.14em]"
              )}
              aria-label={`Shopping bag with ${bagCount} items`}
            >
              <ShoppingBag className="h-[17px] w-[17px] stroke-[1.5]" />
              <span className="hidden sm:inline">{t.nav.bag}</span>
              <span className="tabular-nums text-[11px]">({bagCount})</span>
            </button>
          </div>
        </div>

        {/* Minimal Search Bar */}
        {searchOpen && onSearchChange && (
          <div className="border-t border-[#E6E3DC] bg-[#F7F6F2] px-4 sm:px-6 lg:px-12 py-3.5">
            <div className="max-w-xl mx-auto flex items-center gap-3">
              <Search className="h-4 w-4 text-[#827F79] shrink-0 stroke-[1.5]" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  const el = document.getElementById("collection");
                  if (el && e.target.value.length === 1) {
                    el.scrollIntoView({ behavior: "smooth" });
                  }
                }}
                placeholder={t.nav.searchPlaceholder}
                className="flex-1 bg-transparent text-sm text-[#141413] placeholder:text-[#827F79] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  className="text-[11px] text-[#5A5854] hover:text-[#141413]"
                >
                  {t.nav.clear}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="p-1 text-[#5A5854] hover:text-[#141413]"
                aria-label="Close search"
              >
                <X className="h-4 w-4 stroke-[1.5]" />
              </button>
            </div>
          </div>
        )}

        {/* Mobile & Tablet Navigation Drawer (<1024px) */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#E6E3DC] bg-white px-6 py-6">
            <nav
              className={cn(
                "flex flex-col gap-1 text-[#141413] max-w-xl mx-auto",
                isUrdu ? "text-sm" : "text-xs uppercase tracking-[0.16em]"
              )}
            >
              {onSelectCategory ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleNavClick("all")}
                    className="text-start py-3 border-b border-[#F0EEE9]"
                  >
                    {t.nav.allCollection}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick("eau-de-parfum")}
                    className="text-start py-3 border-b border-[#F0EEE9]"
                  >
                    {t.nav.eauDeParfum}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick("attar-oils")}
                    className="text-start py-3 border-b border-[#F0EEE9]"
                  >
                    {t.nav.perfumeOils}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick("home-incense")}
                    className="text-start py-3 border-b border-[#F0EEE9]"
                  >
                    {t.nav.home}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick("discovery-sets")}
                    className="text-start py-3 border-b border-[#F0EEE9]"
                  >
                    {t.nav.sets}
                  </button>
                </>
              ) : (
                <Link
                  href="/#collection"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-3 border-b border-[#F0EEE9]"
                >
                  {t.nav.collection}
                </Link>
              )}
              <a
                href={onSelectCategory ? "#materials" : "/#materials"}
                onClick={() => setMobileMenuOpen(false)}
                className="py-3 border-b border-[#F0EEE9]"
              >
                {t.nav.atelier}
              </a>
              <Link
                href="/track"
                onClick={() => setMobileMenuOpen(false)}
                className="py-3 border-b border-[#F0EEE9]"
              >
                {t.nav.trackOrder}
              </Link>
              <Link
                href="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "py-3",
                  owner && "border-b border-[#F0EEE9]"
                )}
              >
                {t.nav.concierge}
              </Link>
              {owner && (
                <>
                  <Link
                    href="/owner"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-3 text-[#5A5854]"
                  >
                    {t.nav.admin}
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setEditMode(!editMode);
                      setMobileMenuOpen(false);
                    }}
                    className="mt-2 py-3 px-4 bg-[#141413] text-white text-center text-xs font-medium"
                  >
                    {editMode ? t.nav.exitEditMode : t.nav.editLiveSite}
                  </button>
                </>
              )}
            </nav>
          </div>
        )}
      </div>
    </header>
  );
}
