"use client";

import React from "react";
import { Globe } from "lucide-react";
import { useStore } from "./StoreProvider";
import { cn } from "@/lib/utils";

interface LanguageToggleButtonProps {
  variant?: "dark-bar" | "light-bar";
  className?: string;
}

export function LanguageToggleButton({
  variant = "dark-bar",
  className,
}: LanguageToggleButtonProps) {
  const { isUrdu, t, toggleLang } = useStore();

  return (
    <button
      type="button"
      onClick={toggleLang}
      title={t.translateBtnTitle}
      aria-label={t.translateBtnTitle}
      dir={isUrdu ? "ltr" : "rtl"}
      className={cn(
        "group inline-flex items-center justify-center gap-1.5 min-h-[30px] sm:min-h-[32px] px-2.5 sm:px-3.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none",
        variant === "dark-bar"
          ? "bg-[#F7F6F2] text-[#141413] border-[#F7F6F2] hover:bg-transparent hover:text-[#F7F6F2] hover:border-[#C6B39A]"
          : "bg-[#141413] text-[#F7F6F2] border-[#141413] hover:bg-[#2E2D2A]",
        className
      )}
    >
      <Globe
        className={cn(
          "h-3.5 w-3.5 shrink-0 stroke-[1.6] transition-colors",
          variant === "dark-bar"
            ? "text-[#8C7355] group-hover:text-[#C6B39A]"
            : "text-[#C6B39A]"
        )}
      />
      {isUrdu ? (
        <span className="text-[11px] sm:text-[11.5px] uppercase tracking-[0.12em] font-medium leading-none">
          {t.translateBtn}
        </span>
      ) : (
        <span className="font-urdu-btn inline-block text-[11.5px] sm:text-[12.5px] font-medium leading-[1.6] pt-[1px] pb-[1px]">
          {t.translateBtn}
        </span>
      )}
    </button>
  );
}
