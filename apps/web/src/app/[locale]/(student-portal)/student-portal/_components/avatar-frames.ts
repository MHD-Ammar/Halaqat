import { type AVATAR_FRAMES, isAvatarFrame } from "@halaqat/types";

/** A style for each of the app's frames (the compiler asks for a new frame's), and the plain one */
type FrameStyles = Record<(typeof AVATAR_FRAMES)[number] | "default", string>;

/**
 * How each avatar frame (a store item or a level gift's value) is drawn
 * around the student's initial, in the theme's colours: gold in the warm
 * orange, emerald in the green, rainbow in three of them.
 */
export const FRAME_STYLES: FrameStyles = {
  default: "ring-2 ring-border",
  gold: "ring-4 ring-attention",
  // a gap in the card's colour, so the green ring shows around the green avatar
  emerald: "ring-4 ring-success ring-offset-2 ring-offset-card",
  rainbow: "ring-4 ring-transparent bg-gradient-to-r from-attention via-success to-info p-[3px]",
};

/** The same frames drawn small (a list row, a gift's preview, on a light avatar), where a thick ring or a filled gradient reads badly */
export const SMALL_FRAME_STYLES: FrameStyles = {
  default: "ring-1 ring-primary/40",
  gold: "ring-2 ring-attention",
  emerald: "ring-2 ring-success",
  // two colours, as a small ring can show of the rainbow
  rainbow: "ring-2 ring-info ring-offset-2 ring-offset-attention",
};

/**
 * A frame's style in a map of styles (the avatar card's by default; a smaller
 * one elsewhere), the map's plain one for an unknown key. The key is read
 * trimmed, as it is given: an older value may have spaces around it.
 */
export function frameStyle(frame: string | null | undefined, styles: FrameStyles = FRAME_STYLES): string {
  return frame && isAvatarFrame(frame) ? styles[frame.trim() as keyof FrameStyles] : styles.default;
}
