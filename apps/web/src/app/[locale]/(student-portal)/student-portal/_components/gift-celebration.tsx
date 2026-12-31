"use client";

import { Gift } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";

import { useRewardWindows } from "@/components/gamification/reward-windows";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { type ClaimAnswers, type ClaimMilestoneResult, type StudentMilestone } from "@/hooks/use-student-milestones";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { soundManager } from "@/lib/sounds";
import { localizedText } from "@/lib/utils";

import { GiftContent } from "./gift-content";

const GiftCelebrationContext = createContext<ClaimAnswers>({ claimed: () => {}, failed: () => {} });

/** Shows a claim's answer from the student portal's frame, even after the list that asked is gone */
export const useGiftCelebration = () => useContext(GiftCelebrationContext);

/**
 * Hosts what a claim's answer shows: the window that says what the gift gave,
 * then the badges its XP earned, in the portal's line of celebration windows
 * (so one shows at a time, whatever else is waiting), or the message when a
 * claim fails. It sits in the portal's frame, so closing the gifts window or
 * the gift's card going away never loses a claim's answer.
 */
export function GiftCelebrationProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("StudentPortal");
  const tErr = useTranslations("ApiErrors");
  const { toast } = useToast();
  const { show, showWindow } = useRewardWindows();

  const answers = useMemo<ClaimAnswers>(
    () => ({
      claimed: (gift, result) => {
        showWindow((close) => <GiftClaimedWindow gift={gift} result={result} onClose={close} />);
        show({ newAchievements: result.newAchievements ?? [] });
      },
      failed: (error) => {
        void soundManager.play("error");
        toast({ variant: "destructive", title: t("claimGiftFailed"), description: getApiErrorMessage(error, tErr) });
      },
    }),
    [show, showWindow, t, tErr, toast],
  );

  return <GiftCelebrationContext.Provider value={answers}>{children}</GiftCelebrationContext.Provider>;
}

/** What a claimed gift gave, as the server applied it */
function GiftClaimedWindow({ gift, result, onClose }: { gift: StudentMilestone; result: ClaimMilestoneResult; onClose: () => void }) {
  const t = useTranslations("StudentPortal");
  const c = useTranslations("Common");
  const tg = useTranslations("Gamification");
  const locale = useLocale();

  useEffect(() => {
    void soundManager.play("giftClaim");
  }, []);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-3xl sm:max-w-md sm:rounded-3xl">
        <DialogHeader className="flex flex-col items-center text-center">
          <div className="mb-2 flex h-20 w-20 items-center justify-center rounded-full bg-primary/15">
            <Gift className="h-10 w-10 text-primary" aria-hidden />
          </div>
          <DialogTitle className="text-2xl font-black">{t("congratulations")}</DialogTitle>
          <DialogDescription className="flex flex-col items-center gap-2 text-base">
            <span>{t("giftReceived", { title: localizedText(locale, gift.milestone.titleEn, gift.milestone.title) || t("levelGift") })}</span>
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-2">
          {/* What the server gave, which an admin's edit since the list loaded may have changed */}
          <GiftContent
            milestone={{
              ...gift.milestone,
              rewardType: result.rewardDetails?.type ?? gift.milestone.rewardType,
              rewardValue: result.rewardDetails?.value ?? gift.milestone.rewardValue,
            }}
          />
          {/* A bonus that lifted the level says so here, in the same window */}
          {result.levelUp && (
            <p className="font-bold text-success">{tg.rich("reachedLevel", { level: result.newLevel, n: (chunks) => <span dir="ltr">{chunks}</span> })}</p>
          )}
          {result.levelUp && result.unlockedMilestones.length > 0 && (
            <p className="text-base text-muted-foreground">{tg("newGiftUnlocked")}</p>
          )}
        </div>
        <Button onClick={onClose} className="mt-2 h-12 w-full rounded-xl text-lg font-bold">
          {c("continue")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
