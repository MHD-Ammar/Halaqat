import { useTranslations } from "next-intl";

import { Card, CardContent } from "@/components/ui/card";
import { type LeaderboardEntry } from "@/hooks/use-student-leaderboard";
import { useStudentTitle } from "@/hooks/use-student-title";
import { cn } from "@/lib/utils";

const FRAME_STYLES: Record<string, string> = {
  default: "ring-1 ring-border",
  gold: "ring-2 ring-attention",
  emerald: "ring-2 ring-success",
  rainbow: "ring-2 ring-primary",
};

/** The student's own place in the weekly league, below the first three */
export function LeaderboardRow({ student }: { student: LeaderboardEntry }) {
  const t = useTranslations("StudentPortal");
  const titleLabel = useStudentTitle();

  return (
    <Card className="border-primary/40 bg-primary/5">
      <CardContent className="flex items-center gap-3 p-4">
        <div className="w-10 text-center text-lg font-black text-muted-foreground" dir="ltr">
          #{student.rank}
        </div>
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground",
            FRAME_STYLES[student.activeAvatarFrame || "default"] ?? FRAME_STYLES.default,
          )}
        >
          {student.name.charAt(0)}
        </div>
        <div className="flex-1">
          <p className="text-base font-bold">{student.name}</p>
          {student.activeTitle && <p className="text-xs text-muted-foreground">{titleLabel(student.activeTitle)}</p>}
        </div>
        <div className="text-end">
          <p className="text-lg font-black text-primary">
            {t("leaguePoints", { count: student.weeklyXp })}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
