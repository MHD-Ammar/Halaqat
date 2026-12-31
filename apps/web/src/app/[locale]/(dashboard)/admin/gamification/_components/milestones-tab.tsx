"use client";

import { clashesWithLevelTitle, LEVEL_GIFT_MAX_XP, levelGiftProblem, editStanding, REWARD_FIELD_LIMITS as LIMITS, changedFields, xpInWesternDigits } from "@halaqat/types";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useForm, type FieldErrors } from "react-hook-form";
import * as z from "zod";

import { RewardValueInput } from "@/components/gamification/reward-value-input";
import { DataTable } from "@/components/shared/data-table";
import { GenericDialog } from "@/components/shared/generic-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useAdminMilestones,
  useCreateMilestone,
  useUpdateMilestone,
  useDeleteMilestone,
  type MilestoneReward,
  type RewardType, useRereadMilestones } from "@/hooks/use-admin-gamification";
import { useAvatarFrames } from "@/hooks/use-avatar-frames";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { limitValues } from "@/lib/form-limits";
import { newSaveKey } from "@/lib/form-requests";
import { changedSinceSent, followRow, offlineNow, rowNow, saveFailure, useSaveDialog, type PendingSave } from "@/lib/form-save";
import { numberBoxValue, numberFromBox, numberIssue } from "@/lib/number-box";
import { localizedText, characterCount } from "@/lib/utils";

import { ConfigRowActions } from "./config-row-actions";
import { rewardProblemKey } from "./reward-problem";

const REWARD_TYPES: RewardType[] = ["BONUS_XP", "AVATAR_FRAME", "TITLE"];

const milestoneSchema = z.object({
  targetLevel: z.number({ error: (issue) => numberIssue(issue, "minOne", "levelMax") }),
  title: z.string(),
  rewardType: z.enum(["BONUS_XP", "AVATAR_FRAME", "TITLE"] as const),
  rewardValue: z.string(),
});

type MilestoneFormValues = z.infer<typeof milestoneSchema>;

/** A gift's fields as the form holds them */
// (an XP value in Western digits, as a save would store it, so an older one stored otherwise isn't taken for a change)
const pick = (gift: MilestoneReward): MilestoneFormValues =>
  xpInWesternDigits(gift.rewardType, {
    targetLevel: gift.targetLevel,
    title: gift.title,
    rewardType: gift.rewardType as MilestoneFormValues["rewardType"],
    rewardValue: gift.rewardValue,
  });


/**
 * The checks the API holds a field to when it is set or changed; an older
 * gift's field left as it was keeps its value (it isn't sent or checked)
 */
const CHECKS: { [K in "targetLevel" | "title" | "rewardValue"]: (value: MilestoneFormValues[K]) => string | null } = {
  targetLevel: (level) => (!Number.isInteger(level) ? "wholeNumber" : level < 1 ? "minOne" : level > LIMITS.giftLevel ? "levelMax" : null),
  title: (title) => (title.trim() === "" ? "required" : characterCount(title.trim()) > LIMITS.text ? "tooLong" : null),
  rewardValue: (value) => (value.trim() === "" ? "required" : characterCount(value.trim()) > LIMITS.text ? "tooLong" : null),
};

