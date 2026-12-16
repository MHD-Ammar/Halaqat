"use client";

import type { FormQuestion } from "@halaqat/types";
import { CheckCircle2, ChevronRight, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, Suspense } from "react";
import Confetti from "react-confetti";

import { DynamicFormRenderer } from "@/components/ramadan/dynamic-form-renderer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useActiveCampaign,
  useDailyChallengeCircles,
  useDailyChallengeStudentInfo,
  useDailyChallengeStudents,
  useDailyChallengeSubmit,
  type SubmitChallengeResponse,
} from "@/hooks/use-daily-challenge";
import { useToast } from "@/hooks/use-toast";
import { Link } from "@/i18n/routing";
import { getApiErrorMessage } from "@/lib/api-error";



function RamadanContent() {
  const t = useTranslations("DailyChallengeForm");
  const tErr = useTranslations("ApiErrors");
  const { toast } = useToast();

  // Queries - fetch active campaign config from API (no local RAMADAN_FORM)
  const { data: activeCampaign, isLoading: isLoadingCampaign } = useActiveCampaign();

  // Derive form questions from active campaign
  const formQuestions: FormQuestion[] = (() => {
    const q = activeCampaign?.config?.questions;
    if (!q) return [];
    
    if (Array.isArray(q)) {
      return q as FormQuestion[];
    }
    
    if (typeof q === "object") {
      return Object.entries(q).map(
        ([id, v]) => ({ ...(v as Record<string, unknown>), id } as FormQuestion),
      );
    }
    
    return [];
  })();

  const campaignId = activeCampaign?.campaignId ?? undefined;

  // State
  const [step, setStep] = useState<"CIRCLE" | "STUDENT" | "FORM" | "SUCCESS">(
    "CIRCLE",
  );
  const [circleId, setCircleId] = useState<string | null>(null);
  const [studentId, setStudentId] = useState<string | null>(null);
  const [submissionResult, setSubmissionResult] = useState<SubmitChallengeResponse | null>(null);

  // Queries
  const { data: circles, isLoading: loadingCircles } =
    useDailyChallengeCircles();
  const { data: students, isLoading: loadingStudents } =
    useDailyChallengeStudents(circleId);
  const { data: studentInfo } =
    useDailyChallengeStudentInfo(studentId, campaignId || "ramadan");
  const submitMutation = useDailyChallengeSubmit();

  // Handlers
  const handleCircleSelect = (id: string) => {
    setCircleId(id);
    setStep("STUDENT");
  };

  const handleStudentSelect = (id: string) => {
    setStudentId(id);
    setStep("FORM");
  };

  const handleSubmit = (data: Record<string, unknown>) => {
    if (!studentId) return;

    submitMutation.mutate(
      {
        studentId,
        submissionData: data,
        campaignId: campaignId ?? undefined,
      },
      {
        onSuccess: (result) => {
          setSubmissionResult(result);
          setStep("SUCCESS");
        },
        onError: (err: unknown) => {
          toast({ variant: "destructive", title: t("submitFailed"), description: getApiErrorMessage(err, tErr) });
        },
      },
    );
  };

  // Back to the same circle's students, so the teacher can record the next one
  const handleNextStudent = () => {
    setStep("STUDENT");
    setStudentId(null);
    setSubmissionResult(null);
  };

  // --- Renders ---

  if (step === "CIRCLE") {
    return (
      <Card className="bg-background/95 backdrop-blur shadow-xl border-0">
        <CardHeader>
          <CardTitle className="text-center text-2xl">{t("chooseCircle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {loadingCircles ? (
            <div className="text-center p-8">{t("loading")}</div>
          ) : (
            <div className="grid gap-3">
              {circles?.map((circle) => (
                <Button
                  key={circle.id}
                  variant="outline"
                  className="h-16 text-lg justify-between px-6 border-2 hover:border-primary/50 hover:bg-primary/5"
                  onClick={() => handleCircleSelect(circle.id)}
                >
                  {circle.name}
                  <ChevronRight className="w-5 h-5 text-muted-foreground" />
                </Button>
              ))}
              {circles?.length === 0 && (
                <p className="text-center text-muted-foreground">
                  {t("noCircles")}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (step === "STUDENT") {
    return (
      <Card className="bg-background/95 backdrop-blur shadow-xl border-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setStep("CIRCLE")}
              className="px-0 w-8 h-8"
            >
              <ChevronRight className="rotate-180 w-5 h-5" />
            </Button>
            {t("chooseStudent")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Select onValueChange={handleStudentSelect}>
              <SelectTrigger className="h-14 text-lg">
                <SelectValue placeholder={t("searchStudent")} />
              </SelectTrigger>
              <SelectContent>
                {students?.map((s) => (
                  <SelectItem key={s.id} value={s.id} className="h-12 text-lg">
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {loadingStudents && (
              <p className="text-center text-muted-foreground">
                {t("loadingStudents")}
              </p>
            )}
            
            <p className="text-xs text-muted-foreground text-center mt-4">
               {t("checkStudent")}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (step === "SUCCESS") {
    return (
      <div className="fixed inset-0 bg-background/95 flex flex-col items-center justify-center p-4 z-50">
        <Confetti numberOfPieces={200} recycle={false} />
        
        <Card className="w-full max-w-md border-2 border-primary/20 shadow-2xl animate-in zoom-in-95 duration-500">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-4">
              <CheckCircle2 className="w-10 h-10 text-green-600" />
            </div>
            <CardTitle className="text-3xl text-primary font-bold">
              {t("successTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-center space-y-6">
            <div className="space-y-2">
              <p className="text-muted-foreground text-lg">
                {t("successText", { name: studentInfo?.name ?? "" })}
              </p>
              <div className="flex items-center justify-center gap-2 text-2xl font-bold text-amber-500">
                <span>{t("points", { xp: submissionResult?.xpEarned ?? 0 })}</span>
              </div>
            </div>

            <div className="bg-muted/50 p-4 rounded-xl flex items-center justify-between">
               <span className="text-muted-foreground">{t("currentStreak")}</span>
               <div className="flex items-center gap-2 font-bold text-xl">
                 🔥 {t("days", { count: submissionResult?.streak ?? 1 })}
               </div>
            </div>

            {(submissionResult?.shieldsUsed ?? 0) > 0 && (
              <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">
                {t("shieldsUsed", { count: submissionResult?.shieldsUsed ?? 0, left: submissionResult?.streakShields ?? 0 })}
              </p>
            )}
            {submissionResult?.shieldEarned && (
              <p className="text-sm font-semibold text-green-600 dark:text-green-400">
                {t("shieldEarned", { left: submissionResult.streakShields })}
              </p>
            )}

            <div className="grid gap-3 pt-4">
              <Button className="w-full h-12 text-lg" variant="default" onClick={handleNextStudent}>
                {t("nextStudent")}
              </Button>
              <Link href="/ramadan/leaderboard">
                <Button className="w-full h-12 text-lg" variant="outline">
                  <Trophy className="me-2 w-5 h-5" />
                  {t("leaderboard")}
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ALREADY SUBMITTED STATE
  if (studentInfo?.hasSubmittedToday) {
    return (
      <Card className="bg-background/95 backdrop-blur shadow-xl border-0 animate-in fade-in zoom-in-95 duration-500">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto w-20 h-20 bg-amber-100 rounded-full flex items-center justify-center mb-4">
            <CheckCircle2 className="w-10 h-10 text-amber-600" />
          </div>
          <CardTitle className="text-2xl text-primary font-bold">
            {studentInfo.name}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-center space-y-6">
          <div className="space-y-2">
            <p className="text-muted-foreground text-lg">
              {t("alreadyRecorded")}
            </p>
          </div>

          <div className="bg-muted/50 p-4 rounded-xl flex items-center justify-between">
            <span className="text-muted-foreground">{t("currentStreak")}</span>
            <div className="flex items-center gap-2 font-bold text-xl">
              🔥 {t("days", { count: studentInfo.currentStreak })}
            </div>
          </div>

          <div className="grid gap-3 pt-4">
            <Link href="/ramadan/leaderboard">
              <Button className="w-full h-12 text-lg" variant="default">
                <Trophy className="me-2 w-5 h-5" />
                {t("leaderboard")}
              </Button>
            </Link>
            <Button
              variant="outline"
              className="w-full h-12"
              onClick={handleNextStudent}
            >
              {t("anotherStudent")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // FORM STEP - show form or loading/no-campaign states
  if (isLoadingCampaign) {
    return (
      <Card className="bg-background/95 backdrop-blur shadow-xl border-0">
        <CardContent className="py-12 text-center text-muted-foreground">
          {t("loadingChallenge")}
        </CardContent>
      </Card>
    );
  }

  if (formQuestions.length === 0) {
    return (
      <Card className="bg-background/95 backdrop-blur shadow-xl border-0">
        <CardContent className="py-12 text-center text-muted-foreground">
          {t("noCampaign")}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* User Info Header */}
      <div className="flex items-center justify-between bg-card/80 backdrop-blur p-4 rounded-xl border shadow-sm text-card-foreground">
        <div>
           <h2 className="font-bold text-lg">{studentInfo?.name}</h2>
           <p className="text-sm text-muted-foreground">
             {t("shieldsLeft", { count: studentInfo?.streakShields ?? 0 })}
           </p>
        </div>
        <div className="flex flex-col items-end">
           <span className="text-xs text-muted-foreground">{t("streak")}</span>
           <span className="font-bold text-amber-500 flex items-center gap-1">
             {studentInfo?.currentStreak || 0} 🔥
           </span>
        </div>
      </div>

      <DynamicFormRenderer
        questions={formQuestions}
        onSubmit={handleSubmit}
        isSubmitting={submitMutation.isPending}
      />
    </div>
  );
}

export default function RamadanPage() {
  return (
    <Suspense fallback={<div className="text-center p-8">…</div>}>
      <RamadanContent />
    </Suspense>
  );
}
