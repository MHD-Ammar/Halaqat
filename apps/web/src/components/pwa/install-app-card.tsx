"use client";

/**
 * Offers to install Halaqat on the phone: one tap on Android, and a short
 * guide on an iPhone, where notifications work only after "Add to Home
 * Screen" (iOS 16.4 and later). Hidden once installed, and for two weeks
 * after the user closes it.
 */

import { Download, Share, SquarePlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { canPromptInstall, isAppleMobile, isInstalled, promptInstall, subscribeInstall } from "@/lib/pwa";
import { cn } from "@/lib/utils";

const DISMISSED_KEY = "halaqat.installDismissedAt";
const HIDE_FOR_MS = 14 * 24 * 60 * 60 * 1000;

export function InstallAppCard({ className }: { className?: string }) {
  const t = useTranslations("InstallApp");
  const canPrompt = useSyncExternalStore(subscribeInstall, canPromptInstall, () => false);
  const [show, setShow] = useState(false);
  const [apple, setApple] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    let dismissedAt = 0;
    try {
      dismissedAt = Number(localStorage.getItem(DISMISSED_KEY) ?? 0);
    } catch {
      // Storage blocked (private mode, site data off): treat it as never dismissed
    }
    setShow(!isInstalled() && Date.now() - dismissedAt > HIDE_FOR_MS);
    setApple(isAppleMobile());
  }, []);

  if (!show || (!canPrompt && !apple)) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch {
      // Storage blocked: the card hides for this visit only
    }
    setShow(false);
  };

  return (
    <div className={cn("flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-3", className)}>
      <Download className="h-5 w-5 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 text-sm font-medium">{t("title")}</p>
      <Button
        size="sm"
        className="h-11 shrink-0"
        onClick={async () => {
          if (apple) setGuideOpen(true);
          else if (await promptInstall()) setShow(false);
        }}
      >
        {apple ? t("howTo") : t("install")}
      </Button>
      <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" onClick={dismiss} aria-label={t("later")}>
        <X className="h-4 w-4" />
      </Button>

      <Sheet open={guideOpen} onOpenChange={setGuideOpen}>
        <SheetContent side="bottom">
          <SheetHeader className="text-start">
            <SheetTitle>{t("guideTitle")}</SheetTitle>
            <SheetDescription>{t("guideNote")}</SheetDescription>
          </SheetHeader>
          <ol className="mt-4 space-y-3 text-base">
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted font-bold">1</span>
              <span className="flex-1">{t("step1")}</span>
              <Share className="h-5 w-5 text-info" />
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted font-bold">2</span>
              <span className="flex-1">{t("step2")}</span>
              <SquarePlus className="h-5 w-5 text-info" />
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted font-bold">3</span>
              <span className="flex-1">{t("step3")}</span>
            </li>
          </ol>
        </SheetContent>
      </Sheet>
    </div>
  );
}
