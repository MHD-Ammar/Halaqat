"use client";

/**
 * LevelUpModal Component
 *
 * The window that says the student reached a new level: the level, the XP,
 * and whether a level gift now waits.
 */

import { Gift } from "lucide-react";
import { useTranslations } from "next-intl";

import { CelebrationDialog } from "@/components/gamification/celebration-dialog";

/** What a level-up window shows: the new level, the XP, the gifts it reached */
export interface LevelUpInfo {
  newLevel: number;
  earnedXp: number;
  /** Everything earned now: the level follows it, spending doesn't lower it */
  newEarnedXp: number;
  /** The level gifts this level-up reached */
  unlockedMilestones?: unknown[];
}

interface LevelUpModalProps extends LevelUpInfo {
  isOpen: boolean;
  onClose: () => void;
}

export function LevelUpModal({ isOpen, newLevel, earnedXp, newEarnedXp, unlockedMilestones = [], onClose }: LevelUpModalProps) {
  const t = useTranslations();
  return (
    <CelebrationDialog
      open={isOpen}
      onAction={onClose}
      actionLabel={t("Common.continue")}
      confetti={300}
      sound="levelUp"
      emblem={
        <span className="flex h-full w-full flex-col items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
          <span className="text-base font-bold">{t("Gamification.level")}</span>
          <span className="text-6xl font-black" dir="ltr">
            {newLevel}
          </span>
        </span>
      }
      title={t("Gamification.levelUp")}
      description={
        <>
          {t("Gamification.youReachedLevel")} <span dir="ltr">{newLevel}</span>
        </>
      }
    >
      {unlockedMilestones.length > 0 && (
        <p className="flex items-center justify-center gap-2 text-xl font-black">
          <Gift className="h-6 w-6 shrink-0 text-attention" aria-hidden />
          {t("Gamification.newGiftUnlocked")}
        </p>
      )}
      <div className="flex w-full gap-4 rounded-lg bg-muted p-4">
        <div className="flex-1">
          <p className="text-base text-muted-foreground">{t("Gamification.xpGained")}</p>
          <p className="text-2xl font-bold" dir="ltr">
            +{earnedXp}
          </p>
        </div>
        <div className="h-12 border-s border-border" />
        <div className="flex-1">
          <p className="text-base text-muted-foreground">{t("Gamification.totalXp")}</p>
          <p className="text-2xl font-bold" dir="ltr">
            {newEarnedXp}
          </p>
        </div>
      </div>
    </CelebrationDialog>
  );
}
