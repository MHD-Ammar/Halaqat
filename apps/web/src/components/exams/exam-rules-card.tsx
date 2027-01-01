"use client";

/**
 * The mosque's exam rules in the admin settings: how many points each kind
 * of mistake takes off, the pass marks, and whether exams test earlier parts.
 * Exams already finished keep their scores.
 */

import { type ExamRules, MistakeType } from "@halaqat/types";
import { ClipboardCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks";
import { useErrorToast } from "@/hooks/use-error-toast";
import { useExamRules, useSaveExamRules } from "@/hooks/use-exam-lab";

const TYPES = [MistakeType.MEMORIZATION, MistakeType.TASHKEEL, MistakeType.TAJWEED] as const;

export function ExamRulesCard() {
  const t = useTranslations("ExamRules");
  const tCommon = useTranslations("Common");
  const { toast } = useToast();
  const showError = useErrorToast();
  const { data, isLoading, isError, refetch } = useExamRules();
  const save = useSaveExamRules();
  const [rules, setRules] = useState<ExamRules | null>(null);

  useEffect(() => {
    if (data) setRules(data);
  }, [data]);

  const number = (value: string, min: number, max: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  };

  const onSave = async () => {
    if (!rules) return;
    try {
      await save.mutateAsync(rules);
      toast({ title: tCommon("success"), description: t("saved") });
    } catch (error) {
      showError(error, t("saveFailed"));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5" />
          {t("title")}
        </CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : isError || !rules ? (
          <div className="flex items-center justify-between gap-2">
            <p className="text-muted-foreground">{t("loadError")}</p>
            <Button variant="outline" onClick={() => refetch()}>
              {t("retry")}
            </Button>
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {TYPES.map((type) => (
                <div key={type} className="space-y-1">
                  <Label htmlFor={`deduction-${type}`}>{t(`deduction.${type}`)}</Label>
                  <Input
                    id={`deduction-${type}`}
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min={0}
                    max={20}
                    value={rules.deductions[type]}
                    onChange={(e) => setRules({ ...rules, deductions: { ...rules.deductions, [type]: number(e.target.value, 0, 20) } })}
                  />
                </div>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="part-pass">{t("partPassScore")}</Label>
                <Input
                  id="part-pass"
                  type="number"
                  min={0}
                  max={100}
                  value={rules.partPassScore}
                  onChange={(e) => setRules({ ...rules, partPassScore: Math.round(number(e.target.value, 0, 100)) })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="exam-pass">{t("examPassScore")}</Label>
                <Input
                  id="exam-pass"
                  type="number"
                  min={0}
                  max={100}
                  value={rules.examPassScore}
                  onChange={(e) => setRules({ ...rules, examPassScore: Math.round(number(e.target.value, 0, 100)) })}
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <Label htmlFor="cumulative">{t("cumulative")}</Label>
                <p className="text-sm text-muted-foreground">{t("cumulativeHint")}</p>
              </div>
              <Switch
                id="cumulative"
                checked={rules.cumulativeEnabled}
                onCheckedChange={(checked) => setRules({ ...rules, cumulativeEnabled: checked })}
              />
            </div>
            <p className="text-sm text-muted-foreground">{t("keptScores")}</p>
            <Button className="h-11" onClick={onSave} disabled={save.isPending}>
              {tCommon("save")}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
