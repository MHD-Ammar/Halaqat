import { AVATAR_FRAMES, isAvatarFrame } from "@halaqat/types";
import { useLocale, useTranslations } from "next-intl";

import { joinList } from "@/lib/utils";

type Frame = (typeof AVATAR_FRAMES)[number];

/**
 * The app's avatar frames by their names in the screen's language: the key
 * ("gold") is what is stored, the name is what a person reads.
 */
export function useAvatarFrames() {
  const t = useTranslations("AvatarFrames");
  const locale = useLocale();
  /** A frame's name; a key the app doesn't know (set up before the rule) as it is */
  const name = (key: string) => (isAvatarFrame(key) ? t(key.trim() as Frame) : key);
  return {
    frames: AVATAR_FRAMES,
    name,
    /** All the frames' names as a list ("ذهبي، زمردي، ...") */
    list: joinList(AVATAR_FRAMES.map((frame) => t(frame)), locale),
  };
}
