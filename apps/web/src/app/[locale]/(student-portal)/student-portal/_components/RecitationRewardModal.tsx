"use client";

/** The window that tells the student the teacher recorded their recitation: how it went and the points it brought */

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";

import { CelebrationDialog } from "@/components/gamification/celebration-dialog";

interface RecitationRewardModalProps {
  xpAwarded: number;
  quality: string;
  surahName?: string;
  isOpen: boolean;
  onClose: () => void;
}

export function RecitationRewardModal({ xpAwarded, quality, surahName, isOpen, onClose }: RecitationRewardModalProps) {
  const t = useTranslations("StudentPortal");
  const ta = useTranslations("StudentAction");
  // (the recitation's quality, as the teacher chose it)
  const qualities: Record<string, string> = {
    EXCELLENT: ta("excellent"),
    VERY_GOOD: ta("veryGood"),
    GOOD: ta("good"),
    ACCEPTABLE: ta("acceptable"),
    POOR: ta("poor"),
  };
  return (
    <CelebrationDialog
      open={isOpen}
      onAction={onClose}
      actionLabel={t("rewardSeen")}
      confetti={200}
      emblem={<Star className="h-16 w-16 fill-primary text-primary" />}
      title={t("recitationRecorded")}
      description={t("recitationEvaluation", { surah: surahName || t("yourRecitation") })}
    >
      <span className="rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 font-bold">
        {qualities[quality] ?? t("awesome")}
      </span>
      <div className="w-full rounded-2xl bg-primary p-5 text-primary-foreground">
        <div className="text-5xl font-extrabold" dir="ltr">
          +{xpAwarded}
        </div>
        <div className="text-base font-bold">{t("extraXp", { count: xpAwarded })}</div>
      </div>
    </CelebrationDialog>
  );
}
