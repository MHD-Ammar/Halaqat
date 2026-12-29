"use client";

/**
 * A student's parent link on their profile page (staff): make or replace the
 * link and its 6-digit code, copy it or send it on WhatsApp, and write a note
 * the parents see on the report.
 */

import { Copy, KeyRound, Link2, Loader2, MessageCircle, RefreshCw, Trash2, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  parentReportUrl,
  useIssueParentLink,
  useParentLink,
  useRevokeParentLink,
  useSaveParentNote,
} from "@/hooks/use-parent-access";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";

interface ParentLinkCardProps {
  studentId: string;
  studentName: string;
  /** The student's teacher and admins can change the link and the note; supervisors only read them */
  canEdit: boolean;
}

export function ParentLinkCard({ studentId, studentName, canEdit }: ParentLinkCardProps) {
  const t = useTranslations("ParentLink");
  const tErrors = useTranslations("ApiErrors");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const { toast } = useToast();
  const { data: info, isLoading, isError, error, refetch } = useParentLink(studentId);
  const issue = useIssueParentLink(studentId);
  const revoke = useRevokeParentLink(studentId);
  const saveNote = useSaveParentNote(studentId);

  /** The code of a link made just now: shown this once */
  const [freshCode, setFreshCode] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"new" | "stop" | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => setNote(info?.teacherNote ?? ""), [info?.teacherNote]);

  // A teacher of another circle can't see the link: no card. Any other failure says so, with a retry.
  if (isError && (error as { response?: { status?: number } })?.response?.status === 403) return null;

  const url = info?.token ? parentReportUrl(info.token, locale) : null;
  const failed = (error: unknown) =>
    toast({ variant: "destructive", title: tCommon("error"), description: getApiErrorMessage(error, tErrors) });

  const makeLink = async () => {
    try {
      const made = await issue.mutateAsync();
      setFreshCode(made.code);
      setConfirm(null);
    } catch (error) {
      failed(error);
    }
  };

  const stopLink = async () => {
    try {
      await revoke.mutateAsync();
      setFreshCode(null);
      setConfirm(null);
      toast({ title: t("stopped") });
    } catch (error) {
      failed(error);
    }
  };

  const copy = async (text: string) => {
    try {
      // Missing on a page not served over https (for example on the local network)
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(text);
      toast({ title: t("copied") });
    } catch {
      toast({ variant: "destructive", title: t("copyFailed") });
    }
  };

  // The link and the code go in two messages, so forwarding one doesn't give both
  const whatsapp = (text: string) => (info?.whatsapp ? `https://wa.me/${info.whatsapp}?text=${encodeURIComponent(text)}` : null);
  const whatsappLink = url ? whatsapp(t("whatsappText", { name: studentName, url })) : null;
  const whatsappCode = freshCode ? whatsapp(t("whatsappCode", { code: freshCode })) : null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="h-5 w-5 text-primary" />
          {t("title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {isLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : isError ? (
          <div className="flex items-center justify-between gap-2">
            <p className="text-muted-foreground">{t("loadError")}</p>
            <Button variant="outline" onClick={() => refetch()}>
              {t("retry")}
            </Button>
          </div>
        ) : !url ? (
          <div className="space-y-2">
            <p className="text-muted-foreground">{t("none")}</p>
            {canEdit && (
              <Button className="h-11" onClick={makeLink} disabled={issue.isPending}>
                {issue.isPending ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : <Link2 className="me-1.5 h-4 w-4" />}
                {t("make")}
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-muted-foreground">{t("explain")}</p>
            {freshCode && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                <div>
                  <p className="flex items-center gap-1.5 font-medium">
                    <KeyRound className="h-4 w-4" />
                    {t("code")}: <span className="font-mono text-lg tracking-widest" dir="ltr">{freshCode}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{t("codeOnce")}</p>
                </div>
                <Button variant="outline" size="icon" onClick={() => copy(freshCode)} aria-label={t("copyCode")}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => copy(url)}>
                <Copy className="me-1.5 h-4 w-4" />
                {t("copyLink")}
              </Button>
              {whatsappLink && (
                <Button variant="outline" asChild>
                  <a href={whatsappLink} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="me-1.5 h-4 w-4" />
                    {t("whatsapp")}
                  </a>
                </Button>
              )}
              {whatsappCode && (
                <Button variant="outline" asChild>
                  <a href={whatsappCode} target="_blank" rel="noopener noreferrer">
                    <KeyRound className="me-1.5 h-4 w-4" />
                    {t("whatsappCodeButton")}
                  </a>
                </Button>
              )}
              {canEdit && (
                <>
                  <Button variant="ghost" onClick={() => setConfirm("new")}>
                    <RefreshCw className="me-1.5 h-4 w-4" />
                    {t("new")}
                  </Button>
                  <Button variant="ghost" className="text-destructive" onClick={() => setConfirm("stop")}>
                    <Trash2 className="me-1.5 h-4 w-4" />
                    {t("stop")}
                  </Button>
                </>
              )}
            </div>
            {!info?.whatsapp && <p className="text-xs text-muted-foreground">{t("noPhone")}</p>}

            <div className="space-y-2">
              <p className="font-medium">{t("note")}</p>
              {canEdit ? (
                <>
                  <Textarea
                    value={note}
                    maxLength={500}
                    rows={3}
                    placeholder={t("notePlaceholder")}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <Button
                   
                    disabled={saveNote.isPending || note.trim() === (info?.teacherNote ?? "")}
                    onClick={async () => {
                      try {
                        await saveNote.mutateAsync(note);
                        toast({ title: t("noteSaved") });
                      } catch (error) {
                        failed(error);
                      }
                    }}
                  >
                    {saveNote.isPending && <Loader2 className="me-1.5 h-4 w-4 animate-spin" />}
                    {t("saveNote")}
                  </Button>
                </>
              ) : (
                <p className="text-muted-foreground">{info?.teacherNote || t("noNote")}</p>
              )}
            </div>
          </div>
        )}
      </CardContent>

      <ConfirmationDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm === "stop" ? t("stopTitle", { name: studentName }) : t("newTitle", { name: studentName })}
        description={confirm === "stop" ? t("stopBody", { name: studentName }) : t("newBody", { name: studentName })}
        confirmLabel={confirm === "stop" ? t("stop") : t("new")}
        variant={confirm === "stop" ? "destructive" : "default"}
        isPending={issue.isPending || revoke.isPending}
        onConfirm={confirm === "stop" ? stopLink : makeLink}
      />
    </Card>
  );
}
