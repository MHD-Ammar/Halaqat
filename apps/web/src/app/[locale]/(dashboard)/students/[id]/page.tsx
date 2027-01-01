"use client";

/**
 * Student Profile Page
 *
 * Comprehensive student profile with stats and tabbed content.
 */

import { AttendanceStatus } from "@halaqat/types";
import {
  ArrowLeft,
  Star,
  Percent,
  BookOpen,
  Calendar,
  Award,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";

import { AttendanceBadge } from "@/components/attendance/attendance-status";
import { StudentMemoryMap } from "@/components/memory/memory-map";
import { ParentLinkCard } from "@/components/parents/parent-link-card";
import { StudentPlanCard } from "@/components/plans/student-plan-card";
import { PointsItem } from "@/components/points-item";
import { RecitationItem } from "@/components/recitation-item";
import { EmptyState } from "@/components/shared/empty-state";
import { StatsCard } from "@/components/stats-card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth, useStudentProfile } from "@/hooks";
import { useRouter } from "@/i18n/routing";
import { formatDate, initialsOf } from "@/lib/utils";

export default function StudentProfilePage() {
  const params = useParams();
  const router = useRouter();
  const studentId = params.id as string;
  const t = useTranslations("Students");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const tDash = useTranslations("Dashboard");
  const tMyCircle = useTranslations("MyCircle");
  const tStudentProfile = useTranslations("StudentProfile");

  const { data: profile, isLoading, error } = useStudentProfile(studentId);
  const { hasRole } = useAuth();

  if (isLoading) {
    return (
      <div className="p-4 md:p-6 space-y-6">
        <Skeleton className="h-8 w-32" />
        <div className="flex items-center gap-4">
          <Skeleton className="h-20 w-20 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="p-4 md:p-6">
        <Button variant="ghost" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 me-2 rtl:rotate-180" />
          {tCommon("back")}
        </Button>
        <div className="text-center py-12 text-muted-foreground font-medium">
          {t("failedToLoadProfile")}
        </div>
      </div>
    );
  }

  const { student, stats, recentActivity, pointsHistory, attendanceHistory } =
    profile;

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Back Button */}
      <Button
        variant="ghost"
        onClick={() => router.back()}
        className="hover:bg-transparent -ms-4"
      >
        <ArrowLeft className="h-4 w-4 me-2 rtl:rotate-180" />
        {tCommon("back")}
      </Button>

      {/* Profile Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-6 bg-card p-6 rounded-xl border">
        <Avatar className="h-24 w-24 text-3xl border-2 border-primary/20">
          <AvatarFallback className="bg-primary/5 text-primary font-bold">
            {initialsOf(student.name)}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 space-y-1">
          <h1 className="text-3xl font-black tracking-tight">{student.name}</h1>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-semibold px-2.5 py-0.5">
              {student.circle?.name || t("noCircle")}
            </Badge>
          </div>
        </div>
        <div className="text-left sm:text-right flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2">
          <Badge
            variant="secondary"
            className="text-xl px-5 py-2.5 bg-primary/10 text-primary hover:bg-primary/15"
          >
            <Star className="h-5 w-5 me-1.5 fill-current" />
            <span className="font-black">{stats.totalPoints}</span>
            <span className="ms-1.5 text-xs uppercase font-bold opacity-70">
              {tCommon("points")}
            </span>
          </Badge>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatsCard
          title={tDash("attendanceRate")}
          value={`${stats.attendanceRate}%`}
          icon={Percent}
          iconColor="text-success"
        />
        <StatsCard
          title={t("totalRecitations")}
          value={stats.totalRecitations}
          icon={BookOpen}
          iconColor="text-info"
        />
        <StatsCard
          title={tCommon("points")}
          value={stats.totalPoints}
          icon={Award}
          iconColor="text-primary"
        />
      </div>

      {/* Memorization plan */}
      <StudentPlanCard
        studentId={student.id}
        studentName={student.name}
        canEdit={hasRole(["TEACHER", "ADMIN"])}
      />

      {/* How well each juz is held */}
      <StudentMemoryMap studentId={student.id} />

      {/* Parents' link to the weekly report */}
      <ParentLinkCard
        studentId={student.id}
        studentName={student.name}
        canEdit={hasRole(["TEACHER", "ADMIN"])}
      />

      {/* Tabbed Content */}
      <Tabs defaultValue="recitations" className="w-full">
        <div className="overflow-x-auto">
          <TabsList className="w-full flex md:grid md:grid-cols-3 min-w-[400px]">
            <TabsTrigger value="recitations" className="flex-1">
              {tStudentProfile("recitations")}
            </TabsTrigger>
            <TabsTrigger value="points" className="flex-1">
              {tStudentProfile("points")}
            </TabsTrigger>
            <TabsTrigger value="attendance" className="flex-1">
              {tStudentProfile("attendance")}
            </TabsTrigger>
          </TabsList>
        </div>
        {/* Recitations Tab */}
        <TabsContent value="recitations" className="space-y-3 mt-6">
          {recentActivity.length === 0 ? (
            <EmptyState icon={BookOpen} title={tStudentProfile("noRecitations")} />
          ) : (
            recentActivity.map((rec) => (
              <RecitationItem
                key={rec.id}
                pageNumber={rec.pageNumber}
                surahName={rec.surahName}
                surahNameArabic={rec.surahNameArabic}
                quality={rec.quality}
                type={rec.type}
                createdAt={rec.createdAt}
              />
            ))
          )}
        </TabsContent>

        {/* Points Tab */}
        <TabsContent value="points" className="space-y-3 mt-6">
          {pointsHistory.length === 0 ? (
            <EmptyState icon={Award} title={tStudentProfile("noPoints")} />
          ) : (
            pointsHistory.map((pt) => (
              <PointsItem
                key={pt.id}
                amount={pt.amount}
                reason={pt.reason}
                createdAt={pt.createdAt}
              />
            ))
          )}
        </TabsContent>

        {/* Attendance Tab */}
        <TabsContent value="attendance" className="space-y-3 mt-6">
          {attendanceHistory.length === 0 ? (
            <EmptyState icon={Calendar} title={tStudentProfile("noAttendance")} />
          ) : (
            attendanceHistory.map((att) => (
              <div
                key={att.id}
                className="flex items-center justify-between p-4 bg-card rounded-xl border hover:shadow-md transition-all duration-300 group"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-muted rounded-lg group-hover:bg-primary/10 transition-colors">
                    <Calendar className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-bold text-sm">
                      {formatDate(locale, att.sessionDate, {
                          weekday: "long",
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        },
                      )}
                    </span>
                    <span className="text-[10px] uppercase font-black tracking-tighter text-muted-foreground/60">
                      {tMyCircle("todaySession")}
                    </span>
                  </div>
                </div>
                <AttendanceBadge status={att.status as AttendanceStatus} />
              </div>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
