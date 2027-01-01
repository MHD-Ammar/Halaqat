"use client";

/**
 * RecitationItem Component
 *
 * Ticket-style display of a page recitation record.
 * Shows page number with corresponding Surah name.
 */

import { RecitationQuality } from "@halaqat/types";
import { BookOpen } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";

import { QUALITY_LABEL_KEY, qualityLook } from "@/components/recitations/recitation-quality";
import { Badge } from "@/components/ui/badge";
import { formatDate, localizedText } from "@/lib/utils";

interface RecitationItemProps {
  pageNumber: number;
  surahName?: string;
  surahNameArabic?: string;
  quality: string;
  type: string;
  createdAt: string;
}


export function RecitationItem({
  pageNumber,
  surahName,
  surahNameArabic,
  quality,
  type,
  createdAt,
}: RecitationItemProps) {
  const tStudentAction = useTranslations("StudentAction");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  
  const look = qualityLook(quality);
  const label = look ? tStudentAction(QUALITY_LABEL_KEY[quality as RecitationQuality]) : quality;
  const className = look?.tint ?? "bg-muted text-muted-foreground";

  const date = formatDate(locale, createdAt, { month: "short", day: "numeric" });

  const surahLabel = localizedText(locale, surahName, surahNameArabic);

  const typeLabel =
    type === "NEW" || type === "NEW_LESSON"
      ? tStudentAction("newLesson")
      : tStudentAction("review");

  return (
    <div className="flex items-center justify-between p-3 bg-card rounded-lg border">
      <div className="flex items-start gap-3">
        {/* Page Number Badge */}
        <div className="flex items-center justify-center w-12 h-12 rounded-lg bg-primary/10 text-primary font-semibold text-lg">
          {pageNumber}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            {surahLabel && (
              <>
                <BookOpen className="h-4 w-4 text-muted-foreground shrink-0" />
                <span className="font-medium truncate">{surahLabel}</span>
                {/* On the English screen the Arabic name is shown beside it */}
                {locale !== "ar" && surahName && surahNameArabic && (
                  <span className="text-muted-foreground text-sm" dir="rtl">
                    {surahNameArabic}
                  </span>
                )}
              </>
            )}
            {!surahLabel && (
              <span className="font-medium">{tCommon("page")} {pageNumber}</span>
            )}
          </div>
          <div className="text-sm text-muted-foreground">
            {typeLabel} • {date}
          </div>
        </div>
      </div>

      <Badge variant="outline" className={className}>
        {label}
      </Badge>
    </div>
  );
}
