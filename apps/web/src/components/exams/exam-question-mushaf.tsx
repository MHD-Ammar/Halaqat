"use client";

/**
 * Marking one exam question on the mushaf: the pages of the question, where
 * the examiner taps a word for a mistake (a long press picks its type). Only
 * the mistakes are counted here; the score comes from the server.
 */

import { MistakeType, type MushafWord } from "@halaqat/types";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";

import {
  getMistakeStyle,
  MISTAKE_TYPES_IN_ORDER,
  MushafPageRenderer,
  RadialMistakePicker,
  useRadialPicker,
  type WordPointerEvent,
} from "@/components/mushaf";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { MarkedWord } from "@/hooks/use-exam-lab";
import { useMushafPage } from "@/hooks/use-mushaf";
import { cn } from "@/lib/utils";

interface ExamQuestionMushafProps {
  fromPage: number;
  toPage: number;
  words: MarkedWord[];
  onChange: (words: MarkedWord[]) => void;
}

/** "surah:ayah:position" as numbers */
function parseLocation(location: string) {
  const [surah = 0, ayah = 0, position = 0] = location.split(":").map(Number);
  return { surah, ayah, position };
}

export function ExamQuestionMushaf({ fromPage, toPage, words, onChange }: ExamQuestionMushafProps) {
  const t = useTranslations("ExamLab");
  const [page, setPage] = useState(fromPage);
  const [defaultType, setDefaultType] = useState<MistakeType>(MistakeType.MEMORIZATION);
  const shown = Math.min(Math.max(page, fromPage), toPage);
  const { data: pageData, isLoading, error, refetch } = useMushafPage(shown);

  const marked = useMemo(
    () => new Map(words.filter((w) => w.pageNumber === shown).map((w) => [w.wordLocation, w.mistakeType])),
    [words, shown],
  );

  const toggle = useCallback(
    (word: MushafWord, type: MistakeType) => {
      const existing = words.find((w) => w.wordLocation === word.location && w.pageNumber === shown);
      if (existing?.mistakeType === type) {
        onChange(words.filter((w) => w !== existing));
      } else if (existing) {
        onChange(words.map((w) => (w === existing ? { ...w, mistakeType: type } : w)));
      } else {
        const { surah, ayah, position } = parseLocation(word.location);
        onChange([
          ...words,
          { wordLocation: word.location, pageNumber: shown, surahNumber: surah, ayahNumber: ayah, wordPosition: position, mistakeType: type },
        ]);
      }
      setDefaultType(type);
    },
    [words, shown, onChange],
  );

  const radial = useRadialPicker<MistakeType, MushafWord>({
    onSelect: (word, type) => toggle(word, type),
    onQuickTap: (word) => toggle(word, defaultType),
  });

  const onWordPointerDown = useCallback(
    (e: WordPointerEvent) =>
      radial.beginGesture({
        payload: e.word,
        items: MISTAKE_TYPES_IN_ORDER,
        anchor: { x: e.anchorX, y: e.anchorY },
        pointer: { x: e.pointerX, y: e.pointerY },
        pointerId: e.pointerId,
        capturingElement: e.element,
      }),
    [radial],
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" className="h-11" disabled={shown <= fromPage} onClick={() => setPage(shown - 1)} aria-label={t("prevPage")}>
          <ChevronRight className="h-5 w-5" />
        </Button>
        <p className="text-sm font-semibold">{t("pageOf", { page: shown, from: fromPage, to: toPage })}</p>
        <Button variant="outline" className="h-11" disabled={shown >= toPage} onClick={() => setPage(shown + 1)} aria-label={t("nextPage")}>
          <ChevronLeft className="h-5 w-5" />
        </Button>
      </div>

      {/* While the mistake picker is open, a finger drag picks the type instead of scrolling */}
      <div className={cn("-mx-3 overflow-x-hidden bg-card", radial.state !== null ? "touch-none" : "touch-pan-y")}>
        {isLoading ? (
          <Skeleton className="h-96 w-full" />
        ) : error ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-sm text-muted-foreground">{t("pageLoadError")}</p>
            <Button variant="outline" onClick={() => refetch()}>
              <RefreshCw className="me-1 h-4 w-4" />
              {t("retry")}
            </Button>
          </div>
        ) : pageData ? (
          <MushafPageRenderer
            page={pageData}
            interactive
            highlightedWords={marked}
            onWordPointerDown={onWordPointerDown}
            className="px-1 py-3"
          />
        ) : null}
      </div>

      <p className="text-center text-xs text-muted-foreground">{t("markHint")}</p>
      <div className="flex flex-wrap justify-center gap-3 text-sm">
        {MISTAKE_TYPES_IN_ORDER.map((type) => (
          <span key={type} className="flex items-center gap-1">
            <span className={`h-3 w-3 rounded-full ${getMistakeStyle(type).bgSolid}`} />
            {t(`type.${type}`)}: {words.filter((w) => w.mistakeType === type).length}
          </span>
        ))}
      </div>

      {radial.state && (
        <RadialMistakePicker anchor={radial.state.anchor} items={radial.state.items} activeIndex={radial.state.activeIndex} />
      )}
    </div>
  );
}
