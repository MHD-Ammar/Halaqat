"use client";

/**
 * useSelectedCircle Hook
 *
 * The circle a teacher is working in. A teacher can teach several circles: the
 * choice is kept in localStorage for each account, shared by every screen and tab, and falls back
 * to the first circle (the API lists them by name) when nothing valid was chosen.
 */

import { useCallback, useMemo, useSyncExternalStore } from "react";

import { useUserProfile } from "./use-user-profile";

/** One choice per account, so a teacher on a shared mosque computer doesn't open on another's circle. */
const storageKey = (userId: string) => `halaqat.selectedCircleId.${userId}`;
const CHANGE_EVENT = "halaqat:selected-circle";

/** Used when localStorage can't be written (storage full, private mode): the choice lasts until reload. */
const memoryChoice = new Map<string, string>();

function readStored(userId: string | undefined): string | null {
  if (!userId) return null;
  try {
    // The choice made in this tab wins if saving it failed (storage full or private mode)
    return memoryChoice.get(userId) ?? window.localStorage.getItem(storageKey(userId));
  } catch {
    return memoryChoice.get(userId) ?? null;
  }
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith("halaqat.selectedCircleId.")) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function useSelectedCircle() {
  const { data: profile, isLoading } = useUserProfile();
  const userId = profile?.id;
  const stored = useSyncExternalStore(
    subscribe,
    () => readStored(userId),
    () => null,
  );

  // The API lists circles by name; the first is the default, as for new quests
  const circles = useMemo(() => profile?.circles ?? [], [profile?.circles]);

  const circle = circles.find((c) => c.id === stored) ?? circles[0];

  const setCircleId = useCallback(
    (id: string) => {
      if (!userId) return;
      try {
        window.localStorage.setItem(storageKey(userId), id);
        memoryChoice.delete(userId); // saved: other tabs' later choices apply here too
      } catch {
        memoryChoice.set(userId, id); // storage full or private mode: this tab keeps it
      }
      window.dispatchEvent(new Event(CHANGE_EVENT));
    },
    [userId],
  );

  return {
    circles,
    circleId: circle?.id,
    circleName: circle?.name,
    setCircleId,
    isLoading,
  };
}
