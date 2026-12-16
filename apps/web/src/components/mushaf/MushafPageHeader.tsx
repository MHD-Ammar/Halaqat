"use client";

/**
 * MushafPageHeader Component
 *
 * Slim bar displaying Mushaf metadata like Surah name, Juz, and Page number.
 */

import { useLocale, useTranslations } from "next-intl";
import React from "react";

import { cn, surahTitle } from "@/lib/utils";

interface MushafPageHeaderProps {
  surahName: string;
  surahEnglishName: string;
  pageNumber: number;
  juzNumber: number;
  className?: string;
}

export const MushafPageHeader: React.FC<MushafPageHeaderProps> = ({
  surahName,
  surahEnglishName,
  pageNumber,
  juzNumber,
  className,
}) => {
  const locale = useLocale();
  const tCommon = useTranslations("Common");
  return (
    <div
      className={cn(
        "flex w-full items-center justify-between border-b border-primary/10 bg-muted/30 px-6 py-2 text-sm text-muted-foreground",
        className
      )}
    >
      {/* Left: Surah Info */}
      <div className="flex items-center gap-2">
        <span className="font-['Uthmanic'] text-lg text-primary">{surahTitle(surahName)}</span>
        {/* The English name is only extra help on the English screen */}
        {locale !== "ar" && <span className="hidden opacity-60 sm:inline">({surahEnglishName})</span>}
      </div>

      {/* Center: Page Number */}
      <div className="flex items-center gap-1 font-medium">
        <span>{tCommon("page")}</span>
        <span className="text-foreground">{pageNumber}</span>
      </div>

      {/* Right: Juz Info */}
      <div className="flex items-center gap-1">
        <span>{tCommon("juz")}</span>
        <span className="font-bold text-foreground">{juzNumber}</span>
      </div>
    </div>
  );
};
