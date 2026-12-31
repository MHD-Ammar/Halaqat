"use client";

import { levelGiftXp, isAvatarFrame } from "@halaqat/types";
import { Star } from "lucide-react";
import { useTranslations } from "next-intl";

import { useAvatarFrames } from "@/hooks/use-avatar-frames";
import { type MilestoneReward } from "@/hooks/use-student-milestones";
import { useStudentTitle } from "@/hooks/use-student-title";

import { frameStyle, SMALL_FRAME_STYLES } from "./avatar-frames";

/**
 * What a level gift holds, said openly before it is claimed (no surprise:
 * docs/DESIGN.md §8): the extra XP, the title or the avatar frame. A frame
 * the app can't draw says nothing more than the gift's name.
 */
export function GiftContent({ milestone }: { milestone: MilestoneReward }) {
  const t = useTranslations("StudentPortal");
  const titleLabel = useStudentTitle();
  const { name: frameName } = useAvatarFrames();
  if (milestone.rewardType === "BONUS_XP") {
    // The server's own rule: a gift set up wrongly promises nothing
    const xp = levelGiftXp(milestone.rewardValue);
    if (xp === null) return null;
    return (
      <p className="flex items-center gap-1 font-bold">
        <Star className="h-4 w-4 text-attention" aria-hidden />
        <span>{t.rich("giftXp", { count: xp, xp: String(xp), n: (chunks) => <span dir="ltr">{chunks}</span> })}</span>
      </p>
    );
  }
  if (milestone.rewardType === "TITLE" && milestone.rewardValue.trim()) {
    return <p className="font-bold">{t("giftTitle", { title: titleLabel(milestone.rewardValue.trim()) })}</p>;
  }
  if (milestone.rewardType === "AVATAR_FRAME" && isAvatarFrame(milestone.rewardValue)) {
    return (
      <p className="flex items-center gap-2 font-bold">
        <span className={`inline-block h-6 w-6 rounded-full bg-muted ${frameStyle(milestone.rewardValue, SMALL_FRAME_STYLES)}`} aria-hidden />
        {t("giftFrame", { frame: frameName(milestone.rewardValue) })}
      </p>
    );
  }
  return null;
}
