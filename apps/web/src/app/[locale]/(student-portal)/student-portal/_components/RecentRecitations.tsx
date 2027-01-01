"use client";

import { RecitationQuality } from "@halaqat/types";
import { BookOpen, AlertCircle } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";

import { QUALITY_LABEL_KEY, QUALITY_LOOK, qualityLook } from "@/components/recitations/recitation-quality";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/utils";

interface Recitation {
  date: string;
  surah: string;
  quality: string;
  mistakesCount: number;
  type: string;
}

interface RecentRecitationsProps {
  recitations: Recitation[];
}

export function RecentRecitations({ recitations }: RecentRecitationsProps) {
  const t = useTranslations("StudentPortal");
  const ta = useTranslations("StudentAction");
  const locale = useLocale();

  // The grade's word and look; a page to read again gets a kind word, never a verdict (docs/DESIGN.md)
  const gradeOf = (quality: string) => {
    const look = qualityLook(quality) ?? QUALITY_LOOK[RecitationQuality.ACCEPTABLE];
    const label =
      quality === RecitationQuality.POOR
        ? t("toRepeat")
        : ta(QUALITY_LABEL_KEY[(qualityLook(quality) ? quality : RecitationQuality.ACCEPTABLE) as RecitationQuality]);
    return { label, color: look.tint };
  };

  if (!recitations || recitations.length === 0) {
    return (
      <EmptyState icon={BookOpen} title={t("noRecentRecitations")} className="rounded-3xl" />
    );
  }

  return (
    <Card className="shadow-sm rounded-3xl border-muted/60 overflow-hidden">
      <CardHeader className="pb-4 bg-muted/20">
        <CardTitle className="text-lg flex items-center gap-2">
          <div className="bg-primary/10 p-2 rounded-xl text-primary">
            <BookOpen className="h-5 w-5 text-primary" />
          </div>
          {t("recitationHistory")}
        </CardTitle>
        <CardDescription className="text-xs font-medium">
          {t("latestEvaluations")}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 pt-4">
        {recitations.map((recitation, index) => {
          const qMap = gradeOf(recitation.quality);
          const dateStr = recitation.date 
            ? formatDate(locale, recitation.date, { month: "short", day: "numeric" })
            : t("unknown");
            
          return (
            <div key={index} className="flex items-center justify-between rounded-2xl border bg-card p-4 transition-all hover:shadow-md hover:border-primary/20 group">
              <div className="grid gap-1.5">
                <p className="font-bold text-sm group-hover:text-primary transition-colors pe-1 border-e-2 border-primary/40">{t("surahName", { surah: recitation.surah })}</p>
                <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                  <span className="bg-muted px-2 py-0.5 rounded-md">{dateStr}</span>
                  {recitation.mistakesCount > 0 && (
                    <span className="flex items-center gap-1 text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                      <AlertCircle className="h-3 w-3" />
                      {t("mistakesCount", { count: recitation.mistakesCount })}
                    </span>
                  )}
                  {recitation.mistakesCount === 0 && (
                    <span className="text-success bg-success/10 px-2 py-0.5 rounded-md">{t("noMistakes")}</span>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <Badge variant="outline" className={`${qMap.color} font-bold px-3 py-1 shadow-sm`}>
                  {qMap.label}
                </Badge>
                <span className="text-[10px] font-semibold text-muted-foreground/80 lowercase tracking-wider bg-muted/50 rounded-md px-2 py-0.5">
                  {recitation.type === "NEW_LESSON" ? t("newLesson") : t("review")}
                </span>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
