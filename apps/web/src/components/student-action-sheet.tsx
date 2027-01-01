"use client";

/**
 * StudentActionSheet Component
 *
 * A tabbed interface for interacting with students:
 * - Recitation Tab: 2-step wizard for recording page recitations
 * - Rewards Tab: Quick reward awarding using custom reward categories
 *
 * Shows Surah names next to page numbers in the review list.
 */

import { RecitationType, RecitationQuality } from "@halaqat/types";
import {
  Loader2,
  Check,
  ChevronRight,
  ArrowLeft,
  BookOpen,
  BookOpenText,
  Gift,
  AlertTriangle,
} from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { useState, useMemo, useRef } from "react";

import { MushafAssessor } from "@/components/mushaf";
import { PlanDialog } from "@/components/plans/plan-dialog";
import { pageRuns } from "@/components/plans/plan-format";
import { PlanLines } from "@/components/plans/plan-lines";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetFooter,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToastAction } from "@/components/ui/toast";
import type { PlanToday } from "@/hooks/use-memorization-plan";
import {
  useRecordRecitation,
  type PageDetail,
} from "@/hooks/use-record-recitation";
import {
  useSurahsWithPages,
  findSurahForPage,
} from "@/hooks/use-surahs-with-pages";
import {
  useTeacherRewards,
  useAwardReward,
  useTeacherBudget,
  useAddManualPoints,
  type AwardByRuleDto,
} from "@/hooks/use-teacher-rewards";
import { useToast } from "@/hooks/use-toast";
import { extractApiMessage, getApiErrorMessage } from "@/lib/api-error";
import { heldForResend, savedEarlier, unconfirmedMessage } from "@/lib/form-save";
import { localizedText } from "@/lib/utils";

interface StudentActionSheetProps {
  student: {
    id: string;
    name: string;
  };
  sessionId: string;
  circleId: string;
  /** The student's plan for today (next lesson, due review), when the circle's plans are loaded */
  plan?: PlanToday;
  children: React.ReactNode;
}

type WizardStep = "INPUT" | "REVIEW";

