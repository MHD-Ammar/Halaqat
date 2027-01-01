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

import { GenericDialog } from "@/components/shared/generic-dialog";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { numberBoxValue, numberFromBox, wholeNumber } from "@/lib/number-box";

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

  const numberBox = (name: "xpReward" | "target", label: string, hint?: string) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type="number"
              inputMode="numeric"
              {...field}
              value={numberBoxValue(field.value)}
              onChange={(e) => field.onChange(numberFromBox(e.target))}
            />
          </FormControl>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <GenericDialog open={open} onOpenChange={onOpenChange} title={quest ? t("editTitle") : t("createTitle")}>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSave)} className="space-y-4">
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
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("form.description")}</FormLabel>
                <FormControl>
                  <Input placeholder={t("form.descPlaceholder")} {...field} value={field.value ?? ""} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("form.category")}</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t("form.selectCategory")} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {Object.values(QuestCategory).map((c) => (
                        <SelectItem key={c} value={c}>
                          {tCategory(c)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="frequency"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("form.frequency")}</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t("form.selectFrequency")} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {Object.values(QuestFrequency).map((f) => (
                        <SelectItem key={f} value={f}>
                          {tFrequency(f)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            {numberBox("xpReward", t("form.xpReward"))}
            <FormField
              control={form.control}
              name="icon"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("form.icon")}</FormLabel>
                  <FormControl>
                    <Input placeholder="⭐" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          {full && (
            <>
              <div className="grid grid-cols-2 gap-4">
                {numberBox("target", tHub("form.target"), tHub("form.targetDesc"))}
                <FormField
                  control={form.control}
                  name="targetUnit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{tHub("form.targetUnit")}</FormLabel>
                      <FormControl>
                        <Input placeholder={tHub("form.targetUnitPlaceholder")} {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormDescription>{tHub("form.targetUnitDesc")}</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                    <div className="space-y-0.5">
                      <FormLabel className="text-base">{tHub("form.activeStatus")}</FormLabel>
                      <FormDescription>{tHub("form.activeDesc")}</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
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
