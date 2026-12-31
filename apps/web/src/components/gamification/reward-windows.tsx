"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

import { AchievementUnlockedModal } from "@/components/achievement-unlocked-modal";
import { type LevelUpInfo, LevelUpModal } from "@/components/level-up-modal";
import { useSecondTapGuard } from "@/hooks/use-second-tap-guard";
import { type Achievement } from "@/hooks/use-student-achievements";

/** What an action that earns XP brought: a new level, new badges */
export interface EarnedRewards {
  levelUp?: LevelUpInfo;
  newAchievements?: Achievement[];
}

/** A window of its own (a claimed gift's), drawn with the function that closes it */
type RenderWindow = (close: () => void) => ReactNode;

/** How a window of its own takes its place in the line */
interface WindowOptions {
  /** Something shown once: a window with a key already put in the line this visit isn't added again */
  key?: string;
  /** Runs once the window has really closed (to save that it was seen) */
  onClosed?: () => void;
}

type RewardWindow =
  | { id: number; kind: "levelUp"; info: LevelUpInfo }
  | { id: number; kind: "badges"; achievements: Achievement[] }
  | { id: number; kind: "custom"; render: RenderWindow; onClosed?: () => void };

interface RewardWindowsApi {
  /** Adds a new level's and new badges' windows; says whether a window will show (it plays its own sound) */
  show: (rewards: EarnedRewards) => boolean;
  /** Adds a window of its own to the same line */
  showWindow: (render: RenderWindow, options?: WindowOptions) => void;
  /** Lets a key's window be added again (its "seen" couldn't be saved): it shows with the next new reading */
  forgetKey: (key: string) => void;
}

const RewardWindowsContext = createContext<RewardWindowsApi>({ show: () => false, showWindow: () => {}, forgetKey: () => {} });

/**
 * The student portal's celebration windows (a new level, new badges, a
 * claimed gift, a recitation's reward, last week's league) in one line, so
 * only one shows at a time wherever it came from.
 */
export const useRewardWindows = () => useContext(RewardWindowsContext);

/** Hosts the line of celebration windows; it sits once in the student portal's frame */
export function RewardWindowsProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<RewardWindow[]>([]);
  const count = useRef(0);
  // The keys put in the line since the portal opened (the line outlives each page)
  const keys = useRef(new Set<string>());
  const shown = queue[0];

  const add = useCallback((windows: RewardWindow[]) => {
    if (windows.length > 0) setQueue((waiting) => [...waiting, ...windows]);
  }, []);

  const api = useMemo<RewardWindowsApi>(
    () => ({
      show: (rewards) => {
        const windows: RewardWindow[] = [];
        if (rewards.levelUp) windows.push({ id: ++count.current, kind: "levelUp", info: rewards.levelUp });
        if (rewards.newAchievements?.length) {
          windows.push({ id: ++count.current, kind: "badges", achievements: rewards.newAchievements });
        }
        add(windows);
        return windows.length > 0;
      },
      showWindow: (render, options) => {
        if (options?.key) {
          if (keys.current.has(options.key)) return;
          keys.current.add(options.key);
        }
        add([{ id: ++count.current, kind: "custom", render, onClosed: options?.onClosed }]);
      },
      forgetKey: (key) => {
        keys.current.delete(key);
      },
    }),
    [add],
  );

  // A quick second tap can't close the next window unseen
  const tooSoon = useSecondTapGuard(shown?.id);

  // By the window's id, so a late call from an earlier window can't close the next one
  // (once: a repeated call for a window already closed does nothing, onClosed included)
  const closed = useRef(new Set<number>());
  const close = useCallback(
    (window: RewardWindow) => {
      if (tooSoon() || closed.current.has(window.id)) return;
      closed.current.add(window.id);
      setQueue((waiting) => waiting.filter((item) => item.id !== window.id));
      if (window.kind === "custom") window.onClosed?.();
    },
    [tooSoon],
  );

  return (
    <RewardWindowsContext.Provider value={api}>
      {children}
      {shown?.kind === "levelUp" && <LevelUpModal key={shown.id} isOpen {...shown.info} onClose={() => close(shown)} />}
      {shown?.kind === "badges" && (
        <AchievementUnlockedModal key={shown.id} isOpen achievements={shown.achievements} onClose={() => close(shown)} />
      )}
      {shown?.kind === "custom" && <CustomWindow key={shown.id} render={shown.render} close={() => close(shown)} />}
    </RewardWindowsContext.Provider>
  );
}

function CustomWindow({ render, close }: { render: RenderWindow; close: () => void }) {
  return <>{render(close)}</>;
}
