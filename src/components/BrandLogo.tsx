import { cn } from "@/lib/utils";
import { HOUSE_EMBLEM, HOUSE_LOCKUP, HOUSE_NAME, isHouseLogo } from "@/lib/brand";

interface BrandLogoProps {
  brandName?: string;
  logoUrl?: string | null;
  subtext?: string;
  variant?: "light" | "dark" | "compact";
  size?: "sm" | "md" | "lg";
  showSubtext?: boolean;
  showMark?: boolean;
  responsiveMark?: boolean;
  /** The full curved signature for places with sufficient vertical space. */
  seal?: boolean;
  className?: string;
}

export function BrandLogoMark({ brandName = HOUSE_NAME, logoUrl, variant = "light", className }: {
  brandName?: string; logoUrl?: string | null; variant?: "light" | "dark"; className?: string;
}) {
  const official = isHouseLogo(logoUrl);
  return (
    // Only the built-in silver artwork receives a dark-ink treatment on paper.
    // Owner-supplied artwork is always shown unmodified and without cropping.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={official ? HOUSE_EMBLEM : logoUrl!} width={222} height={214}
      alt={`${brandName} emblem`} draggable={false}
      className={cn("house-mark block shrink-0 object-contain", official && variant === "light" && "house-mark-ink", className || "h-12 w-12")} />
  );
}

export function BrandLogo({ brandName = HOUSE_NAME, logoUrl, subtext = "PERFUMES", variant = "light", size = "md", showSubtext = true, showMark = true, responsiveMark = false, seal = false, className }: BrandLogoProps) {
  const dark = variant === "dark";
  const official = isHouseLogo(logoUrl);
  if (seal && official && brandName === HOUSE_NAME) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={HOUSE_LOCKUP} alt={HOUSE_NAME} width={226} height={271} draggable={false}
        className={cn("block h-[115px] w-auto object-contain", !dark && "house-mark-ink", className)} />
    );
  }

  return (
    <span dir="ltr" className={cn("house-signature inline-flex min-w-0 items-center select-none", size === "sm" ? "gap-2" : "gap-2.5 sm:gap-3", dark ? "text-[#eeeee8]" : "text-[#232724]", className)}>
      {(showMark || logoUrl) && <BrandLogoMark logoUrl={logoUrl} brandName={brandName} variant={dark ? "dark" : "light"}
        className={cn(size === "sm" ? "h-9 w-9" : size === "lg" ? "h-11 w-11 sm:h-16 sm:w-16" : "h-9 w-9 sm:h-[49px] sm:w-[50px]", responsiveMark && "max-sm:h-8 max-sm:w-8")} />}
      <span className="flex min-w-0 flex-col gap-[7px] items-center leading-none">
        <span dir="auto" className={cn("house-name whitespace-nowrap font-medium", size === "sm" ? "text-xl" : size === "lg" ? "text-[23px] sm:text-[32px]" : "text-[21px] sm:text-[28px]", responsiveMark && "max-sm:text-[19px]")}>
          {brandName}
        </span>
        {showSubtext && variant !== "compact" && subtext && <span dir="auto" className={cn("house-caption flex items-center justify-center gap-[9px] whitespace-nowrap", dark ? "text-[#bcbdb3]" : "text-[#656b63]")}>{subtext}</span>}
      </span>
    </span>
  );
}
