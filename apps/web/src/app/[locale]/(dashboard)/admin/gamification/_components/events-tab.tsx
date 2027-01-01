"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Trash2, Zap } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import * as z from "zod";

import { DataTable } from "@/components/shared/data-table";
import { NumberField, SwitchField, TextField } from "@/components/shared/form-fields";
import { GenericDialog } from "@/components/shared/generic-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import {
  Form,
} from "@/components/ui/form";
import { useAdminEvents, useCreateEvent, useUpdateEvent, useDeleteEvent, type SeasonalEvent } from "@/hooks/use-admin-gamification";
import { useErrorToast } from "@/hooks/use-error-toast";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/utils";

const eventSchema = z.object({
  name: z.string().min(2, "required"),
  nameAr: z.string().min(2, "required"),
  description: z.string().optional().nullable(),
  descriptionAr: z.string().optional().nullable(),
  startsAt: z.string().min(1, "required"),
  endsAt: z.string().min(1, "required"),
  xpMultiplier: z
    .number({ error: (issue) => (issue.input === Infinity ? "multiplierMax" : issue.input === undefined ? "required" : issue.input === -Infinity ? "minOne" : "invalid") })
    .min(1, "minOne")
    // (the database keeps one decimal place, up to 99.9)
    .max(99.9, "multiplierMax")
    .refine((multiplier) => Number.isInteger(Math.round(multiplier * 10 * 1e6) / 1e6), "oneDecimal"),
  icon: z.string().min(1, "required"),
  themeColor: z.string().min(1, "required"),
  isActive: z.boolean(),
});

type EventFormValues = z.infer<typeof eventSchema>;

