"use client";

import { Loader2, Package, Clock, CheckCircle2, XCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { usePurchaseHistory } from "@/hooks/use-student-store";
import { formatDate, localizedText } from "@/lib/utils";

export function PurchaseHistory() {
  const { data: purchases, isLoading, isError, refetch, isFetching } = usePurchaseHistory();
  const t = useTranslations("Store");
  const locale = useLocale();

  if (isLoading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (isError && !purchases) {
    return <ErrorState onRetry={() => void refetch()} retrying={isFetching} />;
  }

  if (!purchases || purchases.length === 0) {
    return (
      <EmptyState icon={Package} title={t("noPurchases")} />
    );
  }

  const getStatusBadge = (status: string | null) => {
    switch (status) {
      case "pending":
        return (
          <Badge variant="outline" className="flex items-center gap-1 border-attention/40 bg-attention/10 text-foreground">
            <Clock className="h-3 w-3" />
            {t("statusPending")}
          </Badge>
        );
      case "fulfilled":
        return (
          <Badge variant="outline" className="flex items-center gap-1 border-success/40 bg-success/10 text-foreground">
            <CheckCircle2 className="h-3 w-3" />
            {t("statusFulfilled")}
          </Badge>
        );
      case "cancelled":
        return (
          <Badge variant="outline" className="flex items-center gap-1 bg-muted text-muted-foreground">
            <XCircle className="h-3 w-3" />
            {t("statusCancelled")}
          </Badge>
        );
      default:
        return null;
    }
  };

  return (
    <div className="mt-6 space-y-4">
      <h3 className="text-xl font-bold mb-4">{t("historyTitle")}</h3>
      <ScrollArea className="h-[400px] pe-4">
        <div className="space-y-3">
          {purchases.map((purchase) => (
            <Card key={purchase.id} className="overflow-hidden border-muted/60 hover:border-primary/30 transition-colors">
              <CardContent className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-2xl shadow-sm border border-primary/5">
                    {purchase.itemIcon || "🎁"}
                  </div>
                  <div>
                    <h4 className="font-semibold text-lg">{localizedText(locale, purchase.itemNameEn, purchase.itemName)}</h4>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(locale, purchase.purchasedAt, { day: "numeric", month: "long", year: "numeric" })}
                    </p>
                  </div>
                </div>
                
                <div className="flex flex-col items-end gap-2">
                  <span className="font-bold text-primary flex items-center gap-1">
                    -{purchase.xpSpent} XP
                  </span>
                  {getStatusBadge(purchase.fulfillmentStatus)}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
