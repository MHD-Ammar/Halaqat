import { useCallback, useEffect, useRef } from "react";

/** A tap this soon after a window (or its next page) appears is the second tap meant for the one before */
const SECOND_TAP_MS = 400;

/**
 * Tells whether a tap came too soon after `shown` changed (a new window, the
 * next badge), so a quick double tap on one window's button can't act on the
 * next one, which opens in the same place, before it is seen.
 */
export function useSecondTapGuard(shown: unknown): () => boolean {
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = Date.now();
  }, [shown]);
  return useCallback(() => Date.now() - shownAt.current < SECOND_TAP_MS, []);
}