export function MilestonesTab() {
  const t = useTranslations("GamificationHub.milestones");
  const tErr = useTranslations("ApiErrors");
  const tValidation = useTranslations("Validation");
  const locale = useLocale();
  const frameNames = useAvatarFrames();
  const { data: milestones = [], isLoading } = useAdminMilestones();
  const rereadMilestones = useRereadMilestones();
  const createMilestone = useCreateMilestone();
  const updateMilestone = useUpdateMilestone();
  const deleteMilestone = useDeleteMilestone();
  const { toast } = useToast();

  const [editingMilestone, setEditingMilestone] = useState<MilestoneReward | null>(null);
  // The value typed for each kind in the open form, so a kind changed by mistake and back keeps it
  const typedFor = useRef<Partial<Record<string, string>>>({});

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [milestoneToDelete, setMilestoneToDelete] = useState<string | null>(null);

  const form = useForm<MilestoneFormValues>({
    resolver: zodResolver(milestoneSchema),
    defaultValues: {
      targetLevel: 2,
      title: "",
      rewardType: "BONUS_XP",
      rewardValue: "",
    },
  });
  const { isDialogOpen, showDialog, closeDialog, sendSave, resendPending } = useSaveDialog<MilestoneFormValues, MilestoneReward>(form, {
    noAnswer: () => toast({ title: t("toast.noAnswer"), variant: "destructive" }),
    failed: async (error, failure) => {
      if (failure === "gone" && editingMilestone) {
        closeDialog();
        toast({ title: t("toast.deletedElsewhere"), variant: "destructive" });
        return;
      }
      toast({ title: t("toast.operationFailed"), description: getApiErrorMessage(error, tErr, { frames: frameNames.list }), variant: "destructive" });
    },
    // An edit goes again only while no other admin has changed what it sends (checked against the
    // row the save came from, whatever the form shows now)
    mayResend: async (save) => {
      if (!save.edited) return "resend";
      const now = await rowNow(rereadMilestones, save.edited.id);
      if (now.kind === "readFailed") {
        toast({ title: t("toast.operationFailed"), description: getApiErrorMessage(now.error, tErr), variant: "destructive" });
        return "stop";
      }
      if (now.kind === "gone") {
        closeDialog();
        toast({ title: t("toast.deletedElsewhere"), variant: "destructive" });
        return "stop";
      }
      return changedSinceSent(save.changes, save.edited.opened, pick(now.latest)) ? "drop" : "resend";
    },
    uncertain: (why) => toast({ title: t(`toast.earlier_${why}`), variant: "destructive" }),
  });

  const handleOpenCreate = () => {
    typedFor.current = {};
    setEditingMilestone(null);
    form.reset({
      targetLevel: 2,
      title: "",
      rewardType: "BONUS_XP",
      rewardValue: "",
    });
    showDialog(true);
  };

  const handleOpenEdit = (milestone: MilestoneReward) => {
    typedFor.current = {};
    setEditingMilestone(milestone);
    form.reset(pick(milestone));
    showDialog(true);
  };

  /**
   * Every field's problem at once (the reward's, then each changed field's),
   * so one save says all there is to fix
   */
  const fieldProblems = (values: MilestoneFormValues, changed: (keyof MilestoneFormValues)[]) => {
  // A level-up would replace a title that reuses a level title's name
  // Like the server, an older gift keeps its reward when only its name changes
  const unchanged =
    editingMilestone !== null &&
    editingMilestone.rewardType === values.rewardType &&
    editingMilestone.rewardValue.trim() === values.rewardValue.trim();
  // Every field's problem is shown at once, so one save says all there is to fix
  const problems = new Map<keyof MilestoneFormValues, string>();
  if (!unchanged && values.rewardType === "TITLE" && clashesWithLevelTitle(values.rewardValue)) {
    problems.set("rewardValue", t("levelTitleTaken"));
  }
  // A gift says what it holds, so its value must be one the app can show and give
  const valueError = unchanged ? null : rewardProblemKey(levelGiftProblem(values.rewardType, values.rewardValue));
  if (valueError && !problems.has("rewardValue")) problems.set("rewardValue", t(valueError, { max: String(LEVEL_GIFT_MAX_XP), frames: frameNames.list }));
  for (const field of ["targetLevel", "title", "rewardValue"] as const) {
    const problem = changed.includes(field) ? (CHECKS[field] as (value: unknown) => string | null)(values[field]) : null;
    if (problem && !problems.has(field)) problems.set(field, tValidation(problem, limitValues));
  }
    return problems;
  };

  /** The fields changed since the form opened (every field of a new one) */
  const changedSinceOpen = (values: MilestoneFormValues) => (editingMilestone ? changedFields(values, pick(editingMilestone)) : (Object.keys(values) as (keyof MilestoneFormValues)[]));

  /** A save the schema stops (a number field) still shows the other fields' problems */
  const onInvalid = (errors: FieldErrors<MilestoneFormValues>) => {
    const values = form.getValues();
    fieldProblems(values, changedSinceOpen(values)).forEach((message, field) => {
      if (!errors[field]) form.setError(field, { message });
    });
  };

  const onSubmit = async (typed: MilestoneFormValues) => {
    // (as the server saves it: an XP value in Western digits, so comparing with the server's row is fair)
    const values = xpInWesternDigits(typed.rewardType, { ...typed });
    // A save whose answer didn't come goes first, sent again as it was (an edit only while no other
    // admin has changed what it sends): done if nothing was changed since, or else the row it saved
    // is edited from here (as that save left it, so a change made after it is still seen as one)
    const resent = await resendPending(values);
    if (resent.kind === "failed") return;
    if (resent.kind === "done") {
      closeDialog();
      toast({ title: t(resent.isNew ? "toast.created" : "toast.updated") });
      return;
    }
    if (resent.kind === "changedSince") {
      // Fields left as sent follow the row as it is now, so a change made elsewhere since isn't undone,
      // and start from it; the rest start from the row as the save left it
      const now = await rowNow(rereadMilestones, resent.row.id);
      if (now.kind === "gone") {
        closeDialog();
        toast({ title: t("toast.deletedElsewhere"), variant: "destructive" });
        return;
      }
      // (the row couldn't be read: fields follow the row as the save left it, and the form says so)
      const latest = now.kind === "found" ? now.latest : resent.row;
      const moved = followRow(form, resent.sent, pick(latest), {
        groups: [["rewardType", "rewardValue"]],
        asSent: (typedNow) => xpInWesternDigits(typedNow.rewardType, { ...typedNow }),
      });
      setEditingMilestone({ ...resent.row, ...Object.fromEntries(moved.map((field) => [field, latest[field]])) });
      toast({ title: t("toast.savedEarlier"), description: now.kind === "readFailed" ? getApiErrorMessage(now.error, tErr) : undefined });
      return;
    }
    // An edit checks the gift as the server has it now, and sends only what
    // changed, a value always with the kind it was written for
    let changed = Object.keys(values) as (keyof MilestoneFormValues)[];
    if (editingMilestone) {
      const now = await rowNow(rereadMilestones, editingMilestone.id);
      // (the server couldn't be read: nothing is saved, and the form stays as it is)
      if (now.kind === "readFailed") {
        toast({ title: t("toast.operationFailed"), description: getApiErrorMessage(now.error, tErr), variant: "destructive" });
        return;
      }
      if (now.kind === "gone") {
        closeDialog();
        toast({ title: t("toast.deletedElsewhere"), variant: "destructive" });
        return;
      }
      const standing = editStanding(values, pick(editingMilestone), pick(now.latest), [["rewardType", "rewardValue"]]);
      // Changed elsewhere and nothing of this admin's to keep: the row as it is now
      if (standing.state === "changedElsewhere" && standing.changed.length === 0) {
        closeDialog();
        toast({ title: t("toast.updatedElsewhere") });
        return;
      }
      if (standing.state === "changedElsewhere") {
        setEditingMilestone(now.latest);
        form.reset(standing.merged);
        standing.conflicts.forEach((field) => form.setError(field, { message: "changedElsewhere" }));
        toast({ title: t("toast.changedMeanwhile") });
        return;
      }
      changed = standing.changed;
      if (changed.length === 0) {
        closeDialog();
        return;
      }
    }
    const problems = fieldProblems(values, changed);
    if (problems.size > 0) {
      problems.forEach((message, field) => form.setError(field, { message }));
      return;
    }
    const saveKey = newSaveKey();
    const dto = Object.fromEntries(changed.map((field) => [field, values[field]])) as Partial<MilestoneFormValues>;
    const editing = editingMilestone;
    const save: PendingSave<MilestoneFormValues, MilestoneReward> = {
      sent: values,
      changes: editing ? dto : values,
      isNew: !editing,
      edited: editing ? { id: editing.id, opened: pick(editing) } : undefined,
      sentAt: Date.now(),
      send: editing ? () => updateMilestone.mutateAsync({ id: editing.id, dto, saveKey }) : () => createMilestone.mutateAsync({ dto: values, saveKey }),
    };
    if (!(await sendSave(save))) return;
    toast({ title: t(editing ? "toast.updated" : "toast.created") });
    closeDialog();
  };

  const handleDelete = async () => {
    if (!milestoneToDelete) return;
    // (the confirmation closes on confirm, so a delete coming back leaves any other one opened meanwhile alone)
    const id = milestoneToDelete;
    const settle = () => setMilestoneToDelete((current) => (current === id ? null : current));
    const sentOffline = offlineNow();
    try {
      await deleteMilestone.mutateAsync(id);
      toast({ title: t("toast.deleted") });
      settle();
    } catch (error) {
      const failure = saveFailure(error, sentOffline);
      // (already gone: deleted elsewhere)
      if (failure === "gone") {
        settle();
        toast({ title: t("toast.alreadyDeleted") });
        return;
      }
      // (not confirmed: the list, read again, shows whether it went)
      if (failure === "unknown") {
        settle();
        toast({ title: t("toast.unknownOutcome"), variant: "destructive" });
        return;
      }
      toast({ title: t("toast.deleteFailed"), description: getApiErrorMessage(error, tErr), variant: "destructive" });
    }
  };

  const columns = [
    {
      header: t("columns.level"),
      cell: (row: MilestoneReward) => (
        <Badge variant="default" className="text-xs">
          {t("levelBadge", { level: row.targetLevel })}
        </Badge>
      ),
    },
    {
      header: t("columns.title"),
      accessorFn: (row: MilestoneReward) => localizedText(locale, row.titleEn, row.title),
      className: "font-medium",
    },
    {
      header: t("columns.rewardType"),
      cell: (row: MilestoneReward) => (
        <Badge variant="outline">{t(`types.${row.rewardType}`)}</Badge>
      ),
    },
    {
      header: t("columns.value"),
      cell: (row: MilestoneReward) => (
        <span className="flex items-center gap-2">
          {/* A frame by its name, a number left to right, a title in the page's direction */}
          {row.rewardType === "AVATAR_FRAME" ? (
            <span>{frameNames.name(row.rewardValue)}</span>
          ) : (
            <span dir={row.rewardType === "TITLE" ? undefined : "ltr"}>{row.rewardValue}</span>
          )}
          {/* Set up before the rule: students see it as not ready until it's fixed */}
          {levelGiftProblem(row.rewardType, row.rewardValue) && <Badge variant="destructive">{t("needsFixing")}</Badge>}
        </span>
      ),
    },
    {
      header: t("columns.actions"),
      className: "w-[120px] text-right",
      cell: (row: MilestoneReward) => (
        <ConfigRowActions
          mosqueId={row.mosqueId}
          name={localizedText(locale, row.titleEn, row.title)}
          onEdit={() => handleOpenEdit(row)}
          onDelete={() => {
            setMilestoneToDelete(row.id);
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
        data={milestones}
        columns={columns}
        isLoading={isLoading}
        emptyState={{
          title: t("emptyState.title"),
          description: t("emptyState.description"),
        }}
      />

      <GenericDialog
        open={isDialogOpen}
        onOpenChange={showDialog}
        title={editingMilestone ? t("editTitle") : t("createTitle")}
      >
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="targetLevel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.targetLevel")}</FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        {...field} 
                        value={numberBoxValue(field.value)}
                        onChange={(e) => field.onChange(numberFromBox(e.target))} 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.title")}</FormLabel>
                    <FormControl>
                      <Input placeholder={t("form.titlePlaceholder")} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="rewardType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.rewardType")}</FormLabel>
                    {/* A new kind takes a new value: the old one (a frame, a number) means something else now */}
                    <Select
                      onValueChange={(kind) => {
                        // What was typed for the kind left is kept for a way back
                        typedFor.current[field.value] = form.getValues("rewardValue");
                        field.onChange(kind);
                        // Back to a kind: what was typed for it, or its saved value
                        form.setValue(
                          "rewardValue",
                          typedFor.current[kind] ?? (editingMilestone && editingMilestone.rewardType === kind ? editingMilestone.rewardValue : ""),
                        );
                        form.clearErrors("rewardValue");
                      }}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t("form.selectType")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {REWARD_TYPES.map((type) => (
                          <SelectItem key={type} value={type}>{t(`types.${type}`)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="rewardValue"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.rewardValue")}</FormLabel>
                    <FormControl>
                      <RewardValueInput
                        isFrame={form.watch("rewardType") === "AVATAR_FRAME"}
                        ref={field.ref}
                        name={field.name}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        placeholder={t("form.valuePlaceholder")}
                        framePlaceholder={t("form.framePlaceholder")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => showDialog(false)} disabled={form.formState.isSubmitting}>
                {t("form.cancel")}
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting || createMilestone.isPending || updateMilestone.isPending}>
                {editingMilestone ? t("form.save") : t("form.create")}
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
        isPending={deleteMilestone.isPending}
      />
    </div>
  );
}
