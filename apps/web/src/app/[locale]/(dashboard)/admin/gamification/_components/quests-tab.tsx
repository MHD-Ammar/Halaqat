"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { QuestFormDialog, type QuestFormValues } from "@/components/quests/quest-form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { useAdminQuests, useCreateQuest, useUpdateQuest, useDeleteQuest, type Quest } from "@/hooks/use-admin-gamification";
import { useErrorToast } from "@/hooks/use-error-toast";
import { useToast } from "@/hooks/use-toast";

import { ConfigRowActions } from "./config-row-actions";


export function QuestsTab() {
  const t = useTranslations("GamificationHub.quests");
  const tCategory = useTranslations("QuestCategory");
  const tFrequency = useTranslations("QuestFrequency");
  const { data: quests = [], isLoading } = useAdminQuests();
  const createQuest = useCreateQuest();
  const updateQuest = useUpdateQuest();
  const deleteQuest = useDeleteQuest();
  const { toast } = useToast();
  const showError = useErrorToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingQuest, setEditingQuest] = useState<Quest | null>(null);
  
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [questToDelete, setQuestToDelete] = useState<string | null>(null);

  const handleOpenCreate = () => {
    setEditingQuest(null);
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (quest: Quest) => {
    setEditingQuest(quest);
    setIsDialogOpen(true);
  };

  const onSubmit = async (values: QuestFormValues) => {
    try {
      if (editingQuest) {
        await updateQuest.mutateAsync({ id: editingQuest.id, dto: values });
        toast({ title: t("toast.updated") });
      } else {
        await createQuest.mutateAsync(values);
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
      cell: (row: Quest) => <span className="text-2xl">{row.icon}</span>,
    },
    {
      header: t("columns.title"),
      cell: (row: Quest) => (
        <div className="flex flex-col">
          <span className="font-medium">{row.title}</span>
          {row.target > 1 && (
            <span className="text-xs text-muted-foreground">
              {t("columns.targetLine", { target: row.target, unit: row.targetUnit ?? "" })}
            </span>
          )}
        </div>
      ),
    },
    {
      header: t("columns.category"),
      cell: (row: Quest) => <Badge variant="outline">{tCategory(row.category)}</Badge>,
    },
    {
      header: t("columns.frequency"),
      cell: (row: Quest) => <Badge variant="secondary">{tFrequency(row.frequency)}</Badge>,
    },
    {
      header: t("columns.xp"),
      accessorFn: (row: Quest) => row.xpReward,
    },
    {
      header: t("columns.status"),
      cell: (row: Quest) => (
        <Badge variant={row.isActive ? "default" : "secondary"}>
          {row.isActive ? t("columns.active") : t("columns.inactive")}
        </Badge>
      ),
    },
    {
      header: t("columns.actions"),
      className: "w-[120px] text-right",
      cell: (row: Quest) => (
        <ConfigRowActions
          mosqueId={row.mosqueId}
          name={row.title}
          onEdit={() => handleOpenEdit(row)}
          onDelete={() => {
            setQuestToDelete(row.id);
            setDeleteDialogOpen(true);
          }}
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-semibold tracking-tight">{t("title")}</h2>
        <Button onClick={handleOpenCreate} className="flex items-center gap-2">
          <Plus className="h-4 w-4" /> {t("createBtn")}
        </Button>
      </div>

      <DataTable
        data={quests}
        columns={columns}
        isLoading={isLoading}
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
        namespace="GamificationHub.quests"
        full={true}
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
