"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Pencil } from "lucide-react";
import type { Product, StoreSettings } from "@/db/schema";
import { localizeProduct } from "@/lib/i18n";
import { useStore } from "./StoreProvider";

interface HouseCampaignProps {
  settings: StoreSettings;
  feature?: Product;
  onShop: () => void;
  onEdit: () => void;
}

/** The photograph is re-composed for each format, never mirrored: the logo
 * printed on the bottle must read the same way in the English and Urdu shops. */
export function HouseCampaign({ settings, feature, onShop, onEdit }: HouseCampaignProps) {
  const { owner, editMode, isUrdu, lang, t } = useStore();
  const isHouseCampaign = settings.heroImageUrl === "/images/scentsabad-campaign.jpg";
  const featured = isHouseCampaign && feature?.isPublished ? localizeProduct(feature, lang) : null;
  const lines = settings.heroHeadline.split("\n").filter(Boolean);

  return (
    <section aria-labelledby="campaign-title" className={`house-campaign${isHouseCampaign ? " is-house-edition" : " is-custom-edition"}`}>
      <picture className="campaign-photograph" key={settings.heroImageUrl}>
        {isHouseCampaign && <source media="(max-width: 640px)" srcSet="/images/scentsabad-campaign-portrait.jpg" />}
        <img src={isHouseCampaign && isUrdu ? "/images/scentsabad-campaign-rtl.jpg" : settings.heroImageUrl}
          alt={isHouseCampaign ? (isUrdu ? "بارش میں پتھر پر SCENTSABAD کی سلور مہر والی خوشبو" : "The SCENTSABAD silver signature on a frosted perfume bottle, photographed in rain on slate") : settings.brandName}
          width={2520} height={980} loading="eager" fetchPriority="high" />
      </picture>
      <div className="campaign-shade" aria-hidden="true" />
      <div className="campaign-inner">
        <div className="campaign-copy">
          <p className="campaign-kicker"><span aria-hidden="true" />{settings.heroEyebrow}{settings.heroEyebrow && <i aria-hidden="true">/</i>}{isUrdu ? "خاص انتخاب" : "The signature edit"}</p>
          <h1 id="campaign-title" className="font-display campaign-title">
            {lines.map((line, index) => <span key={index} className={index === lines.length - 1 && index > 0 ? "campaign-italic" : undefined}>{line}</span>)}
          </h1>
          {settings.heroSubheadline && <p className="campaign-deck">{settings.heroSubheadline}</p>}
          <div className="campaign-actions">
            <button type="button" className="campaign-shop" onClick={onShop}>{settings.heroCtaText}<ArrowRight aria-hidden="true" size={16} strokeWidth={1.35} className="rtl:rotate-180" /></button>
            {settings.heroSecondaryCtaText && <a href="#materials" className="campaign-craft">{settings.heroSecondaryCtaText}<ArrowUpRight aria-hidden="true" size={14} strokeWidth={1.45} className="rtl:-rotate-90" /></a>}
          </div>
        </div>
        {featured && <Link href={`/product/${featured.slug}`} className="campaign-credit" aria-label={`${isUrdu ? "خوشبو دریافت کریں" : "Discover"} ${featured.title}`}>
          <span className="credit-rule" aria-hidden="true" /><span className="credit-type">{isUrdu ? "نمایاں خوشبو" : "In focus"}</span>
          <span className="credit-title">{featured.title}</span><ArrowUpRight size={12} strokeWidth={1.4} aria-hidden="true" className="rtl:-rotate-90" />
        </Link>}
      </div>
      {owner && editMode && <button type="button" onClick={onEdit} className="absolute top-3 end-4 z-10 inline-flex items-center gap-2 bg-white px-4 py-2 text-[11px] text-ink"><Pencil size={12}/>{t.home.editHero}</button>}
    </section>
  );
}
