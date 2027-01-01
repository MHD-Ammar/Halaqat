"use client";

/**
 * First run, step 2: the teacher writes the circle's students, one name a line
 * (pasted from Excel or WhatsApp works too). They are added with the same call
 * as an admin's class list, and their login cards open once: the passwords
 * can't be shown again later.
 */

import { Loader2, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import { LoginCards, loginCardsOf } from "@/components/students/login-cards";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useImportStudents, type ImportedStudent } from "@/hooks/use-student-import";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "@/i18n/routing";
import { getApiErrorMessage } from "@/lib/api-error";

export default function SetupStudentsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const t = useTranslations("Setup");
  const tCommon = useTranslations("Common");
  const tErrors = useTranslations("ApiErrors");
  const importStudents = useImportStudents();

  const [circleId, setCircleId] = useState<string | null>(null);
  const [circleName, setCircleName] = useState("");
  const [text, setText] = useState("");
  const [created, setCreated] = useState<ImportedStudent[] | null>(null);

  useEffect(() => {
    const storedCircleId = sessionStorage.getItem("setup_circleId");
    if (!storedCircleId) {
      // No circle yet: back to the first step
      router.replace("/setup/welcome");
      return;
    }
    setCircleId(storedCircleId);
    setCircleName(sessionStorage.getItem("setup_circleName") ?? "");
  }, [router]);

  const names = useMemo(
    () => text.split("\n").map((line) => line.trim()).filter((line) => line.length > 0),
    [text],
  );
  const cards = useMemo(() => loginCardsOf(created ?? []), [created]);

  const finish = (count: number) => {
    sessionStorage.setItem("setup_studentCount", String(count));
    router.push("/setup/finish");
  };

  const add = async () => {
    if (!circleId || names.length === 0) return;
    try {
      const out = await importStudents.mutateAsync({ circleId, students: names.map((name) => ({ name })) });
      toast({ title: tCommon("success"), description: t("successMessage", { count: out.count }) });
      setCreated(out.created);
    } catch (error) {
      toast({ variant: "destructive", title: tCommon("error"), description: getApiErrorMessage(error, tErrors) });
    }
  };

  if (!circleId) {
    return (
      <Card className="shadow-xl">
        <CardContent className="py-12 text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="shadow-xl">
        <CardHeader className="space-y-2 text-center">
          <CardTitle className="flex items-center justify-center gap-2 text-2xl">
            <Users className="h-6 w-6" />
            {t("addStudentsTitle")}
          </CardTitle>
          {circleName && <CardDescription>{`${t("circleLabel")}: ${circleName}`}</CardDescription>}
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Textarea
              aria-label={t("bulkImportPlaceholder")}
              placeholder={t("bulkImportPlaceholder")}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={8}
              className="resize-none"
              disabled={importStudents.isPending || !!created}
            />
            <p className="text-xs text-muted-foreground">{t("bulkImportHint")}</p>
          </div>

          {names.length > 0 && (
            <div className="rounded-lg border bg-muted/50 p-3">
              <p className="mb-2 text-sm font-medium">
                {t("parsedNames")} ({names.length})
              </p>
              <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                {names.map((name, index) => (
                  <Badge key={index} variant="secondary">
                    {name}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <Button onClick={add} className="w-full" size="lg" disabled={names.length === 0 || !!created} busy={importStudents.isPending}>
            {t("continue")} ({names.length})
          </Button>
          <Button variant="ghost" onClick={() => finish(0)} className="w-full" disabled={importStudents.isPending || !!created}>
            {t("skip")}
          </Button>
        </CardContent>
      </Card>

      {created && <LoginCards circleName={circleName} cards={cards} onClose={() => finish(created.length)} />}
    </>
  );
}
