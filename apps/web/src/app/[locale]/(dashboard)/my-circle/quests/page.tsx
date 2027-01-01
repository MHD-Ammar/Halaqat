"use client";

/**
 * Circle Quests Page
 *
 * Teacher dashboard page for managing custom quests scoped to their circle.
 * Teachers can create, edit, and delete quests that only their students see.
 */

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { CircleSwitcher } from "@/components/circle-switcher";
import { QuestFormDialog, type QuestFormValues } from "@/components/quests/quest-form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { useErrorToast } from "@/hooks/use-error-toast";
import { useSelectedCircle } from "@/hooks/use-selected-circle";
import {
  useTeacherQuests,
  useCreateTeacherQuest,
  useUpdateTeacherQuest,
  useDeleteTeacherQuest,
  type TeacherQuest,
} from "@/hooks/use-teacher-quests";
import { useToast } from "@/hooks/use-toast";


export default function CircleQuestsPage() {
  const t = useTranslations("CircleQuests");
  const tCategory = useTranslations("QuestCategory");
  const tFrequency = useTranslations("QuestFrequency");
  const { data: allQuests = [], isLoading } = useTeacherQuests();
  // A teacher with several circles sees and adds quests for the circle they chose
  const { circleId, isLoading: circleLoading } = useSelectedCircle();
  const quests = useMemo(
    () => (circleId ? allQuests.filter((q) => q.circleId === circleId) : allQuests),
    [allQuests, circleId],
  );
  const createQuest = useCreateTeacherQuest();
  const updateQuest = useUpdateTeacherQuest();
  const deleteQuest = useDeleteTeacherQuest();
  const { toast } = useToast();
  const showError = useErrorToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingQuest, setEditingQuest] = useState<TeacherQuest | null>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [questToDelete, setQuestToDelete] = useState<string | null>(null);

  const handleOpenCreate = () => {
    setEditingQuest(null);
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (quest: TeacherQuest) => {
    setEditingQuest(quest);
    setIsDialogOpen(true);
  };

  const onSubmit = async (values: QuestFormValues) => {
    try {
      // (a teacher's quest has no target or on/off switch)
      const { title, description, category, frequency, xpReward, icon } = values;
      const dto = { title, description, category, frequency, xpReward, icon };
      if (editingQuest) {
        await updateQuest.mutateAsync({ id: editingQuest.id, dto });
        toast({ title: t("toast.updated") });
      } else {
        await createQuest.mutateAsync({ ...dto, circleId });
        toast({ title: t("toast.created") });
      }
      setIsDialogOpen(false);
    } catch (error) {
      showError(error, t("toast.operationFailed"));
    }
  };

  const handleDelete = async () => {
    if (!questToDelete) return;
    try {
      await deleteQuest.mutateAsync(questToDelete);
      toast({ title: t("toast.deleted") });
      setDeleteDialogOpen(false);
      setQuestToDelete(null);
    } catch (error) {
      showError(error, t("toast.deleteFailed"));
    }
  };

  const columns = [
    {
      header: t("columns.icon"),
      cell: (row: TeacherQuest) => <span className="text-2xl">{row.icon}</span>,
    },
    {
      header: t("columns.title"),
      accessorFn: (row: TeacherQuest) => row.title,
      className: "font-medium",
    },
    {
      header: t("columns.category"),
      cell: (row: TeacherQuest) => <Badge variant="outline">{tCategory(row.category)}</Badge>,
    },
    {
      header: t("columns.frequency"),
      cell: (row: TeacherQuest) => (
        <Badge variant="secondary">{tFrequency(row.frequency)}</Badge>
      ),
    },
    {
      header: t("columns.xp"),
      accessorFn: (row: TeacherQuest) => row.xpReward,
    },
    {
      header: t("columns.actions"),
      className: "w-[120px] text-right",
      cell: (row: TeacherQuest) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => handleOpenEdit(row)}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-destructive hover:bg-destructive/10"
            onClick={() => {
              setQuestToDelete(row.id);
              setDeleteDialogOpen(true);
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <CircleSwitcher />
          <Button onClick={handleOpenCreate} disabled={circleLoading} className="flex items-center gap-2">
            <Plus className="h-4 w-4" /> {t("createBtn")}
          </Button>
        </div>
      </div>

      <DataTable
        data={quests}
        columns={columns}
        isLoading={isLoading || circleLoading}
        emptyState={{
          title: t("emptyState.title"),
          description: t("emptyState.description"),
        }}
      />

      <QuestFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        quest={editingQuest}
        onSave={onSubmit}
        saving={createQuest.isPending || updateQuest.isPending}
        namespace="CircleQuests"
        full={false}
      />

      <ConfirmationDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title={t("delete.title")}
        description={t("delete.description")}
        onConfirm={handleDelete}
        isPending={deleteQuest.isPending}
      />
    </div>
  );
}
