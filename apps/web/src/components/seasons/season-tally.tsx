"use client";

/** What a student did in a season: league points, days attended, pages and badges */

import type { SeasonTally as Tally } from "@halaqat/types";
import { useTranslations } from "next-intl";

const PARTS = ["points", "days", "pages", "badges"] as const;

export function SeasonTally({ tally }: { tally: Tally }) {
  const t = useTranslations("Seasons");
  return (
    <dl className="grid grid-cols-4 gap-2 text-center">
      {PARTS.map((part) => (
        <div key={part} className="rounded-2xl bg-muted/60 p-2">
          <dd className="text-lg font-bold tabular-nums">{tally[part]}</dd>
          <dt className="text-xs text-muted-foreground">{t(`tally.${part}`)}</dt>
        </div>
      ))}
    </dl>
  );
}
