"use client";

/**
 * useSelectedCircle Hook
 *
 * The circle a teacher is working in. A teacher can teach several circles: the
 * choice is kept in localStorage, shared by every screen and tab, and falls back
 * to the first circle (the API lists them by name) when nothing valid was chosen.
 */

import { useCallback, useMemo, useSyncExternalStore } from "react";

import { useUserProfile } from "./use-user-profile";

const STORAGE_KEY = "halaqat.selectedCircleId";
const CHANGE_EVENT = "halaqat:selected-circle";

/** Used when localStorage can't be written (storage full, private mode): the choice lasts until reload. */
let memoryChoice: string | null = null;

function readStored(): string | null {
  try {
    // The choice made in this tab wins if saving it failed (storage full or private mode)
    return memoryChoice ?? window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return memoryChoice;
  }
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) onChange();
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
  const stored = useSyncExternalStore(subscribe, readStored, () => null);

  // The API lists circles by name; the first is the default, as for new quests
  const circles = useMemo(() => profile?.circles ?? [], [profile?.circles]);

  const circle = circles.find((c) => c.id === stored) ?? circles[0];

  const setCircleId = useCallback((id: string) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
      memoryChoice = null; // saved: other tabs' later choices apply here too
    } catch {
      memoryChoice = id; // storage full or private mode: this tab keeps it
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return {
    circles,
    circleId: circle?.id,
    circleName: circle?.name,
    setCircleId,
    isLoading,
  };
}
