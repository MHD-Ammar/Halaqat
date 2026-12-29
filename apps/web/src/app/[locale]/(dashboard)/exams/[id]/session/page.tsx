"use client";

/**
 * The exam lab: the examiner picks the part to test (and earlier parts when
 * the mosque tests them), asks each question on pages of the mushaf, taps
 * the words with mistakes, and sends it. The server works out the score by
 * the mosque's rules, so nothing here computes one.
 */

import { ExamQuestionType, juzPageRange } from "@halaqat/types";
import { ArrowRight, BookOpen, CheckCircle2, History, Plus, Trash2, XCircle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { use, useMemo, useState } from "react";

import { ExamQuestionMushaf } from "@/components/exams/exam-question-mushaf";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks";
import {
  type ExamQuestionInput,
  type MarkedWord,
  type ScoredExam,
  useExamHints,
  useExamRules,
  useSubmitExam,
} from "@/hooks/use-exam-lab";
import { Link } from "@/i18n/routing";
import { cn, joinList } from "@/lib/utils";

type Step = "SETUP" | "QUESTIONS" | "DONE";

interface Question {
  key: number;
  type: ExamQuestionType;
  juzNumber: number;
  fromPage: number | null;
  toPage: number | null;
  words: MarkedWord[];
  /** Where the question started, in the examiner's words (optional) */
  text: string;
}

const FIRST_QUESTIONS = 3;
let nextKey = 1;
const newQuestion = (type: ExamQuestionType, juzNumber: number): Question => ({
  key: nextKey++,
  type,
  juzNumber,
  fromPage: null,
  toPage: null,
  words: [],
  text: "",
});

export default function ExamSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: studentId } = use(params);
  const t = useTranslations("ExamLab");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const { toast } = useToast();
  const { data: rules, isLoading: rulesLoading, isError: rulesError, refetch: refetchRules } = useExamRules();
  // "Start a new exam" on a juz's history page opens the lab on that juz
  const juzParam = Number(useSearchParams().get("juz"));
  const submit = useSubmitExam(studentId);

  const [step, setStep] = useState<Step>("SETUP");
  const [juz, setJuz] = useState<number | null>(Number.isInteger(juzParam) && juzParam >= 1 && juzParam <= 30 ? juzParam : null);
  const [earlier, setEarlier] = useState<number[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [marking, setMarking] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState<ScoredExam | null>(null);
  // The exam made on the first send, kept for a second try after the server refuses the marks
  const [examId, setExamId] = useState<{ id: string; juz: number } | null>(null);
  const { data: hints } = useExamHints(studentId, step === "QUESTIONS" ? juz : null);

  /** Keeps what was already marked: questions of the same part stay, earlier parts follow the picks */
  const start = () => {
    if (!juz) return;
    setQuestions((qs) => {
      const current = qs.filter((q) => q.type === ExamQuestionType.CURRENT_PART && q.juzNumber === juz);
      const kept = qs.filter((q) => q.type === ExamQuestionType.CUMULATIVE && earlier.includes(q.juzNumber));
      const added = earlier.filter((j) => !kept.some((q) => q.juzNumber === j)).map((j) => newQuestion(ExamQuestionType.CUMULATIVE, j));
      return [
        ...(current.length ? current : Array.from({ length: FIRST_QUESTIONS }, () => newQuestion(ExamQuestionType.CURRENT_PART, juz))),
        ...[...kept, ...added].sort((a, b) => a.juzNumber - b.juzNumber),
      ];
    });
    setStep("QUESTIONS");
  };

  const update = (key: number, change: Partial<Question>) =>
    setQuestions((qs) => qs.map((q) => (q.key === key ? { ...q, ...change } : q)));

  /** A weak page goes to the first question of the tested part that has no pages yet */
  const takeWeakPage = (page: number) => {
    const target = questions.find((q) => q.type === ExamQuestionType.CURRENT_PART && q.fromPage === null);
    if (target) update(target.key, { fromPage: page, toPage: page, words: [] });
  };

  const ready = questions.length > 0 && questions.every((q) => q.fromPage !== null && q.toPage !== null);
  const markingQuestion = questions.find((q) => q.key === marking) ?? null;

  const send = async () => {
    if (!juz || !ready) return;
    const payload: ExamQuestionInput[] = questions.map((q) => ({
      type: q.type,
      juzNumber: q.juzNumber,
      fromPage: q.fromPage!,
      toPage: q.toPage!,
      words: q.words,
      ...(q.text.trim() ? { questionText: q.text.trim() } : {}),
    }));
    try {
      setResult(
        await submit.mutateAsync({
          examId: examId?.juz === juz ? examId.id : null,
          reuseExamId: examId && examId.juz !== juz ? examId.id : null,
          juzNumber: juz,
          questions: payload,
          notes,
          onCreated: (id) => setExamId({ id, juz }),
        }),
      );
      setStep("DONE");
      window.scrollTo({ top: 0 });
    } catch (error) {
      // The interceptor already put the Arabic message in place
      const message = (error as { response?: { data?: { message?: unknown } } }).response?.data?.message;
      toast({ title: tCommon("error"), description: typeof message === "string" ? message : t("sendFailed"), variant: "destructive" });
    }
  };

  // Only when nothing has loaded: a failed refresh keeps the rules already here
  if (rulesError && !rules) {
    return (
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 p-6">
        <p className="text-muted-foreground">{t("rulesLoadError")}</p>
        <Button variant="outline" onClick={() => refetchRules()}>
          {t("retry")}
        </Button>
      </div>
    );
  }
  if (rulesLoading || !rules) return <Skeleton className="m-6 h-96 rounded-2xl" />;

  if (step === "SETUP") {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
        <BackLink studentId={studentId} label={tCommon("back")} />
        <h1 className="text-2xl font-bold">{t("setupTitle")}</h1>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <BookOpen className="h-5 w-5 text-primary" />
              {t("pickPart")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <JuzGrid
              selected={juz ? [juz] : []}
              onPick={(j) => {
                setJuz(j);
                setEarlier((e) => e.filter((x) => x !== j));
              }}
              label={(j) => t("juzLabel", { juz: j })}
            />
          </CardContent>
        </Card>
        {rules.cumulativeEnabled && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <History className="h-5 w-5 text-info" />
                {t("pickEarlier")}
              </CardTitle>
              <p className="text-sm text-muted-foreground">{t("pickEarlierHint")}</p>
            </CardHeader>
            <CardContent>
              <JuzGrid
                selected={earlier}
                disabled={juz ? [juz] : []}
                onPick={(j) => setEarlier((e) => (e.includes(j) ? e.filter((x) => x !== j) : [...e, j].sort((a, b) => a - b)))}
                label={(j) => t("juzLabel", { juz: j })}
              />
            </CardContent>
          </Card>
        )}
        <p className="text-sm text-muted-foreground">
          {t("rulesLine", { part: rules.partPassScore, exam: rules.examPassScore })}
        </p>
        <Button className="h-12 w-full text-lg" disabled={!juz} onClick={start}>
          {t("start")}
        </Button>
      </div>
    );
  }

  if (step === "DONE" && result) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-4 md:p-8">
        <Card className={cn("border-t-8", result.passed ? "border-t-success" : "border-t-attention")}>
          <CardHeader className="text-center">
            {result.passed ? (
              <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
            ) : (
              <XCircle className="mx-auto h-12 w-12 text-attention" />
            )}
            <CardTitle className="text-2xl">{result.passed ? t("passed") : t("notYet")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-base">
            <ScoreLine label={t("partScore", { juz: result.juzNumber })} value={result.currentPartScore} />
            {result.cumulativeScore !== null && <ScoreLine label={t("earlierScore")} value={result.cumulativeScore} />}
            <ScoreLine label={t("finalScore")} value={result.finalScore} strong />
            <p className="text-sm text-muted-foreground">{t("scoredByServer")}</p>
          </CardContent>
        </Card>
        <Button asChild className="h-12 w-full">
          <Link href={`/exams/${studentId}/${result.juzNumber}`}>{t("toCard")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{t("examOf", { juz: juz ?? 0 })}</h1>
        <Button variant="ghost" onClick={() => setStep("SETUP")}>
          {tCommon("back")}
        </Button>
      </div>

      {hints && (hints.weakest.length > 0 || hints.stumbles.length > 0) && (
        <Card className="border-info/40">
          <CardContent className="space-y-2 p-4 text-sm">
            {hints.weakest.length > 0 && (
              <div className="space-y-1">
                <p className="font-semibold">{t("weakestTitle")}</p>
                <div className="flex flex-wrap gap-2">
                  {hints.weakest.map((p) => (
                    <Button key={p.page} variant="outline" className="h-9" onClick={() => takeWeakPage(p.page)}>
                      {t("page", { page: p.page })}
                    </Button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">{t("weakestHint")}</p>
              </div>
            )}
            {hints.stumbles.length > 0 && (
              <p>
                <span className="font-semibold">{t("stumblesTitle")}</span>{" "}
                {joinList(
                  hints.stumbles.map((s) => t("stumble", { page: s.page, mistakes: s.mistakes })),
                  locale,
                )}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {questions.map((q, i) => (
        <QuestionCard
          key={q.key}
          number={questions.filter((x, j) => j <= i && x.juzNumber === q.juzNumber).length}
          question={q}
          canRemove={q.type === ExamQuestionType.CURRENT_PART && questions.filter((x) => x.type === q.type).length > 1}
          onChange={(change) => update(q.key, change)}
          onRemove={() => setQuestions((qs) => qs.filter((x) => x.key !== q.key))}
          onMark={() => setMarking(q.key)}
        />
      ))}

      <Button variant="outline" className="h-11 w-full" onClick={() => juz && setQuestions((qs) => [...qs, newQuestion(ExamQuestionType.CURRENT_PART, juz)])}>
        <Plus className="me-1 h-4 w-4" />
        {t("addQuestion")}
      </Button>

      <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("notesPlaceholder")} />
      {!ready && <p className="text-sm text-muted-foreground">{t("needPages")}</p>}
      <Button className="h-12 w-full text-lg" disabled={!ready || submit.isPending} onClick={send}>
        {submit.isPending ? t("sending") : t("send")}
      </Button>

      <Sheet open={!!markingQuestion} onOpenChange={(open) => !open && setMarking(null)}>
        <SheetContent side="bottom" className="h-[95vh] overflow-y-auto px-3 sm:px-6">
          {markingQuestion && markingQuestion.fromPage !== null && markingQuestion.toPage !== null && (
            <>
              <SheetHeader>
                <SheetTitle>{t("markTitle")}</SheetTitle>
                <SheetDescription>{t("markDescription")}</SheetDescription>
              </SheetHeader>
              <div className="mt-4">
                <ExamQuestionMushaf
                  fromPage={markingQuestion.fromPage}
                  toPage={markingQuestion.toPage}
                  words={markingQuestion.words}
                  onChange={(words) => update(markingQuestion.key, { words })}
                />
              </div>
              <Button className="mt-4 h-12 w-full" onClick={() => setMarking(null)}>
                {t("doneMarking")}
              </Button>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function BackLink({ studentId, label }: { studentId: string; label: string }) {
  return (
    <Button variant="ghost" asChild>
      <Link href={`/exams/${studentId}`}>
        <ArrowRight className="me-1 h-4 w-4" />
        {label}
      </Link>
    </Button>
  );
}

function JuzGrid({
  selected,
  disabled = [],
  onPick,
  label,
}: {
  selected: number[];
  disabled?: number[];
  onPick: (juz: number) => void;
  label: (juz: number) => string;
}) {
  return (
    <div className="grid grid-cols-6 gap-2">
      {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => (
        <Button
          key={j}
          variant={selected.includes(j) ? "default" : "outline"}
          disabled={disabled.includes(j)}
          aria-label={label(j)}
          aria-pressed={selected.includes(j)}
          className="h-11"
          onClick={() => onPick(j)}
        >
          {j}
        </Button>
      ))}
    </div>
  );
}

function QuestionCard({
  number,
  question,
  canRemove,
  onChange,
  onRemove,
  onMark,
}: {
  number: number;
  question: Question;
  canRemove: boolean;
  onChange: (change: Partial<Question>) => void;
  onRemove: () => void;
  onMark: () => void;
}) {
  const t = useTranslations("ExamLab");
  const { from, to } = juzPageRange(question.juzNumber);
  const pages = useMemo(() => Array.from({ length: to - from + 1 }, (_, i) => from + i), [from, to]);
  const earlier = question.type === ExamQuestionType.CUMULATIVE;

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <p className="font-semibold">
            {earlier ? t("earlierQuestion", { juz: question.juzNumber }) : t("question", { number, juz: question.juzNumber })}
          </p>
          {canRemove && (
            <Button variant="ghost" className="h-9 text-muted-foreground" onClick={onRemove} aria-label={t("removeQuestion")}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <PagePicker
            label={t("fromPage")}
            value={question.fromPage}
            pages={pages}
            onChange={(p) => {
              const to = question.toPage !== null && question.toPage >= p ? question.toPage : p;
              onChange({ fromPage: p, toPage: to, words: question.words.filter((w) => w.pageNumber >= p && w.pageNumber <= to) });
            }}
          />
          <PagePicker
            label={t("toPage")}
            value={question.toPage}
            pages={pages.filter((p) => question.fromPage === null || p >= question.fromPage)}
            onChange={(p) => onChange({ toPage: p, words: question.words.filter((w) => w.pageNumber <= p) })}
          />
        </div>
        <Input
          value={question.text}
          maxLength={200}
          onChange={(e) => onChange({ text: e.target.value })}
          placeholder={t("questionTextPlaceholder")}
          aria-label={t("questionTextPlaceholder")}
        />
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {question.fromPage === null ? t("pickPagesFirst") : t("mistakesMarked", { count: question.words.length })}
          </p>
          <Button variant="outline" className="h-11" disabled={question.fromPage === null} onClick={onMark}>
            {t("markOnMushaf")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function PagePicker({
  label,
  value,
  pages,
  onChange,
}: {
  label: string;
  value: number | null;
  pages: number[];
  onChange: (page: number) => void;
}) {
  const t = useTranslations("ExamLab");
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <Select value={value === null ? undefined : String(value)} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger className="h-11" aria-label={label}>
          <SelectValue placeholder={t("choosePage")} />
        </SelectTrigger>
        <SelectContent>
          {pages.map((p) => (
            <SelectItem key={p} value={String(p)}>
              {t("page", { page: p })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function ScoreLine({ label, value, strong = false }: { label: string; value: number | null; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between", strong && "border-t pt-3 text-lg font-bold")}>
      <span>{label}</span>
      <span className="font-mono">{value ?? "-"}</span>
    </div>
  );
}
