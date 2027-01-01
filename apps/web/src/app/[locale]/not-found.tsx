"use client";

/** The app's "not found" page, in the page's language, with a way home */

import { SearchX } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/routing";

export default function NotFound() {
  const t = useTranslations("Common");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <SearchX className="h-12 w-12 text-muted-foreground/60" aria-hidden />
      <h1 className="text-2xl font-bold">{t("pageNotFound")}</h1>
      <p className="text-muted-foreground">{t("pageNotFoundDesc")}</p>
      <Button asChild className="mt-2 h-11">
        <Link href="/">{t("goHome")}</Link>
      </Button>
    </main>
  );
}