export function EventsTab() {
  const t = useTranslations("GamificationHub.events");
  const locale = useLocale();
  const { data: events = [], isLoading } = useAdminEvents();
  const createEvent = useCreateEvent();
  const updateEvent = useUpdateEvent();
  const deleteEvent = useDeleteEvent();
  const { toast } = useToast();
  const showError = useErrorToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<SeasonalEvent | null>(null);
  
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [eventToDelete, setEventToDelete] = useState<string | null>(null);

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      name: "",
      nameAr: "",
      description: "",
      descriptionAr: "",
      startsAt: new Date().toISOString().split('T')[0],
      endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      xpMultiplier: 1.5,
      icon: "🎉",
      themeColor: "amber",
      isActive: true,
    },
  });

  const handleOpenCreate = () => {
    setEditingEvent(null);
    form.reset({
      name: "",
      nameAr: "",
      description: "",
      descriptionAr: "",
      startsAt: new Date().toISOString().split('T')[0],
      endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      xpMultiplier: 1.5,
      icon: "🎉",
      themeColor: "amber",
      isActive: true,
    });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (event: SeasonalEvent) => {
    setEditingEvent(event);
    form.reset({
      name: event.name,
      nameAr: event.nameAr,
      description: event.description,
      descriptionAr: event.descriptionAr,
      startsAt: new Date(event.startsAt).toISOString().split('T')[0],
      endsAt: new Date(event.endsAt).toISOString().split('T')[0],
      xpMultiplier: event.xpMultiplier,
      icon: event.icon,
      themeColor: event.themeColor,
      isActive: event.isActive,
    });
    setIsDialogOpen(true);
  };

  const onSubmit = async (values: EventFormValues) => {
    try {
      const dto = {
        ...values,
        startsAt: new Date(values.startsAt).toISOString(),
        endsAt: new Date(values.endsAt).toISOString(),
      };

      if (editingEvent) {
        await updateEvent.mutateAsync({ id: editingEvent.id, dto });
        toast({ title: t("toast.updated") });
      } else {
        await createEvent.mutateAsync(dto);
        toast({ title: t("toast.created") });
      }
      setIsDialogOpen(false);
    } catch (error) {
      showError(error, t("toast.operationFailed"));
    }
  };

  const handleDelete = async () => {
    if (!eventToDelete) return;
    try {
      await deleteEvent.mutateAsync(eventToDelete);
      toast({ title: t("toast.deleted") });
      setDeleteDialogOpen(false);
      setEventToDelete(null);
    } catch (error) {
      showError(error, t("toast.deleteFailed"));
    }
  };

  const columns = [
    {
      header: t("columns.icon"),
      cell: (row: SeasonalEvent) => <span className="text-2xl">{row.icon}</span>,
    },
    {
      header: t("columns.name"),
      accessorFn: (row: SeasonalEvent) => row.nameAr,
      className: "font-medium",
    },
    {
      header: t("columns.multiplier"),
      cell: (row: SeasonalEvent) => (
        <Badge variant="secondary" className="flex items-center gap-1">
          <Zap className="h-3 w-3 fill-attention text-attention" />
          ×{row.xpMultiplier}
        </Badge>
      ),
    },
    {
      header: t("columns.period"),
      cell: (row: SeasonalEvent) => (
        <div className="text-xs text-muted-foreground">
          <div>{t("periodFrom", { date: formatDate(locale, row.startsAt) })}</div>
          <div>{t("periodTo", { date: formatDate(locale, row.endsAt) })}</div>
        </div>
      ),
    },
    {
      header: t("columns.status"),
      cell: (row: SeasonalEvent) => {
        const now = new Date();
        const start = new Date(row.startsAt);
        const end = new Date(row.endsAt);
        const isCurrent = now >= start && now <= end && row.isActive;
        
        return (
          <Badge variant={isCurrent ? "default" : "secondary"}>
            {isCurrent ? t("status.active") : t("status.inactive")}
          </Badge>
        );
      },
    },
    {
      header: t("columns.actions"),
      className: "w-[120px] text-right",
      cell: (row: SeasonalEvent) => (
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
              setEventToDelete(row.id);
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
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-semibold tracking-tight">{t("title")}</h2>
        <Button onClick={handleOpenCreate} className="flex items-center gap-2">
          <Plus className="h-4 w-4" /> {t("createBtn")}
        </Button>
      </div>

      <DataTable
        data={events}
        columns={columns}
        isLoading={isLoading}
        emptyState={{
          title: t("emptyState.title"),
          description: t("emptyState.description"),
        }}
      />

      <GenericDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={editingEvent ? t("editTitle") : t("createTitle")}
      >
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <TextField
                control={form.control}
                name="name"
                label={t("form.nameEn")}
                placeholder="Ramadan Event"
              />
              <TextField
                control={form.control}
                name="nameAr"
                label={t("form.nameAr")}
                placeholder={t("form.namePlaceholder")}
              />
            </div>
            
            <TextField
              control={form.control}
              name="descriptionAr"
              label={t("form.descriptionAr")}
              placeholder={t("form.descriptionPlaceholder")}
            />

            <div className="grid grid-cols-2 gap-4">
              <TextField control={form.control} name="startsAt" label={t("form.startsAt")} type="date" />
              <TextField control={form.control} name="endsAt" label={t("form.endsAt")} type="date" />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <NumberField
                control={form.control}
                name="xpMultiplier"
                label={t("form.multiplier")}
                step="0.1"
              />
              <TextField control={form.control} name="icon" label={t("form.icon")} placeholder="🎉" />
              <TextField
                control={form.control}
                name="themeColor"
                label={t("form.themeColor")}
                placeholder="amber"
              />
            </div>

            <SwitchField
              control={form.control}
              name="isActive"
              label={t("form.activeStatus")}
              hint={t("form.activeDesc")}
            />

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                {t("form.cancel")}
              </Button>
              <Button type="submit" disabled={createEvent.isPending || updateEvent.isPending}>
                {editingEvent ? t("form.save") : t("form.create")}
              </Button>
            </div>
          </form>
        </Form>
      </GenericDialog>

      <ConfirmationDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title={t("delete.title")}
        description={t("delete.description")}
        onConfirm={handleDelete}
        isPending={deleteEvent.isPending}
      />
    </div>
  );
}
