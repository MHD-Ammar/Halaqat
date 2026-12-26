"use client";

/**
 * ImportStudentsDialog
 *
 * The admin adds a whole circle at once: upload an Excel or CSV class list
 * (or paste rows copied from Excel), check what was read, then add the
 * students and print their login cards.
 */

import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { LoginCards } from "@/components/students/login-cards";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCircles } from "@/hooks/use-circles";
import {
  fileToBase64,
  textToBase64,
  useImportStudents,
  usePreviewImport,
  type ImportedStudent,
  type ImportPreview,
} from "@/hooks/use-student-import";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { joinList } from "@/lib/utils";

/** Files the server reads, kept well under its request limit */
const MAX_FILE_BYTES = 70 * 1024;

export function ImportStudentsDialog() {
  const t = useTranslations("StudentImport");
  const locale = useLocale();
  const tErrors = useTranslations("ApiErrors");
  const { toast } = useToast();
  const { data: circles = [] } = useCircles();
  const preview = usePreviewImport();
  const importStudents = useImportStudents();

  const [open, setOpen] = useState(false);
  const [circleId, setCircleId] = useState("");
  const [pasted, setPasted] = useState("");
  const [result, setResult] = useState<ImportPreview | null>(null);
  const [created, setCreated] = useState<ImportedStudent[] | null>(null);
  const [showCards, setShowCards] = useState(false);

  const reset = () => {
    setPasted("");
    setResult(null);
    setCreated(null);
    setShowCards(false);
    preview.reset();
  };

  // The cards open over the page with the dialog closed (a modal dialog would
  // block their buttons); the one-time passwords stay until the cards close.
  const openCards = () => {
    setOpen(false);
    setShowCards(true);
  };

  const read = async (file: { fileName: string; contentBase64: string }) => {
    try {
      setResult(await preview.mutateAsync(file));
    } catch (error) {
      toast({ variant: "destructive", title: t("readFailed"), description: getApiErrorMessage(error, tErrors) });
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast({ variant: "destructive", title: t("readFailed"), description: t("tooLarge") });
      return;
    }
    await read({ fileName: file.name, contentBase64: await fileToBase64(file) });
  };

  const onImport = async () => {
    if (!result || !circleId) return;
    try {
      const out = await importStudents.mutateAsync({ circleId, students: result.rows });
      setCreated(out.created);
      toast({ title: t("imported", { count: out.count }) });
    } catch (error) {
      toast({ variant: "destructive", title: t("importFailed"), description: getApiErrorMessage(error, tErrors) });
    }
  };

  const circleName = circles.find((c) => c.id === circleId)?.name;
  // Kept between renders, so the QR codes aren't drawn again on every render
  const cards = useMemo(
    () => (created ?? []).map((s) => ({
        id: s.id,
        name: s.name,
        username: s.username,
        password: s.rawPassword,
        parentToken: s.parentToken,
        parentCode: s.parentCode,
      })),
    [created],
  );

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <FileSpreadsheet className="me-2 h-4 w-4" />
        {t("open")}
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          // Closing after an import shows the login cards: the passwords can't be shown again later
          if (!next && created) return openCards();
          setOpen(next);
          if (!next) reset();
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>

          {created ? (
            <div className="space-y-3 text-center">
              <p className="font-medium">{t("imported", { count: created.length })}</p>
              <p className="text-sm text-muted-foreground">{t("passwordsOnce")}</p>
              <Button onClick={openCards}>{t("printCards")}</Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("circle")}</label>
                <Select value={circleId} onValueChange={setCircleId}>
                  <SelectTrigger aria-label={t("circle")}>
                    <SelectValue placeholder={t("chooseCircle")} />
                  </SelectTrigger>
                  <SelectContent>
                    {circles.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label htmlFor="import-file" className="text-sm font-medium">
                  {t("file")}
                </label>
                <label
                  htmlFor="import-file"
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed p-4 text-sm text-muted-foreground hover:bg-muted"
                >
                  <Upload className="h-4 w-4" />
                  {t("chooseFile")}
                </label>
                <input
                  id="import-file"
                  type="file"
                  accept=".xlsx,.csv,.tsv,.txt"
                  className="sr-only"
                  onChange={(e) => {
                    void onFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <p className="text-xs text-muted-foreground">{t("fileHint")}</p>
              </div>

              <div className="space-y-2">
                <label htmlFor="import-paste" className="text-sm font-medium">
                  {t("paste")}
                </label>
                <Textarea
                  id="import-paste"
                  rows={4}
                  value={pasted}
                  onChange={(e) => setPasted(e.target.value)}
                  placeholder={t("pastePlaceholder")}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!pasted.trim() || preview.isPending}
                  onClick={() => read({ fileName: "pasted.tsv", contentBase64: textToBase64(pasted) })}
                >
                  {t("readPasted")}
                </Button>
              </div>

              {preview.isPending && <Loader2 className="mx-auto h-5 w-5 animate-spin" />}

              {result && (
                <div className="space-y-2 rounded-md border p-3">
                  <p className="text-sm font-medium">{t("found", { count: result.rows.length })}</p>
                  {result.skipped.length > 0 && (
                    <p className="text-xs text-destructive">
                      {t("skipped", { lines: joinList(result.skipped.map((s) => s.line), locale) })}
                    </p>
                  )}
                  {result.droppedPhones.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {t("droppedPhones", { lines: joinList(result.droppedPhones, locale) })}
                    </p>
                  )}
                  <div className="max-h-48 overflow-y-auto text-sm">
                    <table className="w-full">
                      <thead className="text-xs text-muted-foreground">
                        <tr>
                          <th className="text-start">{t("name")}</th>
                          <th className="text-start">{t("guardianName")}</th>
                          <th className="text-start">{t("guardianPhone")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.rows.map((r, i) => (
                          <tr key={i} className="border-t">
                            <td>{r.name}</td>
                            <td>{r.guardianName ?? ""}</td>
                            <td dir="ltr" className="text-start">
                              {r.guardianPhone ?? ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {!created && (
            <DialogFooter>
              <Button
                onClick={onImport}
                disabled={!circleId || !result || result.rows.length === 0 || importStudents.isPending}
              >
                {importStudents.isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                {t("add", { count: result?.rows.length ?? 0 })}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {showCards && created && (
        <LoginCards
          circleName={circleName}
          cards={cards}
          onClose={reset}
        />
      )}
    </>
  );
}
