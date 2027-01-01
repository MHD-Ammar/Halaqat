"use client";

/**
 * Adding or changing a quest: the admin's mosque-wide quests (with a target
 * and an on/off switch) and a teacher's quests for their circle. One form, so
 * both stay alike.
 */

import { QuestCategory, QuestFrequency } from "@halaqat/types";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import * as z from "zod";

import { NumberField, SelectField, SwitchField, TextField } from "@/components/shared/form-fields";
import { GenericDialog } from "@/components/shared/generic-dialog";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { wholeNumber } from "@/lib/number-box";

const questSchema = z.object({
  title: z.string().trim().min(2, "required"),
  description: z.string().optional().nullable(),
  category: z.nativeEnum(QuestCategory),
  frequency: z.nativeEnum(QuestFrequency),
  xpReward: wholeNumber(0),
  icon: z.string().trim().min(1, "required"),
  isActive: z.boolean(),
  target: wholeNumber(1),
  targetUnit: z.string().optional().nullable(),
});
export type QuestFormValues = z.infer<typeof questSchema>;

const EMPTY: QuestFormValues = {
  title: "",
  description: "",
  category: QuestCategory.GENERAL,
  frequency: QuestFrequency.DAILY,
  xpReward: 10,
  icon: "⭐",
  isActive: true,
  target: 1,
  targetUnit: "",
};

export function QuestFormDialog({
  open,
  onOpenChange,
  quest,
  onSave,
  saving,
  namespace,
  full,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The quest being changed, or null when adding one */
  quest: Partial<QuestFormValues> | null;
  onSave: (values: QuestFormValues) => Promise<void>;
  saving: boolean;
  /** Where the screen's words live: the admin's hub or the teacher's circle quests */
  namespace: "GamificationHub.quests" | "CircleQuests";
  /** The admin's form: a target (how many times) and an on/off switch too */
  full: boolean;
}) {
  const t = useTranslations(namespace);
  const tHub = useTranslations("GamificationHub.quests");
  const tCategory = useTranslations("QuestCategory");
  const tFrequency = useTranslations("QuestFrequency");
  const form = useForm<QuestFormValues>({ resolver: zodResolver(questSchema), defaultValues: EMPTY });

  useEffect(() => {
    if (!open) return;
    form.reset({
      ...EMPTY,
      ...quest,
      description: quest?.description ?? "",
      target: quest?.target ?? 1,
      targetUnit: quest?.targetUnit ?? "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once each time the form opens
  }, [open]);

  return (
    <GenericDialog open={open} onOpenChange={onOpenChange} title={quest ? t("editTitle") : t("createTitle")}>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSave)} className="space-y-4">
          <TextField
            control={form.control}
            name="title"
            label={t("form.title")}
            placeholder={t("form.titlePlaceholder")}
          />
          <TextField
            control={form.control}
            name="description"
            label={t("form.description")}
            placeholder={t("form.descPlaceholder")}
          />
          <div className="grid grid-cols-2 gap-4">
            <SelectField
              control={form.control}
              name="category"
              label={t("form.category")}
              placeholder={t("form.selectCategory")}
              options={Object.values(QuestCategory).map((c) => ({ value: c, label: tCategory(c) }))}
            />
            <SelectField
              control={form.control}
              name="frequency"
              label={t("form.frequency")}
              placeholder={t("form.selectFrequency")}
              options={Object.values(QuestFrequency).map((f) => ({ value: f, label: tFrequency(f) }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <NumberField control={form.control} name="xpReward" label={t("form.xpReward")} />
            <TextField control={form.control} name="icon" label={t("form.icon")} placeholder="⭐" />
          </div>
          {full && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <NumberField control={form.control} name="target" label={tHub("form.target")} hint={tHub("form.targetDesc")} />
                <TextField
                  control={form.control}
                  name="targetUnit"
                  label={tHub("form.targetUnit")}
                  hint={tHub("form.targetUnitDesc")}
                  placeholder={tHub("form.targetUnitPlaceholder")}
                />
              </div>
              <SwitchField
                control={form.control}
                name="isActive"
                label={tHub("form.activeStatus")}
                hint={tHub("form.activeDesc")}
              />
            </>
          )}
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("form.cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {quest ? t("form.save") : t("form.create")}
            </Button>
          </div>
        </form>
      </Form>
    </GenericDialog>
  );
}
