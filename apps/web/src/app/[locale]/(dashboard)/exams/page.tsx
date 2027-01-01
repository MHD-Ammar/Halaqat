"use client";

/**
 * Exams Page - Student Lookup
 *
 * Search interface for examiners to find students and start exams.
 * Features: Large search bar, student cards with circle and last exam score.
 */

import { Search, BookOpen, CalendarDays } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { SearchInput } from "@/components/shared/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
  CardHeader,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useSearchStudentsForExam, useRecentExams } from "@/hooks";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { Link } from "@/i18n/routing";
import { initialsOf } from "@/lib/utils";

export default function ExamsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebouncedValue(searchTerm.trim(), 500);

  const t = useTranslations("Exams");
  const locale = useLocale();

  // Backend Search
  const { data: searchResults, isLoading: isSearchLoading } =
    useSearchStudentsForExam(debouncedSearch);

  // Recent Exams
  const { data: recentExams, isLoading: isRecentLoading } = useRecentExams();

  const students = searchResults || [];

  return (
    <div className="p-4 md:p-6 space-y-8">
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold text-foreground">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>

      {/* Large Search Bar */}
      <SearchInput
        value={searchTerm}
        onChange={setSearchTerm}
        placeholder={t("searchPlaceholder")}
        size="lg"
        busy={isSearchLoading}
        autoFocus
        className="mx-auto"
      />

      {/* Results */}
      {debouncedSearch.length > 2 ? (
        <div className="max-w-2xl mx-auto space-y-3">
          {students.length > 0
            ? students.map((student) => (
                <Link
                  key={student.id}
                  href={`/exams/${student.id}`}
                  className="block"
                >
                  <Card className="hover:shadow-md hover:border-primary/50 transition-all cursor-pointer">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-4">
                        {/* Avatar */}
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-semibold text-lg">
                          {initialsOf(student.name)}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-lg">
                            {student.name}
                          </p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                            {student.circle && (
                              <div className="flex items-center gap-1">
                                <BookOpen className="h-3 w-3" />
                                <span>{student.circle.name}</span>
                              </div>
                            )}
                            {student.phone && <span>{student.phone}</span>}
                          </div>
                        </div>

                        <div className="text-end">
                          <Button variant="ghost" size="sm">
                            {t("viewProfile")}
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))
            : !isSearchLoading && (
                <Card className="border-dashed">
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <Search className="h-10 w-10 text-muted-foreground mb-4" />
                    <p className="text-muted-foreground text-center">
                      {t("noStudentsFound")}
                    </p>
                  </CardContent>
                </Card>
              )}
        </div>
      ) : (
        /* Recent Activity Section */
        <div className="max-w-4xl mx-auto mt-12">
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-primary" />
            {t("recentExams")}
          </h2>

          {isRecentLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-32" />
              ))}
            </div>
          ) : recentExams && recentExams.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {recentExams.map((exam) => (
                <Link key={exam.id} href={`/exams/${exam.studentId}`}>
                  <Card className="hover:shadow-sm transition-all h-full bg-muted/20">
                    <CardHeader className="pb-2">
                      <div className="flex justify-between items-start">
                        <CardTitle className="text-base font-medium truncate">
                          {exam.student?.name ?? t("unknownStudent")}
                        </CardTitle>
                        <Badge
                          variant={exam.passed ? "default" : "destructive"}
                          className={`text-xs ${exam.passed ? "bg-green-600 hover:bg-green-700" : ""}`}
                        >
                          {exam.finalScore !== null
                            ? Math.round(exam.finalScore)
                            : "-"}
                          /100
                        </Badge>
                      </div>
                      <CardDescription className="text-xs">
                        {new Date(exam.date).toLocaleDateString(locale)}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-2 text-sm text-muted-foreground">
                      {exam.examiner?.fullName && (
                        <span>
                          {t("examiner")}: {exam.examiner.fullName}
                        </span>
                      )}
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center text-muted-foreground py-12 bg-muted/20 rounded-lg border border-dashed">
              {t("noRecentActivity")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
