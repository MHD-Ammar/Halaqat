"use client";

/**
 * LevelUpModal Component
 *
 * The window that says the student reached a new level: the level, the XP,
 * and whether a level gift now waits, with confetti (no flashing).
 */

import { Gift } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { CelebrationConfetti } from "@/components/celebration-confetti";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { soundManager } from "@/lib/sounds";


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

export function LevelUpModal({
  isOpen,
  newLevel,
  earnedXp,
  newEarnedXp,
  unlockedMilestones = [],
  onClose,
}: LevelUpModalProps) {
  const t = useTranslations();
  useEffect(() => {
    if (isOpen) {
      void soundManager.play("levelUp");
    }
  }, [isOpen]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-w-sm flex-col items-center gap-5 rounded-3xl p-6 text-center sm:rounded-3xl">
        {isOpen && <CelebrationConfetti pieces={300} />}

        {/* The new level */}
        <div className="flex h-36 w-36 flex-col items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
          <span className="text-base font-bold">{t("Gamification.level")}</span>
          <span className="text-6xl font-black" dir="ltr">
            {newLevel}
          </span>
        </div>

        <div>
          <DialogTitle className="mb-2 text-3xl font-bold">{t("Gamification.levelUp")}</DialogTitle>
          <DialogDescription className="text-lg">
            🛡️ {t("Gamification.youReachedLevel")} <span dir="ltr">{newLevel}</span> 🛡️
          </DialogDescription>
          {unlockedMilestones.length > 0 && (
            <p className="mt-4 flex items-center justify-center gap-2 text-xl font-black">
              <Gift className="h-6 w-6 shrink-0 text-attention" aria-hidden />
              {t("Gamification.newGiftUnlocked")}
            </p>
          )}
        </div>

        <div className="flex w-full gap-4 rounded-lg bg-muted p-4">
          <div className="flex-1">
            <p className="text-base text-muted-foreground">{t("Gamification.xpGained")}</p>
            <p className="text-2xl font-bold" dir="ltr">+{earnedXp}</p>
          </div>
          <div className="h-12 border-s border-border" />
          <div className="flex-1">
            <p className="text-base text-muted-foreground">{t("Gamification.totalXp")}</p>
            <p className="text-2xl font-bold" dir="ltr">{newEarnedXp}</p>
          </div>
        </div>

        <Button onClick={onClose} className="h-12 w-full rounded-lg font-bold">
          {t("Common.continue")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
