"use client";

import { levelGiftProblem } from "@halaqat/types";
import { CheckCircle2, Gift } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useStudentMilestones,
  useClaimMilestone,
  useGiftsBeingClaimed,
  MilestoneReward,
  StudentMilestone,
} from "@/hooks/use-student-milestones";
import { localizedText } from "@/lib/utils";

import { useGiftCelebration } from "./gift-celebration";
import { GiftContent } from "./gift-content";

/** Whether the card can say what the gift holds; one set up wrongly can't be claimed yet */
function giftReady(milestone: MilestoneReward): boolean {
  return levelGiftProblem(milestone.rewardType, milestone.rewardValue) === null;
}

/**
 * The student's level gifts (a gift comes once its level is reached): each
 * shows what it holds, and the student claims it once. `inWindow`: inside the
 * top bar's window, which has its own title, it says so when there is none yet.
 */
export function LevelGifts({ inWindow = false }: { inWindow?: boolean }) {
  const t = useTranslations("StudentPortal");
  const c = useTranslations("Common");
  const locale = useLocale();
  const { data: milestones, isLoading, isError, refetch } = useStudentMilestones();
  // The claim's answer shows from the portal's frame, even if this list is gone by then
  const claimMutation = useClaimMilestone(useGiftCelebration());
  // A claim from another list (or before this one was opened again) counts too
  const beingClaimed = useGiftsBeingClaimed();

  if (isLoading) {
    return <Skeleton className="h-40 w-full rounded-3xl" />;
  }
  // A failed refresh keeps the list shown (and a window open on a claim)
  if (isError && !milestones) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl border p-3 text-base">
        <span className="text-muted-foreground">{t("giftsLoadError")}</span>
        <Button variant="outline" size="sm" className="h-10" onClick={() => void refetch()}>
          {c("retry")}
        </Button>
      </div>
    );
  }

  const gifts = (milestones ?? []).filter((sm) => sm.milestone);
  if (gifts.length === 0) {
    return inWindow ? <p className="text-base text-muted-foreground">{t("noGiftsYet")}</p> : null;
  }

  const handleClaim = (gift: StudentMilestone) => claimMutation.mutate(gift);

  return (
    <div className="space-y-4">
      {!inWindow && (
        <h2 className="flex items-center gap-2 text-xl font-bold md:text-2xl">
          <Gift className="h-6 w-6 text-attention" aria-hidden />
          {t("levelGifts")}
        </h2>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {gifts.map((gift) => (
            <div
              key={gift.id}
              data-testid="level-gift"
              className={`flex flex-col items-center gap-3 rounded-3xl border-2 p-6 text-center ${
                gift.isClaimed
                  ? "border-success/30 bg-success/5"
                  : "border-attention/50 bg-attention/10"
              }`}
            >
              {gift.isClaimed ? (
                <CheckCircle2 className="h-12 w-12 text-success" aria-hidden />
              ) : (
                <Gift className="h-12 w-12 text-attention" aria-hidden />
              )}
              {gift.milestone.title && (
                <h3 className="text-lg font-bold">{localizedText(locale, gift.milestone.titleEn, gift.milestone.title)}</h3>
              )}
              <p className="text-base text-muted-foreground">
                {t.rich("giftForLevel", { level: gift.milestone.targetLevel, n: (chunks) => <span dir="ltr">{chunks}</span> })}
              </p>
              {/* A claimed gift shows no content: the gift may have changed since it was given */}
              {!gift.isClaimed && <GiftContent milestone={gift.milestone} />}
              {gift.isClaimed ? (
                <p className="font-semibold text-success">{t("giftClaimed")}</p>
              ) : !giftReady(gift.milestone) ? (
                <p className="text-base text-muted-foreground">{t("giftNotReady")}</p>
              ) : (
                <Button onClick={() => handleClaim(gift)} disabled={beingClaimed.has(gift.id)} className="h-11 rounded-xl font-bold">
                  {beingClaimed.has(gift.id) ? t("claimingGift") : t("claimGift")}
                </Button>
              )}
            </div>
        ))}
      </div>

    </div>
  );
}
