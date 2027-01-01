"use client";

/**
 * Adding a student and changing one: one form. Adding asks only what a
 * teacher knows on the first day (name, circle, guardian); changing shows
 * every detail. A teacher adds to the circles they teach, and a student's
 * circle is changed by the admin.
 */

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ChevronsUpDown, GraduationCap, Loader2, Plus, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useAuth, useCircle, useCircles, useCreateStudent, useMyCircles, type Student } from "@/hooks";
import { useUpdateStudent } from "@/hooks/use-students";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { PHONE_PATTERN } from "@/lib/phone";
import { cn } from "@/lib/utils";

type StudentFormDialogProps =
  | {
      /** Adding: the button that opens the form (a default one when left out) */
      student?: undefined;
      children?: React.ReactNode;
      /** The circle the new student joins, when the screen already knows it */
      defaultCircleId?: string;
      open?: undefined;
      onOpenChange?: undefined;
      circleFixed?: undefined;
    }
  | {
      /** Changing this student (the screen opens and closes the form) */
      student: Student | null;
      open: boolean;
      onOpenChange: (open: boolean) => void;
      /** The circle shows but can't be changed (the teacher's view) */
      circleFixed?: boolean;
      children?: undefined;
      defaultCircleId?: undefined;
    };

export function StudentFormDialog(props: StudentFormDialogProps) {
  const editing = props.student !== undefined;
  const t = useTranslations("Students");
  const tCommon = useTranslations("Common");
  const tErr = useTranslations("ApiErrors");
  const { toast } = useToast();
  const { isAdmin } = useAuth();

  const [ownOpen, setOwnOpen] = useState(false);
  const open = editing ? props.open : ownOpen;
  const setOpen = editing ? props.onOpenChange : setOwnOpen;

  const schema = z.object({
    name: z.string().trim().min(2, t("nameRequired")),
    circleId: z.string().min(1, t("circleRequired")),
    phone: z.string().regex(PHONE_PATTERN, tCommon("phoneInvalid")).optional(),
    dob: z.string().optional(),
    address: z.string().optional(),
    notes: z.string().optional(),
    guardianName: z.string().optional(),
    guardianPhone: z.string().regex(PHONE_PATTERN, tCommon("phoneInvalid")).optional(),
  });
  type FormData = z.infer<typeof schema>;
  const empty: FormData = { name: "", circleId: "", phone: "", dob: "", address: "", notes: "", guardianName: "", guardianPhone: "" };
  const form = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: empty });

  // The circles to choose from: the one the screen gave, or the admin's all, or the teacher's own
  const fixedCircleId = editing ? (props.circleFixed ? props.student?.circleId : undefined) : props.defaultCircleId;
  const knownCircleName = editing ? props.student?.circle?.name : undefined;
  const { data: givenCircle } = useCircle(fixedCircleId, { enabled: open && !!fixedCircleId && !knownCircleName });
  const { data: adminCircles = [], isLoading: adminLoading } = useCircles({ enabled: open && !fixedCircleId && isAdmin });
  const { data: teacherCircles = [], isLoading: teacherLoading } = useMyCircles({ enabled: open && !fixedCircleId && !isAdmin });
  const circles = useMemo(
    () => (fixedCircleId ? [] : isAdmin ? adminCircles : teacherCircles),
    [fixedCircleId, isAdmin, adminCircles, teacherCircles],
  );
  const circlesLoading = !fixedCircleId && (isAdmin ? adminLoading : teacherLoading);

  const circleId = form.watch("circleId");
  const fixedCircleName = knownCircleName ?? givenCircle?.name;
  const chosenCircleName = fixedCircleId ? fixedCircleName : circles.find((c) => c.id === circleId)?.name;

  // The form starts from the student when changing one, and empty (in the given circle) when adding
  useEffect(() => {
    if (!open) return;
    const student = editing ? props.student : null;
    form.reset(
      student
        ? {
            name: student.name ?? "",
            circleId: student.circleId ?? "",
            phone: student.phone ?? "",
            dob: student.dob?.split("T")[0] ?? "",
            address: student.address ?? "",
            notes: student.notes ?? "",
            guardianName: student.guardianName ?? "",
            guardianPhone: student.guardianPhone ?? "",
          }
        : { ...empty, circleId: fixedCircleId ?? "" },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once each time the form opens
  }, [open, editing ? props.student?.id : null]);

  // With one circle to choose from, it's chosen
  useEffect(() => {
    if (open && !fixedCircleId && !circleId && circles.length === 1) {
      form.setValue("circleId", circles[0]!.id, { shouldValidate: true });
    }
  }, [open, fixedCircleId, circleId, circles, form]);

  const create = useCreateStudent();
  const update = useUpdateStudent();
  const saving = create.isPending || update.isPending;

  const onSubmit = async (data: FormData) => {
    try {
      if (editing) {
        if (!props.student) return;
        // (an emptied detail is cleared)
        await update.mutateAsync({
          id: props.student.id,
          name: data.name,
          circleId: data.circleId,
          dob: data.dob ? new Date(data.dob).toISOString() : null,
          phone: data.phone || null,
          address: data.address || null,
          notes: data.notes || null,
          guardianName: data.guardianName || null,
          guardianPhone: data.guardianPhone || null,
        });
        toast({ title: tCommon("success"), description: t("studentUpdated") });
      } else {
        await create.mutateAsync({
          name: data.name,
          circleId: data.circleId,
          guardianName: data.guardianName || undefined,
          guardianPhone: data.guardianPhone || undefined,
        });
        toast({ title: t("studentAdded"), description: t("studentAddedDesc", { name: data.name }) });
      }
      setOpen(false);
    } catch (error) {
      toast({ variant: "destructive", title: tCommon("error"), description: getApiErrorMessage(error, tErr) });
    }
  };

  const text = (name: "name" | "address" | "guardianName", label: string, placeholder?: string) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input placeholder={placeholder ?? label} disabled={saving} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
  const phone = (name: "phone" | "guardianPhone", label: string) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <PhoneInput placeholder="+963 9xx xxx xxx" disabled={saving} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && setOpen(next)}>
      {!editing && (
        <DialogTrigger asChild>
          {props.children ?? (
            <Button>
              <Plus className="h-4 w-4 me-2" />
              {t("addStudent")}
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5" />
            {editing ? t("editStudent") : t("addStudent")}
          </DialogTitle>
          <DialogDescription>{editing ? t("editStudentDesc") : chosenCircleName ?? tCommon("add")}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {text("name", tCommon("name"), t("namePlaceholder"))}
            <CircleField
              label={t("circle")}
              fixedName={fixedCircleId ? (fixedCircleName ?? "…") : undefined}
              circles={circles}
              loading={circlesLoading}
              value={circleId}
              onChange={(id) => form.setValue("circleId", id, { shouldValidate: true })}
              disabled={saving}
              error={form.formState.errors.circleId?.message}
            />
            {editing && (
              <>
                {phone("phone", tCommon("phone"))}
                <FormField
                  control={form.control}
                  name="dob"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("dateOfBirth")}</FormLabel>
                      <FormControl>
                        <Input type="date" disabled={saving} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {text("address", t("address"), t("addressPlaceholder"))}
                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("notes")}</FormLabel>
                      <FormControl>
                        <Textarea placeholder={t("notesPlaceholder")} disabled={saving} className="resize-none" rows={3} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Separator />
                <h4 className="text-sm font-medium text-muted-foreground">{t("guardianInfo")}</h4>
              </>
            )}
            {text("guardianName", t("guardianName"), editing ? t("guardianNamePlaceholder") : undefined)}
            {phone("guardianPhone", t("guardianPhone"))}
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" disabled={saving || circlesLoading || !circleId} className="min-w-[100px]">
                {saving ? (
                  <Loader2 className="h-4 w-4 me-2 animate-spin" />
                ) : editing ? (
                  <Save className="h-4 w-4 me-2" />
                ) : null}
                {saving ? tCommon("saving") : editing ? tCommon("save") : tCommon("add")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/** The student's circle: shown when it's fixed or the only one, chosen from a searchable list otherwise */
function CircleField({
  label,
  fixedName,
  circles,
  loading,
  value,
  onChange,
  disabled,
  error,
}: {
  label: string;
  fixedName?: string;
  circles: Array<{ id: string; name: string }>;
  loading: boolean;
  value: string;
  onChange: (id: string) => void;
  disabled: boolean;
  error?: string;
}) {
  const t = useTranslations("Students");
  const tCommon = useTranslations("Common");
  const [open, setOpen] = useState(false);
  const chosen = circles.find((circle) => circle.id === value);

  if (loading) {
    return (
      <div className="space-y-2">
        <div className="h-4 w-20 animate-pulse rounded bg-muted/50" />
        <div className="h-10 w-full animate-pulse rounded border border-dashed bg-muted/30" />
      </div>
    );
  }
  const shown = fixedName ?? (circles.length === 1 ? circles[0]!.name : undefined);
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      {shown ? (
        <div className="flex items-center justify-between rounded-lg border border-primary/10 bg-primary/5 p-3">
          <span className="h-2 w-2 rounded-full bg-primary" />
          <span className="text-sm font-bold text-primary">{shown}</span>
        </div>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className={cn("w-full justify-between font-normal", !chosen && "text-muted-foreground")}
              disabled={disabled}
            >
              {chosen?.name ?? t("selectCircle")}
              <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command>
              <CommandInput placeholder={tCommon("search")} />
              <CommandList>
                <CommandEmpty>{tCommon("noData")}</CommandEmpty>
                <CommandGroup>
                  {circles.map((circle) => (
                    <CommandItem
                      key={circle.id}
                      value={circle.name}
                      onSelect={() => {
                        onChange(circle.id);
                        setOpen(false);
                      }}
                    >
                      <Check className={cn("h-4 w-4 me-2", value === circle.id ? "opacity-100" : "opacity-0")} />
                      {circle.name}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      )}
      {error && <p className="text-[0.8rem] font-medium text-destructive">{error}</p>}
    </div>
  );
}
