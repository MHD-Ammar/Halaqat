import { useLocale, useTranslations } from "next-intl";

import { cn, localizedText } from "@/lib/utils";

interface LeagueBadgeProps {
  leagueName: string;
  leagueNameAr: string;
  leagueIcon: string;
  className?: string;
}

/** The student's league this week: its icon and name */
export function LeagueBadge({ leagueName, leagueNameAr, leagueIcon, className }: LeagueBadgeProps) {
  const t = useTranslations("StudentPortal");
  const locale = useLocale();

  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-md flex-col items-center justify-center rounded-2xl border-2 border-primary/30 bg-primary/5 p-6",
        className,
      )}
    >
      <div className="mb-3 text-5xl">{leagueIcon}</div>
      <h2 className="text-2xl font-black">{localizedText(locale, leagueName, leagueNameAr)}</h2>
      <p className="mt-2 rounded-full bg-muted px-3 py-1 text-xs font-bold text-muted-foreground">{t("leagueWeekly")}</p>
    </div>
  );
}
