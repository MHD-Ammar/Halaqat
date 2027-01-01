"use client";

/** Back and next under a paged list, with "page 2 / 5" between; nothing when there's one page */

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

export function Pager({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (page: number) => void }) {
  const t = useTranslations("Common");
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2">
      <Button variant="outline" size="sm" onClick={() => onPage(Math.max(1, page - 1))} disabled={page <= 1}>
        <ChevronLeft className="h-4 w-4 me-2 rtl:rotate-180" />
        {t("back")}
      </Button>
      <span className="text-sm text-muted-foreground">
        {t("page")} {page} / {totalPages}
      </span>
      <Button variant="outline" size="sm" onClick={() => onPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages}>
        {t("next")}
        <ChevronRight className="h-4 w-4 ms-2 rtl:rotate-180" />
      </Button>
    </div>
  );
}