export function StudentActionSheet({
  student,
  sessionId,
  plan,
  children,
}: StudentActionSheetProps) {
  const { toast } = useToast();
  const recordRecitation = useRecordRecitation();
  const { data: surahs } = useSurahsWithPages();
  const { data: rewardRules = [], isLoading: isLoadingRules } = useTeacherRewards();
  const { data: budget } = useTeacherBudget(sessionId);
  const awardReward = useAwardReward();
  const addManualPoints = useAddManualPoints();
  const t = useTranslations("StudentAction");
  const tCommon = useTranslations("Common");
  const tErr = useTranslations("ApiErrors");
  const locale = useLocale();
  const dir = locale === "ar" ? "rtl" : "ltr";

  /**
   * Quality configuration with colors
   */
  const QUALITY_OPTIONS = useMemo(
    () => [
      {
        value: RecitationQuality.EXCELLENT,
        label: t("excellent"),
        shortLabel: t("excellentShort"),
        color: "bg-emerald-500 hover:bg-emerald-600 text-white",
        selectedColor: "ring-2 ring-emerald-500 ring-offset-2",
        badgeColor: "bg-emerald-100 text-emerald-700",
      },
      {
        value: RecitationQuality.VERY_GOOD,
        label: t("veryGood"),
        shortLabel: t("veryGoodShort"),
        color: "bg-green-500 hover:bg-green-600 text-white",
        selectedColor: "ring-2 ring-green-500 ring-offset-2",
        badgeColor: "bg-green-100 text-green-700",
      },
      {
        value: RecitationQuality.GOOD,
        label: t("good"),
        shortLabel: t("goodShort"),
        color: "bg-blue-500 hover:bg-blue-600 text-white",
        selectedColor: "ring-2 ring-blue-500 ring-offset-2",
        badgeColor: "bg-blue-100 text-blue-700",
      },
      // {
      //   value: RecitationQuality.ACCEPTABLE,
      //   label: t("acceptable"),
      //   shortLabel: t("acceptableShort"),
      //   color: "bg-yellow-500 hover:bg-yellow-600 text-white",
      //   selectedColor: "ring-2 ring-yellow-500 ring-offset-2",
      //   badgeColor: "bg-yellow-100 text-yellow-700",
      // },
      {
        value: RecitationQuality.POOR,
        label: t("notAccepted"),
        shortLabel: t("notAcceptedShort"),
        color: "bg-red-500 hover:bg-red-600 text-white",
        selectedColor: "ring-2 ring-red-500 ring-offset-2",
        badgeColor: "bg-red-100 text-red-700",
      },
    ],
    [t],
  );

  // Wizard state
  const [step, setStep] = useState<WizardStep>("INPUT");
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"recitation" | "mushaf" | "rewards">("recitation");
  // (once opened, the Mushaf stays mounted behind other tabs, so its marks outlast a look at another tab)
  const [mushafOpened, setMushafOpened] = useState(false);
  // (the Mushaf holds marks or a save: a recitation saved beside it leaves the sheet open)
  const [mushafBusy, setMushafBusy] = useState(false);
  const mushafBusyNow = useRef(false);
  mushafBusyNow.current = mushafBusy;

  // Step 1: Range input state
  const [startPage, setStartPage] = useState<number | "">("");
  const [endPage, setEndPage] = useState<number | "">("");
  const [globalQuality, setGlobalQuality] = useState<RecitationQuality>(
    RecitationQuality.EXCELLENT,
  );
  const [lessonType, setLessonType] = useState<RecitationType>(
    RecitationType.NEW_LESSON,
  );

  const [planOpen, setPlanOpen] = useState(false);
  const tPlan = useTranslations("Plan");

  /** Fill the page range (and lesson type) from the plan's lesson or one run of its review */
  const fillFromPlan = (from: number, to: number, type: RecitationType) => {
    setStartPage(from);
    setEndPage(to);
    setLessonType(type);
  };

  // Step 2: Page details state (with individual quality overrides)
  const [pageDetails, setPageDetails] = useState<PageDetail[]>([]);

  // Rewards tab state
  const [selectedRule, setSelectedRule] = useState<number | null>(null);
  const [customAmount, setCustomAmount] = useState<number>(0);
  // (the custom entry open now, read when an award comes back)
  const entryNow = useRef({ rule: selectedRule, amount: customAmount });
  entryNow.current = { rule: selectedRule, amount: customAmount };
  // (an award that wasn't confirmed is held for pressing again, also after a reload: that press sends the
  // same award, so the budget read back, which may already count it, doesn't block it)
  // (read once a render; a rule's held award by its amount, or the first held for that rule)
  const heldRewards = isOpen
    ? (heldForResend("reward") as Partial<AwardByRuleDto>[]).filter(
        (award) => award.studentId === student.id && award.sessionId === sessionId,
      )
    : [];
  const rewardHeld = (ruleId: number, amount?: number) =>
    heldRewards.find((award) => award.ruleId === ruleId && (amount === undefined || (award.customAmount ?? 0) === amount));
  // (an award being sent: a second tap before the screen catches up waits for its answer)
  const awardSending = useRef(false);
  // (a recitation that wasn't confirmed: its pages wait still until it's pressed again, so that press
  // sends the same recitation; its answer, a refusal or closing the sheet lets them go)
  const [recitationHeld, setRecitationHeld] = useState(false);
  const savingRecitation = useRef(false);
  // (counts resets of the form: a recitation answered after the sheet was reset leaves the new entry alone)
  const formVersion = useRef(0);
  // (counts award presses: an award coming back clears the spinner only if no press came after it)
  const lastAwardPress = useRef(0);
  // (awards whose undo is on its way or done: each award is undone once, and others meanwhile still can be)
  const undoing = useRef(new Set<string>());
  const [awardingRuleId, setAwardingRuleId] = useState<number | null>(null);

  // Reset form
  /** Clears the recitation entry, leaving the rest of the sheet as it is */
  const resetRecitationEntry = () => {
    setStep("INPUT");
    setStartPage("");
    setEndPage("");
    setGlobalQuality(RecitationQuality.EXCELLENT);
    setLessonType(RecitationType.NEW_LESSON);
    setPageDetails([]);
    setRecitationHeld(false);
  };

  const resetForm = () => {
    setActiveTab("recitation");
    setStep("INPUT");
    setStartPage("");
    setEndPage("");
    setGlobalQuality(RecitationQuality.EXCELLENT);
    setLessonType(RecitationType.NEW_LESSON);
    setPageDetails([]);
    setSelectedRule(null);
    setCustomAmount(0);
    setAwardingRuleId(null);
    setRecitationHeld(false);
    setMushafOpened(false);
    formVersion.current += 1;
  };

  // Helper for handling numeric input
  const handleNumericInput = <T extends number | "">(
    value: string,
    setter: (value: T | number) => void,
    emptyValue: T,
  ) => {
    if (value === "" || /^\d+$/.test(value)) {
      setter(value === "" ? emptyValue : parseInt(value, 10));
    }
  };

  // Handle open change
  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (!open) {
      resetForm();
    }
  };

  // Validate step 1
  const isStep1Valid = useMemo(() => {
    if (startPage === "" || endPage === "") return false;
    if (startPage < 1 || startPage > 604) return false;
    if (endPage < 1 || endPage > 604) return false;
    if (endPage < startPage) return false;
    return true;
  }, [startPage, endPage]);

  // Handle Next button (go to review step)
  const handleNext = () => {
    if (!isStep1Valid) return;

    // Generate page details array from range
    const pages: PageDetail[] = [];
    for (let page = startPage as number; page <= (endPage as number); page++) {
      pages.push({
        pageNumber: page,
        quality: globalQuality,
        type: lessonType,
      });
    }

    setPageDetails(pages);
    setStep("REVIEW");
  };

  // Handle Back button (go back to input step)
  const handleBack = () => {
    setStep("INPUT");
  };

  // Update individual page quality
  const updatePageQuality = (
    pageNumber: number,
    quality: RecitationQuality,
  ) => {
    setPageDetails((prev) =>
      prev.map((p) => (p.pageNumber === pageNumber ? { ...p, quality } : p)),
    );
  };

  // Handle Save All
  const handleSaveAll = async () => {
    if (pageDetails.length === 0) return;
    if (!student.id || student.id === "undefined") {
      toast({
        variant: "destructive",
        title: tCommon("error"),
        description: "Invalid Student ID",
      });
      return;
    }
    if (!sessionId || sessionId === "undefined") {
      toast({
        variant: "destructive",
        title: tCommon("error"),
        description: "Invalid Session ID",
      });
      return;
    }

    if (savingRecitation.current) return;
    savingRecitation.current = true;
    const version = formVersion.current;
    try {
      const result = await recordRecitation.mutateAsync({
        studentId: student.id,
        sessionId,
        details: pageDetails,
      });

      // (given back from the earlier save: those pages were that save, so the sheet closes as on any save)
      toast(
        savedEarlier(result)
          ? { title: tCommon("savedEarlierTitle"), description: tCommon("savedEarlierDone") }
          : {
              title: t("recitationRecorded"),
              description: t("recitationSavedDescription", {
                pageCount: result.pageCount,
                points: result.totalPointsAwarded,
              }),
            },
      );

      // (closed only if it still shows this recitation: a sheet reset meanwhile holds a new entry)
      // (with Mushaf marks or a Mushaf save held beside it, only the recitation entry clears)
      if (formVersion.current === version) {
        if (mushafBusyNow.current) resetRecitationEntry();
        else handleOpenChange(false);
      }
    } catch (error) {
      if (formVersion.current === version) setRecitationHeld(unconfirmedMessage(error) === "saveUnconfirmed");
      toast({
        title: tCommon("error"),
        // (no answer: saving again sends the same recitation, recorded once; unsettled: check first)
        description: unconfirmedText(error) ?? getApiErrorMessage(error, tErr),
        variant: "destructive",
      });
    } finally {
      savingRecitation.current = false;
    }
  };

  /** What a save that wasn't confirmed says (pressing again is safe, or check first), or null for any other failure */
  const unconfirmedText = (error: unknown) => {
    const message = unconfirmedMessage(error);
    return message ? tCommon(message) : null;
  };

  // Handle awarding a reward
  const handleAwardReward = async (
    ruleId: number,
    isCustomEntry: boolean,
    maxCustomValue: number | null,
    customAmountOverride?: number 
  ) => {
    if (!sessionId || sessionId === "undefined") {
      toast({
        variant: "destructive",
        title: tCommon("error"),
        description: "Invalid Session ID",
      });
      return;
    }

    // For custom entry rules, show input first
    if (isCustomEntry && selectedRule !== ruleId) {
      setSelectedRule(ruleId);
      // (an award of this rule held for pressing again opens with its amount)
      setCustomAmount(rewardHeld(ruleId)?.customAmount ?? 0);
      return;
    }

    // Validate custom amount
    if (isCustomEntry) {
      if (customAmount <= 0) {
        toast({
          variant: "destructive",
          title: tCommon("error"),
          description: t("rewardsTab.enterAmount"),
        });
        return;
      }
      // (an award held for pressing again goes as it was sent, and the server judges it)
      if (maxCustomValue && customAmount > maxCustomValue && !rewardHeld(ruleId, customAmount)) {
        toast({
          variant: "destructive",
          title: tCommon("error"),
          description: t("rewardsTab.exceedsMax", { max: maxCustomValue }),
        });
        return;
      }
    }

    if (awardSending.current) return;
    awardSending.current = true;
    setAwardingRuleId(ruleId);
    const press = ++lastAwardPress.current;

    const finalAmount = customAmountOverride ?? (isCustomEntry ? customAmount : 0);
    
    const payload: AwardByRuleDto = {
      studentId: student.id,
      sessionId,
      ruleId,
    };

    if (finalAmount > 0) {
      payload.customAmount = finalAmount;
    }

    // (awaited on its own promise, so each award says how it ended, even beside another or after the sheet closed)
    void awardReward.mutateAsync(payload).then(
      (award) => {
        awardSending.current = false;
        const rule = rewardRules.find((r) => r.id === ruleId);
        // (what the server gave, which undo takes back exactly)
        const pointsAwarded = award.amount;

        toast({
          // (given back from the earlier award: nothing new was given, and it can still be undone)
          ...(savedEarlier(award)
            ? { title: tCommon("savedEarlierTitle"), description: tCommon("savedEarlierDone") }
            : {
                title: t("rewardsTab.awarded"),
                description: t("rewardsTab.awardedDesc", {
                  name: rule?.description || "",
                  points: pointsAwarded,
                }),
              }),
          action: (
            <ToastAction
              altText={tCommon("undo")}
              onClick={() => {
                // (a second tap on the same award's undo while the first is on its way does nothing)
                if (undoing.current.has(award.id)) return;
                undoing.current.add(award.id);
                const undoReason = t("rewardsTab.undoReason", { name: rule?.description ?? "" });
                // (awaited on its own promise, so each undo says how it ended, even beside another or after the sheet closed)
                void addManualPoints
                  .mutateAsync({
                    studentId: student.id,
                    sessionId,
                    amount: -pointsAwarded,
                    reason: undoReason,
                    undoes: award.id,
                  })
                  .then(
                    () => toast({ description: t("rewardsTab.undoSuccess") }),
                    // (the undo button is gone with its toast, so a doubtful undo is checked in the points history)
                    (error: unknown) => {
                      // (a doubtful undo isn't called failed: it may have gone through)
                      toast({
                        variant: "destructive",
                        ...(unconfirmedMessage(error)
                          ? { title: tCommon("error"), description: t("rewardsTab.undoUnsettled") }
                          : { title: t("rewardsTab.undoFailed"), description: getApiErrorMessage(error, tErr) }),
                      });
                      throw error;
                    },
                  )
                  // (undone, or perhaps undone: it stays blocked; refused outright, it may be tried again)
                  .catch((error: unknown) => {
                    if (!unconfirmedMessage(error)) undoing.current.delete(award.id);
                  });
              }}
            >
              {tCommon("undo")}
            </ToastAction>
          ),
        });
        if (lastAwardPress.current === press) setAwardingRuleId(null);
        // (an award given back from the earlier one was that award, so the entry clears as on any award)
        // (only while the entry still holds what this press sent: one changed meanwhile stays as typed)
        if (isCustomEntry && entryNow.current.rule === ruleId && entryNow.current.amount === finalAmount) {
          setCustomAmount(0);
          setSelectedRule(null);
        }
      },
      (error: unknown) => {
        awardSending.current = false;
        const unconfirmed = unconfirmedText(error);
        if (unconfirmed) {
          toast({ variant: "destructive", title: tCommon("error"), description: unconfirmed });
          if (lastAwardPress.current === press) setAwardingRuleId(null);
          return;
        }
        // (the weekly budget has its own line; anything else, offline included, says why in the screen's language)
        toast({
          variant: "destructive",
          title: tCommon("error"),
          description: extractApiMessage(error, true)?.includes("weekly manual points limit")
            ? t("rewardsTab.budgetExceededError")
            : getApiErrorMessage(error, tErr),
        });
        if (lastAwardPress.current === press) setAwardingRuleId(null);
      },
    );
  };

  /**
   * Get surah name for a page number
   */
  const getSurahName = (pageNumber: number): string => {
    const surah = findSurahForPage(surahs, pageNumber);
    return localizedText(locale, surah?.nameEnglish, surah?.nameArabic);
  };

  return (
    <Sheet open={isOpen} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent
        side="bottom"
        className={
          // The Mushaf assessor wants maximum vertical space, so when that tab
          // is active we expand the sheet to (almost) full screen. The other
          // tabs keep the comfortable 90dvh.
          `flex flex-col p-0 gap-0 overflow-hidden ${
            activeTab === "mushaf" ? "h-[100dvh]" : "h-[90dvh]"
          }`
        }
        dir={dir}
      >
        {/* Header — compact on the Mushaf tab to give the page maximum room.
            The student name stays (small), the descriptive line is dropped
            there since the assessor UI is self-explanatory. */}
        <SheetHeader
          className={
            activeTab === "mushaf"
              ? "flex-none px-4 pt-3 pb-2"
              : "flex-none px-6 pt-5 pb-3"
          }
        >
          <SheetTitle
            className={
              activeTab === "mushaf"
                ? "flex items-center gap-2 text-base"
                : "flex items-center gap-2"
            }
          >
            <BookOpen className={activeTab === "mushaf" ? "h-4 w-4" : "h-5 w-5"} />
            {student.name}
          </SheetTitle>
          {activeTab !== "mushaf" && (
            <SheetDescription>
              {activeTab === "recitation"
                ? step === "INPUT"
                  ? t("enterPageRange")
                  : t("reviewPages", { count: pageDetails.length })
                : t("rewardsTab.description")}
            </SheetDescription>
          )}
        </SheetHeader>

        {/* Tabbed Interface */}
        <Tabs
          dir={dir}
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v as "recitation" | "mushaf" | "rewards");
            if (v === "mushaf") setMushafOpened(true);
          }}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="recitation" className="gap-2">
              <BookOpen className="h-4 w-4" />
              {t("recitationTab")}
            </TabsTrigger>
            <TabsTrigger value="mushaf" className="gap-2">
              <BookOpenText className="h-4 w-4" />
              {t("mushafTab")}
            </TabsTrigger>
            <TabsTrigger value="rewards" className="gap-2">
              <Gift className="h-4 w-4" />
              {t("rewardsTab.title")}
            </TabsTrigger>
          </TabsList>

          {/* Mushaf Assessor Tab Content */}
          <TabsContent value="mushaf" forceMount={mushafOpened || undefined} className="flex-1 min-h-0 flex flex-col overflow-hidden mt-0 data-[state=inactive]:hidden">
            <MushafAssessor
              student={student}
              sessionId={sessionId}
              onBusyChange={setMushafBusy}
            />
          </TabsContent>

          {/* Recitation Tab Content */}
          <TabsContent value="recitation" className="flex-1 min-h-0 flex flex-col overflow-hidden mt-0 data-[state=inactive]:hidden">
            {/* Step 1: Range Input */}
            {step === "INPUT" && (
              <div className="flex-1 space-y-6 p-4 overflow-auto">
                {/* The plan's lesson and review: one tap fills the pages */}
                {plan && (
                  <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <PlanLines today={plan} />
                      <Button variant="link" size="sm" className="h-auto p-0 shrink-0" onClick={() => setPlanOpen(true)}>
                        {plan.plan ? tPlan("edit") : tPlan("set")}
                      </Button>
                    </div>
                    {plan.plan && (
                      <div className="flex flex-wrap gap-2">
                        {plan.nextLesson && !plan.nextLesson.done && plan.nextLesson.pages.length > 0 && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              fillFromPlan(
                                Math.min(...plan.nextLesson!.pages),
                                Math.max(...plan.nextLesson!.pages),
                                RecitationType.NEW_LESSON,
                              )
                            }
                          >
                            {tPlan("useLesson")}
                          </Button>
                        )}
                        {pageRuns(plan.dueReview).map(([from, to]) => (
                          <Button
                            key={`${from}-${to}`}
                            variant="outline"
                            size="sm"
                            onClick={() => fillFromPlan(from, to, RecitationType.REVIEW)}
                          >
                            {tPlan("useReview", { pages: from === to ? `${from}` : `${from}–${to}` })}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Page Range */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="startPage">{t("startPage")}</Label>
                    <Input
                      id="startPage"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder={t("startPagePlaceholder")}
                      value={startPage}
                      onChange={(e) =>
                        handleNumericInput(e.target.value, setStartPage, "")
                      }
                      className="h-12 text-lg"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="endPage">{t("endPage")}</Label>
                    <Input
                      id="endPage"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder={t("endPagePlaceholder")}
                      value={endPage}
                      onChange={(e) =>
                        handleNumericInput(e.target.value, setEndPage, "")
                      }
                      className="h-12 text-lg"
                    />
                  </div>
                </div>

                {/* Page count indicator */}
                {isStep1Valid && (
                  <div className="text-center text-sm text-muted-foreground">
                    {t("pagesSelected", {
                      count: (endPage as number) - (startPage as number) + 1,
                    })}
                  </div>
                )}

                {/* Quality Selection */}
                <div className="space-y-2">
                  <Label>{t("quality")}</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {QUALITY_OPTIONS.map((option) => (
                      <Button
                        key={option.value}
                        type="button"
                        variant="outline"
                        size="sm"
                        className={`h-12 text-sm font-medium ${option.color} ${
                          globalQuality === option.value ? option.selectedColor : ""
                        }`}
                        onClick={() => setGlobalQuality(option.value)}
                      >
                        {option.label}
                      </Button>
                    ))}
                  </div>
                </div>

                {/* Lesson Type Toggle */}
                <div className="space-y-2">
                  <Label>{t("lessonType")}</Label>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant={
                        lessonType === RecitationType.NEW_LESSON
                          ? "default"
                          : "outline"
                      }
                      className="flex-1 h-12"
                      onClick={() => setLessonType(RecitationType.NEW_LESSON)}
                    >
                      {t("newLesson")}
                    </Button>
                    <Button
                      type="button"
                      variant={
                        lessonType === RecitationType.REVIEW ? "default" : "outline"
                      }
                      className="flex-1 h-12"
                      onClick={() => setLessonType(RecitationType.REVIEW)}
                    >
                      {t("review")}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: Review List with Surah Names */}
            {step === "REVIEW" && (
              <ScrollArea className="flex-1 py-4">
                <div className="space-y-3 pe-4">
                  {pageDetails.map((page) => {
                    const surahName = getSurahName(page.pageNumber);

                    return (
                      <div
                        key={page.pageNumber}
                        className="flex items-center justify-between p-3 rounded-lg border bg-card"
                      >
                        <div>
                          <div className="font-medium">
                            {tCommon("page")} {page.pageNumber}
                          </div>
                          {surahName && (
                            <div className="text-sm text-muted-foreground">
                              {surahName}
                            </div>
                          )}
                        </div>
                        <div className="flex gap-1">
                          {QUALITY_OPTIONS.map((option) => (
                            <Button
                              key={option.value}
                              type="button"
                              variant="ghost"
                              size="sm"
                              className={`h-8 px-2 text-xs ${
                                page.quality === option.value
                                  ? option.badgeColor + " font-semibold"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                              // (the pages wait still while their save is on its way)
                              disabled={recordRecitation.isPending || recitationHeld}
                              onClick={() =>
                                updatePageQuality(page.pageNumber, option.value)
                              }
                            >
                              {option.shortLabel}
                            </Button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            )}

            {/* Footer with Actions for Recitation Tab */}
            <SheetFooter className="flex-row gap-2 pt-4 border-t">
              {step === "INPUT" ? (
                <Button
                  className="flex-1 h-12"
                  disabled={!isStep1Valid}
                  onClick={handleNext}
                >
                  {tCommon("next")}
                  <ChevronRight className="ms-2 h-4 w-4" />
                </Button>
              ) : (
                <>
                  <Button variant="outline" className="h-12" disabled={recordRecitation.isPending || recitationHeld} onClick={handleBack}>
                    <ArrowLeft className="me-2 h-4 w-4" />
                    {tCommon("back")}
                  </Button>
                  <Button
                    className="flex-1 h-12"
                    disabled={recordRecitation.isPending}
                    onClick={handleSaveAll}
                  >
                    {recordRecitation.isPending ? (
                      <>
                        <Loader2 className="me-2 h-4 w-4 animate-spin" />
                        {tCommon("saving")}
                      </>
                    ) : (
                      <>
                        <Check className="me-2 h-4 w-4" />
                        {t("saveAll", { count: pageDetails.length })}
                      </>
                    )}
                  </Button>
                </>
              )}
            </SheetFooter>
          </TabsContent>

          {/* Rewards Tab Content */}
          <TabsContent value="rewards" className="flex-1 min-h-0 flex flex-col overflow-hidden mt-0 data-[state=inactive]:hidden">
            {/* Budget Indicator */}
            {budget && (
              <div className="px-4 py-2 bg-muted/30 border-b flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{t("rewardsTab.budget")}:</span>
                <div className="flex items-center gap-2">
                  <span className={`font-medium ${budget.remaining === 0 ? "text-red-600" : ""}`}>
                    {budget.used}/{budget.limit}
                  </span>
                  {budget.remaining === 0 && (
                    <span className="text-xs text-red-500 font-medium px-1.5 py-0.5 bg-red-100 rounded">
                      {t("rewardsTab.budgetExceeded")}
                    </span>
                  )}
                </div>
              </div>
            )}

            <ScrollArea className="flex-1 py-4">
              {isLoadingRules ? (
                <div className="flex items-center justify-center p-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : rewardRules.length === 0 ? (
                <div className="text-center p-8 text-muted-foreground">
                  <Gift className="h-12 w-12 mx-auto mb-2 opacity-30" />
                  <p>{t("rewardsTab.noRewards")}</p>
                  <p className="text-sm">{t("rewardsTab.noRewardsHint")}</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 p-4 pt-1">
                  {rewardRules.map((rule) => {
                    const isNegative = rule.points < 0;
                    const isBudgetBlocked = !isNegative && budget && budget.remaining === 0 && !rewardHeld(rule.id);
                    // (a custom award held for pressing again keeps its amount, so pressing again sends the same award)
                    const heldAmount = rule.isCustomEntry ? rewardHeld(rule.id)?.customAmount : undefined;
                    
                    return (
                      <div key={rule.id} className="space-y-2">
                        <Button
                          variant={selectedRule === rule.id ? "default" : "outline"}
                          className={`w-full h-auto flex-col py-4 px-3 ${
                            awardingRuleId === rule.id ? "opacity-50" : ""
                          } ${
                            isNegative 
                              ? "border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800 hover:border-red-300"
                              : ""
                          }`}
                          disabled={awardingRuleId !== null || awardReward.isPending || (isBudgetBlocked && !isNegative)}
                          onClick={() =>
                            handleAwardReward(rule.id, rule.isCustomEntry, rule.maxCustomValue)
                          }
                        >
                          {awardingRuleId === rule.id ? (
                            <Loader2 className="h-5 w-5 animate-spin mb-1" />
                          ) : isNegative ? (
                            <AlertTriangle className="h-5 w-5 mb-1 text-red-500" />
                          ) : (
                            <Gift className="h-5 w-5 mb-1" />
                          )}
                          <span className="text-sm font-medium line-clamp-2">
                            {rule.description}
                          </span>
                          <span className={`text-xs mt-1 ${isNegative ? "text-red-500 font-bold" : "opacity-70"}`}>
                            {rule.isCustomEntry
                              ? t("rewardsTab.upTo", { max: rule.maxCustomValue ?? 0 })
                              : `${rule.points > 0 ? "+" : ""}${rule.points} ${tCommon("points")}`}
                          </span>
                        </Button>

                        {/* Custom amount input */}
                        {rule.isCustomEntry && selectedRule === rule.id && (
                          <div className="flex gap-2">
                            <Input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              value={customAmount || ""}
                              disabled={heldAmount !== undefined}
                              onChange={(e) =>
                                handleNumericInput(e.target.value, setCustomAmount, 0)
                              }
                              placeholder={t("rewardsTab.pointsPlaceholder")}
                              className="h-10"
                            />
                            <Button
                              size="sm"
                              className="h-10 px-4 min-w-[3rem]"
                              disabled={
                                awardReward.isPending || 
                                customAmount <= 0 || 
                                (budget && customAmount > budget.remaining && !rewardHeld(rule.id, customAmount))
                              }
                              onClick={() =>
                                handleAwardReward(
                                  rule.id,
                                  true, // isCustomEntry
                                  rule.maxCustomValue,
                                  customAmount
                                )
                              }
                            >
                              {awardReward.isPending ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Check className="h-4 w-4" />
                              )}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </SheetContent>
      {plan && (
        <PlanDialog
          studentId={student.id}
          studentName={student.name}
          plan={plan.plan}
          open={planOpen}
          onOpenChange={setPlanOpen}
        />
      )}
    </Sheet>
  );
}
