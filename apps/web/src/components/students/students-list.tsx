"use client";

/**
 * The students screen: the admin's (the whole mosque, with importing and
 * deleting) and the teacher's (the students of the circles they teach; a
 * student's circle is changed by the admin). One screen, so both stay alike.
 */

import { Key, MoreVertical, Pencil, Trash2, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { InitialsAvatar } from "@/components/shared/initials-avatar";
import { Pager } from "@/components/shared/pager";
import { SearchInput } from "@/components/shared/search-input";
import { StudentCredentialsDialog } from "@/components/student-credentials-dialog";
import { ImportStudentsDialog } from "@/components/students/import-students-dialog";
import { StudentFormDialog } from "@/components/students/student-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeleteStudent, useStudents, type Student } from "@/hooks";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useErrorToast } from "@/hooks/use-error-toast";
import { useToast } from "@/hooks/use-toast";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;

export function StudentsList({ view }: { view: "mosque" | "teacher" }) {
  const t = useTranslations("Students");
  const tCommon = useTranslations("Common");
  const { toast } = useToast();
  const showError = useErrorToast();
  const isAdmin = view === "mosque";

  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const search = useDebouncedValue(searchTerm.trim());
  const { data, isLoading, isError, isFetching, isPlaceholderData, refetch } = useStudents({
    page,
    limit: PAGE_SIZE,
    search: search || undefined,
  });
  const deleteStudent = useDeleteStudent();

  // (one student at a time is edited, deleted or given a login)
  const [selected, setSelected] = useState<Student | null>(null);
  const [dialog, setDialog] = useState<"edit" | "delete" | "credentials" | null>(null);
  const open = (student: Student, which: "edit" | "delete" | "credentials") => {
    setSelected(student);
    setDialog(which);
  };
  const close = (next: boolean) => {
    if (!next) setDialog(null);
  };

  // The pager keeps the last known page count of this search, so a page that fails to load can still be left
  const [knownPages, setKnownPages] = useState(1);
  useEffect(() => {
    if (data) setKnownPages(data.totalPages);
  }, [data]);

  const onSearch = (value: string) => {
    setSearchTerm(value);
    setPage(1);
    setKnownPages(1);
  };

  const confirmDelete = async () => {
    if (!selected) return;
    try {
      await deleteStudent.mutateAsync(selected.id);
      setDialog(null);
      toast({ title: t("studentDeleted"), description: t("deleteSuccess") });
    } catch (error) {
      showError(error);
    }
  };

  const students = data?.data ?? [];
  const totalPages = knownPages;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{isAdmin ? t("title") : t("myStudents")}</h1>
          {data ? (
            <p className="text-muted-foreground">{t("totalStudents", { count: data.total })}</p>
          ) : isLoading ? (
            <Skeleton className="mt-2 h-4 w-32" />
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && <ImportStudentsDialog />}
          <StudentFormDialog />
        </div>
      </div>

      <SearchInput value={searchTerm} onChange={onSearch} busy={isFetching && !isLoading} />

      {isError && !data ? (
        // A failed load keeps the search box, with a way to try again
        <ErrorState onRetry={() => void refetch()} retrying={isFetching} />
      ) : isLoading ? (
        // Only the list waits (the header and the search box stay, so typing keeps its place)
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : students.length > 0 ? (
        // The last list stays while the next search loads, dimmed and not pressable
        <div className={cn("space-y-3 transition-opacity", isPlaceholderData && "pointer-events-none opacity-50")} aria-busy={isPlaceholderData}>
          {students.map((student) => (
            <Card key={student.id} className="transition-shadow hover:shadow-md">
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <InitialsAvatar name={student.name} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/students/${student.id}`} className="block truncate font-medium hover:text-primary hover:underline">
                      {student.name}
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {/* (the admin sees every circle, so each row says which) */}
                      {[isAdmin ? student.circle?.name : null, student.guardianName].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {!!student.totalPoints && (
                    <Badge variant="secondary" className="shrink-0 font-mono">
                      {student.totalPoints} {tCommon("points")}
                    </Badge>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="shrink-0" aria-label={tCommon("actions")}>
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => open(student, "credentials")}>
                        <Key className="h-4 w-4 me-2" />
                        {student.username ? t("resetCredentials") : t("generateCredentials")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => open(student, "edit")}>
                        <Pencil className="h-4 w-4 me-2" />
                        {t("editStudent")}
                      </DropdownMenuItem>
                      {/* (only the admin deletes a student) */}
                      {isAdmin && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => open(student, "delete")}
                          >
                            <Trash2 className="h-4 w-4 me-2" />
                            {t("deleteStudent")}
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Users}
          title={t("noStudents")}
          description={t("noStudentsDesc")}
          className={cn("transition-opacity", isPlaceholderData && "pointer-events-none opacity-50")}
        >
          <StudentFormDialog />
        </EmptyState>
      )}

      <Pager page={page} totalPages={totalPages} onPage={setPage} />

      <StudentFormDialog
        student={selected}
        open={dialog === "edit"}
        onOpenChange={close}
        circleFixed={!isAdmin}
      />
      <StudentCredentialsDialog student={selected} open={dialog === "credentials"} onOpenChange={close} />
      {isAdmin && (
        <ConfirmationDialog
          open={dialog === "delete"}
          onOpenChange={close}
          title={t("deleteStudent")}
          description={t("deleteConfirmation", { name: selected?.name ?? "" })}
          variant="destructive"
          icon={<Trash2 className="h-5 w-5" />}
          isPending={deleteStudent.isPending}
          onConfirm={confirmDelete}
          confirmLabel={t("deleteStudent")}
        />
      )}
    </div>
  );
}
