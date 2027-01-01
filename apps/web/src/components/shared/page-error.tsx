"use client";

/**
 * What a page shows when something on it breaks while drawing (the `error.tsx` of each part
 * of the app): one line that says so, "try again" (draws the page again) and a way home.
 * Inside the staff and student parts their menus stay, so the rest of the app is one tap away.
 */

import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/routing";

export function PageError({
  error,
  reset,
  asMain = false,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  /** The page's main part (where no layout around it already gives one) */
  asMain?: boolean;
}) {
  const t = useTranslations("Common");

  useEffect(() => {
    // Kept in the browser's console for whoever looks into it
    // eslint-disable-next-line no-console
    console.error(error);
  }, [error]);

  const Wrapper = asMain ? "main" : "div";
  return (
    <Wrapper className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center gap-3 p-6">
      <ErrorState title={t("pageFailed")} onRetry={reset} />
      <Button asChild variant="ghost">
        <Link href="/">{t("goHome")}</Link>
      </Button>
    </Wrapper>
  );
}
