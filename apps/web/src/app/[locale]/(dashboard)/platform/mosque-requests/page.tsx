/**
 * Mosque Requests Page (platform owner)
 *
 * Mosques that signed up from the web wait here. Approving makes the mosque,
 * with its starter settings, and its first admin, who can then log in.
 */

"use client";

import { Check, Loader2, Phone, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import {
  useDecideMosqueRequest,
  useMosqueRequests,
  type MosqueRequest,
} from "@/hooks/use-mosque-requests";
import { useToast } from "@/hooks/use-toast";
import { useUserProfile } from "@/hooks/use-user-profile";
import { getApiErrorMessage } from "@/lib/api-error";

type Decision = { request: MosqueRequest; decision: "approve" | "reject" };

export default function MosqueRequestsPage() {
  const t = useTranslations("MosqueRequests");
  const tErrors = useTranslations("ApiErrors");
  const format = useFormatter();
  const { toast } = useToast();
  const { data: profile, isLoading: profileLoading } = useUserProfile();
  const isOwner = profile?.isPlatformOwner === true;
  const { data: requests = [], isLoading, isError, refetch } = useMosqueRequests(isOwner);
  const decide = useDecideMosqueRequest();
  const [pending, setPending] = useState<Decision | null>(null);

  const confirm = async () => {
    if (!pending) return;
    try {
      await decide.mutateAsync({ id: pending.request.id, decision: pending.decision });
      toast({ title: pending.decision === "approve" ? t("approved") : t("rejected") });
      setPending(null);
    } catch (error) {
      toast({ variant: "destructive", title: t("failed"), description: getApiErrorMessage(error, tErrors) });
    }
  };

  if (profileLoading || (isOwner && isLoading)) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!isOwner) {
    return <p className="py-20 text-center text-muted-foreground">{t("ownerOnly")}</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {/* Nothing checks the email or phone, and the admin account goes to whoever filled in the form */}
      <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200">
        {t("verifyFirst")}
      </p>

      {isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-muted-foreground">{t("loadError")}</p>
            <Button variant="outline" onClick={() => refetch()}>
              {t("retry")}
            </Button>
          </CardContent>
        </Card>
      ) : requests.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {requests.map((r) => (
            <Card key={r.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-2">
                <div>
                  <CardTitle className="text-base">{r.mosqueName}</CardTitle>
                  {r.city && <p className="text-sm text-muted-foreground">{r.city}</p>}
                </div>
                <Badge variant={r.status === "pending" ? "default" : "outline"}>{t(`status.${r.status}`)}</Badge>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="space-y-1">
                  <p className="font-medium">{r.adminName}</p>
                  <p className="text-muted-foreground" dir="ltr">
                    {r.email}
                  </p>
                  <a href={`tel:${r.phoneNumber}`} className="inline-flex items-center gap-1 text-primary" dir="ltr">
                    <Phone className="h-3.5 w-3.5" />
                    {r.phoneNumber}
                  </a>
                </div>
                {r.note && <p className="rounded-md bg-muted p-2">{r.note}</p>}
                <p className="text-xs text-muted-foreground">
                  {t("sentAt", { date: format.dateTime(new Date(r.createdAt), { dateStyle: "medium" }) })}
                </p>
                {r.status === "pending" && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => setPending({ request: r, decision: "approve" })}>
                      <Check className="me-1 h-4 w-4" />
                      {t("approve")}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setPending({ request: r, decision: "reject" })}>
                      <X className="me-1 h-4 w-4" />
                      {t("reject")}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title={pending?.decision === "approve" ? t("approveTitle") : t("rejectTitle")}
        description={
          pending
            ? t(pending.decision === "approve" ? "approveBody" : "rejectBody", {
                mosque: pending.request.mosqueName,
                admin: pending.request.adminName,
              })
            : ""
        }
        confirmLabel={pending?.decision === "approve" ? t("approve") : t("reject")}
        variant={pending?.decision === "reject" ? "destructive" : "default"}
        isPending={decide.isPending}
        onConfirm={confirm}
      />
    </div>
  );
}
