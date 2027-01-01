"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { CelebrationDialog } from "@/components/gamification/celebration-dialog";
import { Achievement } from "@/hooks/use-student-achievements";
import { useUserProfile } from "@/hooks/use-user-profile";
import { markBadgesCelebrated } from "@/lib/badges-seen";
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

  const handleNext = () => {
    if (last) onClose();
    else setCurrentIndex((index) => index + 1);
  };

  return (
    <CelebrationDialog
      open={open}
      onAction={handleNext}
      actionLabel={last ? t("Gamification.great") : t("Common.continue")}
      confetti={200}
      sound="achievementUnlock"
      page={currentIndex}
      eyebrow={t("Gamification.newAchievement")}
      emblem={current?.badgeIcon || "🏆"}
      title={current && localizedText(locale, current.titleEn, current.title)}
      description={current && localizedText(locale, current.descriptionEn, current.description)}
      emblemClassName="border-4 border-primary/30"
    >
      {/* Which badge of how many, when there are several */}
      {achievements.length > 1 && (
        <div className="flex gap-2">
          {achievements.map((achievement, index) => (
            <span key={achievement.id} className={`h-2 w-2 rounded-full ${index === currentIndex ? "bg-primary" : "bg-muted"}`} />
          ))}
        </div>
      )}
    </CelebrationDialog>
  );
}
