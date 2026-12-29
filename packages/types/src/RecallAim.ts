/**
 * The recall aim: how sure the mosque wants to be that a memorized page is
 * still held before it calls it due for review (reference study: "the recall
 * aim is a mosque setting, 90% by default"). Higher means more review.
 */
export const RECALL_AIM = { min: 70, max: 97, default: 90 } as const;
