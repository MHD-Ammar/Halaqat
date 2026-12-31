"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { CelebrationConfetti } from "@/components/celebration-confetti";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSecondTapGuard } from "@/hooks/use-second-tap-guard";
import { Achievement } from "@/hooks/use-student-achievements";
import { useUserProfile } from "@/hooks/use-user-profile";
import { markBadgesCelebrated } from "@/lib/badges-seen";
import { soundManager } from "@/lib/sounds";
import { localizedText } from "@/lib/utils";

interface AchievementUnlockedModalProps {
  isOpen: boolean;
  achievements: Achievement[];
  onClose: () => void;
}

/**
 * The window that shows the badges just earned, one after the other, as a calm
 * card in the theme's colours (confetti once, no flashing). Remount it (a new
 * key) for a new set of badges, so it starts from the first; closing it in
 * any way moves to the next badge, so none is skipped.
 */
export function AchievementUnlockedModal({
  isOpen,
  achievements,
  onClose,
}: AchievementUnlockedModalProps) {
  const t = useTranslations();
  const locale = useLocale();
  const { data: profile } = useUserProfile();
  const [currentIndex, setCurrentIndex] = useState(0);
  const open = isOpen && achievements.length > 0;

  useEffect(() => {
    if (open) void soundManager.play("achievementUnlock");
  }, [open]);

  const current = achievements[currentIndex];

  // A badge shown here isn't marked as new on the achievements page again:
  // each one shown is kept, and all are marked once the profile is known
  const [shownIds, setShownIds] = useState<string[]>([]);
  useEffect(() => {
    if (open && current) setShownIds((earlier) => (earlier.includes(current.id) ? earlier : [...earlier, current.id]));
  }, [open, current]);
  useEffect(() => {
    if (profile && shownIds.length > 0) markBadgesCelebrated(profile.id, shownIds);
  }, [profile, shownIds]);
  const last = currentIndex >= achievements.length - 1;

  // A quick second tap meant for the window (or badge) before can't skip this one
  const tooSoon = useSecondTapGuard(currentIndex);
  const handleNext = () => {
    if (tooSoon()) return;
    if (last) onClose();
    else setCurrentIndex((index) => index + 1);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleNext()}>
      <DialogContent className="flex max-w-sm flex-col items-center gap-5 rounded-3xl p-6 text-center sm:rounded-3xl">
        {open && <CelebrationConfetti pieces={200} />}

        <p className="text-base font-bold text-primary">{t("Gamification.newAchievement")}</p>

        <div className="flex h-36 w-36 items-center justify-center rounded-full border-4 border-primary/30 bg-primary/10 text-7xl" aria-hidden>
          {current?.badgeIcon || "🏆"}
        </div>

        <div className="space-y-2">
          <DialogTitle className="text-2xl font-black">
            {current && localizedText(locale, current.titleEn, current.title)}
          </DialogTitle>
          <DialogDescription className="text-base">
            {current && localizedText(locale, current.descriptionEn, current.description)}
          </DialogDescription>
        </div>

        {/* Which badge of how many, when there are several */}
        {achievements.length > 1 && (
          <div className="flex gap-2">
            {achievements.map((achievement, index) => (
              <span
                key={achievement.id}
                className={`h-2 w-2 rounded-full ${index === currentIndex ? "bg-primary" : "bg-muted"}`}
              />
            ))}
          </div>
        )}

        <Button onClick={handleNext} className="h-12 w-full rounded-lg font-bold">
          {last ? t("Gamification.great") : t("Common.continue")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
