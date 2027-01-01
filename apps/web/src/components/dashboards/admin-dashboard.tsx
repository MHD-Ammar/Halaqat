"use client";

import {
  Users,
  Percent,
  Star,
  Activity,
  Ticket,
  Copy,
  AlertTriangle,
} from "lucide-react";
import { useTranslations, useLocale } from "next-intl";

import { ErrorState } from "@/components/shared/error-state";
import { StatsCard } from "@/components/stats-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { UserFormDialog } from "@/components/users/user-form-dialog";
import { useAdminStats, useTeacherPerformance, useUserProfile } from "@/hooks";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/utils";

import { AlertsCard } from "./alerts-card";

/**
 * Calculate days ago from date
 */
function daysAgo(dateString: string | null): number {
  if (!dateString) return Infinity;
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

export function AdminDashboard() {
  const { data: profile } = useUserProfile();
  const t = useTranslations("Dashboard");
  const tMosque = useTranslations("Mosque");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const { toast } = useToast();

  const {
    data: adminStats,
    isLoading: statsLoading,
    isError: statsFailed,
    refetch: refetchStats,
    isFetching: statsFetching,
  } = useAdminStats({
    enabled: true,
  });

  const {
    data: teacherRows,
    isLoading: teachersLoading,
    isError: teachersFailed,
    refetch: refetchTeachers,
    isFetching: teachersFetching,
  } = useTeacherPerformance({
    enabled: true,
  });
  const teachers = teacherRows ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          {t("dashboardOverview")}
        </h1>
        <p className="text-muted-foreground">{t("adminDescription")}</p>
      </div>

      {/* Who is falling behind: the first thing a supervisor sees */}
      <AlertsCard />

      {/* Stats Grid (a failed load says so, rather than showing zeros) */}
      {statsFailed && !adminStats ? (
        <ErrorState onRetry={() => void refetchStats()} retrying={statsFetching} />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatsCard
            title={t("totalStudents")}
            value={adminStats?.totalStudents ?? 0}
            icon={Users}
            iconColor="text-info"
            isLoading={statsLoading}
          />
          <StatsCard
            title={t("attendanceRate")}
            value={`${adminStats?.attendanceRate ?? 0}%`}
            icon={Percent}
            iconColor="text-success"
            isLoading={statsLoading}
          />
          <StatsCard
            title={t("pointsToday")}
            value={adminStats?.pointsAwardedToday ?? 0}
            icon={Star}
            iconColor="text-attention"
            isLoading={statsLoading}
          />
          <StatsCard
            title={t("activeCircles")}
            value={adminStats?.activeCircles ?? 0}
            icon={Activity}
            iconColor="text-primary"
            isLoading={statsLoading}
          />
        </div>
      )}

      {/* Invite Code Card */}
      <Card className="bg-gradient-to-r from-primary/10 to-primary/5 border-primary/20">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-full bg-primary/20 flex items-center justify-center">
                <Ticket className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">
                  {tMosque("inviteCode")}
                </p>
                <p className="text-2xl font-bold font-mono tracking-wider text-primary">
                  {profile?.mosque?.code || "..."}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => {
                const code = profile?.mosque?.code;
                if (code) {
                  navigator.clipboard.writeText(code);
                  toast({
                    title: tMosque("copied"),
                    description: tMosque("copiedDescription"),
                  });
                }
              }}
            >
              <Copy className="h-4 w-4" />
              {tMosque("copy")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Teachers Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            {t("teacherPerformance")}
          </CardTitle>
          <UserFormDialog />
        </CardHeader>
        <CardContent>
          {teachersFailed && !teacherRows ? (
            <ErrorState onRetry={() => void refetchTeachers()} retrying={teachersFetching} />
          ) : teachersLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : teachers.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              {t("noTeachers")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("teacher")}</TableHead>
                    <TableHead>{t("circle")}</TableHead>
                    <TableHead className="text-center">
                      {t("myStudents")}
                    </TableHead>
                    <TableHead>{t("lastSession")}</TableHead>
                    <TableHead className="text-center">{t("status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {teachers.map((teacher) => {
                    const days = daysAgo(teacher.lastSessionDate);
                    const isInactive = days > 3;

                    return (
                      <TableRow
                        key={teacher.teacherId}
                        className={
                          isInactive ? "bg-attention/10" : ""
                        }
                      >
                        <TableCell className="font-medium">
                          {teacher.teacherName}
                        </TableCell>
                        <TableCell>{teacher.circleName}</TableCell>
                        <TableCell className="text-center">
                          {teacher.studentCount}
                        </TableCell>
                        <TableCell>
                          <span className={isInactive ? "font-medium" : ""}>
                            {teacher.lastSessionDate
                              ? formatDate(locale, teacher.lastSessionDate, { month: "short", day: "numeric" })
                              : tCommon("never")}
                          </span>
                        </TableCell>
                        <TableCell className="text-center">
                          {isInactive ? (
                            <Badge variant="outline" className="gap-1 border-attention/50 bg-attention/15 text-foreground">
                              <AlertTriangle className="h-3 w-3 text-attention" />
                              {t("inactive")}
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="border-success/40 bg-success/15 text-foreground"
                            >
                              {t("active")}
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
