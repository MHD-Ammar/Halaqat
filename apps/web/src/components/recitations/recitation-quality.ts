import { RecitationQuality } from "@halaqat/types";

/**
 * One look for the five recitation grades, used wherever a grade is shown or picked
 * (the teacher's sheet, the Mushaf screen, the student's recent recitations).
 *
 * Each look sets its own hover colours, so a button's outline hover can't change it (a phone
 * keeps the hover style after a tap).
 *
 * Colour tokens only (docs/DESIGN.md): the good grades are in `success`, "good" in `info`,
 * and the grades that ask for another try in the calm `attention`, never red.
 */
export interface QualityLook {
  /** A filled button or chip: the grade picked */
  solid: string;
  /** A light tint with the normal text colour: a badge, or a chip on hover */
  tint: string;
  /** The grade written on a plain card */
  text: string;
  /** The ring round the grade picked */
  ring: string;
}

export const QUALITY_LOOK: Record<RecitationQuality, QualityLook> = {
  [RecitationQuality.EXCELLENT]: {
    solid: "border-success bg-success text-success-foreground hover:bg-success/90 hover:text-success-foreground",
    tint: "border-success/40 bg-success/15 text-foreground hover:bg-success/25 hover:text-foreground",
    text: "text-success",
    ring: "ring-success",
  },
  [RecitationQuality.VERY_GOOD]: {
    // (the same fill as "excellent": a lighter green would not keep its white text readable)
    solid: "border-success bg-success text-success-foreground hover:bg-success/90 hover:text-success-foreground",
    tint: "border-success/25 bg-success/10 text-foreground hover:bg-success/20 hover:text-foreground",
    text: "text-success",
    ring: "ring-success/75",
  },
  [RecitationQuality.GOOD]: {
    solid: "border-info bg-info text-info-foreground hover:bg-info/90 hover:text-info-foreground",
    tint: "border-info/40 bg-info/15 text-foreground hover:bg-info/25 hover:text-foreground",
    text: "text-info",
    ring: "ring-info",
  },
  [RecitationQuality.ACCEPTABLE]: {
    solid: "border-attention/70 bg-attention/70 text-attention-foreground hover:bg-attention/60 hover:text-attention-foreground",
    tint: "border-attention/30 bg-attention/10 text-foreground hover:bg-attention/20 hover:text-foreground",
    text: "text-attention",
    ring: "ring-attention/70",
  },
  [RecitationQuality.POOR]: {
    solid: "border-attention bg-attention text-attention-foreground hover:bg-attention/90 hover:text-attention-foreground",
    tint: "border-attention/50 bg-attention/15 text-foreground hover:bg-attention/25 hover:text-foreground",
    text: "text-attention",
    ring: "ring-attention",
  },
};

/** The look of a grade read from the API (an unknown value shows as a quiet badge) */
export function qualityLook(quality: string | null | undefined): QualityLook | undefined {
  return quality && Object.hasOwn(QUALITY_LOOK, quality) ? QUALITY_LOOK[quality as RecitationQuality] : undefined;
}

/** The grade's word in the `StudentAction` messages, the same on every staff screen */
export const QUALITY_LABEL_KEY: Record<RecitationQuality, string> = {
  [RecitationQuality.EXCELLENT]: "excellent",
  [RecitationQuality.VERY_GOOD]: "veryGood",
  [RecitationQuality.GOOD]: "good",
  [RecitationQuality.ACCEPTABLE]: "acceptable",
  [RecitationQuality.POOR]: "notAccepted",
};
