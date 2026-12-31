import { clashesWithLevelTitle, LEVEL_GIFT_MESSAGES, levelGiftProblem, storeItemProblem, StoreItemType } from "@halaqat/types";
import { BadRequestException } from "@nestjs/common";

import { RewardType } from "./entities/milestone-reward.entity";

/**
 * A title reward (store item or milestone) must not reuse a level title: the
 * next level-up would treat it as a level title and replace it.
 */
export function assertNotLevelTitle(type: string | undefined, rewardValue: string | undefined) {
  if ((type === StoreItemType.TITLE || type === RewardType.TITLE) && clashesWithLevelTitle(rewardValue)) {
    throw new BadRequestException("This title is already a level title; choose another name");
  }
}

/**
 * A level gift says what it holds, so its value must be one the app can show
 * and give (a wrong XP value could take XP away)
 */
export function assertGiftValue(type: string | undefined, rewardValue: string | undefined) {
  const problem = levelGiftProblem(type, rewardValue);
  if (problem) throw new BadRequestException(LEVEL_GIFT_MESSAGES[problem]);
}

/** A store item can give what it sells, by the same rule as a level gift */
export function assertStoreValue(type: string | undefined, rewardValue: string | null | undefined) {
  const problem = storeItemProblem(type, rewardValue);
  if (problem) throw new BadRequestException(LEVEL_GIFT_MESSAGES[problem]);
}

/**
 * A reward's kind and value are sent together: a kind alone could give the
 * old value as something else ("500" as a title), or put back a kind over a
 * value another admin set meanwhile. Every kind of level gift and store item
 * has a value.
 */
export function assertValueWithKind(newKind: string | undefined, newValue: string | null | undefined) {
  if (newKind !== undefined && newValue === undefined) throw new BadRequestException(LEVEL_GIFT_MESSAGES.valueWithKind);
  // A value comes with the kind it was written for, so it can't land under a
  // kind another admin set meanwhile
  if (newValue !== undefined && newKind === undefined) throw new BadRequestException(LEVEL_GIFT_MESSAGES.kindWithValue);
}


/** A reward value is stored less the spaces around it (a frame key, a number, a title) */
export function trimmed<T extends { rewardValue?: string | null }>(row: T): T {
  if (typeof row.rewardValue === "string") row.rewardValue = row.rewardValue.trim();
  return row;
}
