"use client";

/**
 * What a page shows when something on it breaks while drawing: one line that says so,
 * "try again" (draws the page again) and a way home. The rest of the app stays usable.
 */

import { useTranslations } from "next-intl";

import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/routing";

export default function PageError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("Common");

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center gap-3 p-6">
      <ErrorState title={t("pageFailed")} onRetry={reset} />
      <Button asChild variant="ghost">
        <Link href="/">{t("goHome")}</Link>
      </Button>
    </main>
  );
}
