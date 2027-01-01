"use client";

/**
 * What a screen or a list shows when its data didn't load: one line that says
 * so and a button to try again. One look on every screen, like EmptyState.
 */

import { AlertTriangle, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ErrorState({
  title,
  onRetry,
  retrying = false,
  className,
}: {
  /** Defaults to "This couldn't load" */
  title?: ReactNode;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}) {
  const t = useTranslations("Common");
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-destructive/30 bg-destructive/5 px-4 py-12 text-center",
        className,
      )}
    >
      <AlertTriangle className="mb-2 h-10 w-10 text-destructive/70" aria-hidden />
      <p className="font-medium text-muted-foreground">{title ?? t("loadFailed")}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-2" onClick={onRetry} busy={retrying}>
          <RefreshCw className="h-4 w-4" />
          {t("retry")}
        </Button>
      )}
    </div>
  );
}
