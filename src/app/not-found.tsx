"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandLogoMark } from "@/components/BrandLogo";
import { LanguageToggleButton } from "@/components/LanguageToggleButton";
import { useStore } from "@/components/StoreProvider";

export default function NotFound() {
  const { t } = useStore();
  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#141413] flex flex-col">
      <div className="bg-[#1B2420] text-[#ECEAE4] border-b border-[#29342F] px-4 sm:px-6 lg:px-12 min-h-[42px] py-1.5 flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#ECEAE4]/90 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />{" "}
          {t.notFound.returnHome}
        </Link>
        <LanguageToggleButton variant="dark-bar" />
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E6E3DC] p-10 sm:p-12 text-center space-y-5">
          <div className="flex justify-center">
            <BrandLogoMark className="h-11 w-11" />
          </div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#827F79]">
            {t.notFound.code}
          </p>
          <h1 className="font-display text-4xl font-light text-[#141413]">
            {t.notFound.heading}
          </h1>
          <p className="text-xs text-[#6B6862] leading-relaxed font-light">
            {t.notFound.body}
          </p>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#141413] text-white text-xs uppercase tracking-[0.16em] font-medium hover:bg-[#2E2D2A] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />{" "}
              {t.notFound.returnHome}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
