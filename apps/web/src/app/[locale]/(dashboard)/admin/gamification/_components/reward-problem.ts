import { type LevelGiftProblem } from "@halaqat/types";

/** The form's message for what keeps a reward's value from being given (a level gift's or a store item's) */
export function rewardProblemKey(problem: LevelGiftProblem | null): "xpInvalid" | "frameInvalid" | "titleInvalid" | null {
  if (problem === "xp") return "xpInvalid";
  if (problem === "frame") return "frameInvalid";
  if (problem === "title") return "titleInvalid";
  return null;
}
