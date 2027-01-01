"use client";

/**
 * The frame of every reward window (a new level, badges, the league week, a
 * recitation's points): a calm card in the theme's colours, confetti once
 * (no flashing), its sound, a big emblem, the title and words, and one button.
 * A quick second tap meant for the window before can't press this one's button
 * before it's seen, and closing the window in any way presses it.
 */

import type { ReactNode } from "react";
import { useEffect } from "react";

import { CelebrationConfetti } from "@/components/celebration-confetti";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSecondTapGuard } from "@/hooks/use-second-tap-guard";
import { soundManager, type SoundName } from "@/lib/sounds";
import { cn } from "@/lib/utils";

export function CelebrationDialog({
  open,
  onAction,
  actionLabel,
  emblem,
  eyebrow,
  title,
  description,
  children,
  confetti = 0,
  sound,
  page,
  className,
  emblemClassName,
}: {
  open: boolean;
  /** The button's act, and what closing the window does */
  onAction: () => void;
  actionLabel: string;
  /** The big round picture: the level, a badge's icon, the league's icon */
  emblem: ReactNode;
  /** A short line above the emblem */
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** What comes under the words: figures, a list */
  children?: ReactNode;
  /** How many confetti pieces fall once (none when 0) */
  confetti?: number;
  sound?: SoundName;
  /** Changes when the window shows its next page (the next badge): the second-tap guard starts again */
  page?: unknown;
  className?: string;
  emblemClassName?: string;
}) {
  useEffect(() => {
    if (open && sound) void soundManager.play(sound);
  }, [open, sound]);
  const tooSoon = useSecondTapGuard(`${open}|${String(page)}`);
  const act = () => {
    if (!tooSoon()) onAction();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && act()}>
      <DialogContent className={cn("flex max-w-sm flex-col items-center gap-5 rounded-3xl p-6 text-center sm:rounded-3xl", className)}>
        {open && confetti > 0 && <CelebrationConfetti pieces={confetti} />}
        {eyebrow && <p className="text-base font-bold text-primary">{eyebrow}</p>}
        <div
          className={cn("flex h-36 w-36 shrink-0 items-center justify-center rounded-full bg-primary/10 text-7xl", emblemClassName)}
          aria-hidden
        >
          {emblem}
        </div>
        <div className="space-y-2">
          <DialogTitle className="text-2xl font-black leading-tight">{title}</DialogTitle>
          {description && <DialogDescription className="text-base">{description}</DialogDescription>}
        </div>
        {children}
        <Button onClick={act} className="h-12 w-full rounded-lg font-bold">
          {actionLabel}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
