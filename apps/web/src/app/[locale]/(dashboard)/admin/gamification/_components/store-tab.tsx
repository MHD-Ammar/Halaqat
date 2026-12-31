"use client";

import { LEVEL_GIFT_MAX_XP, SELLABLE_STORE_ITEM_TYPES, StoreItemType, clashesWithLevelTitle, storeItemProblem, editStanding, REWARD_FIELD_LIMITS as LIMITS, STORE_FORM_MESSAGES, changedFields, sameFieldValue, xpInWesternDigits } from "@halaqat/types";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
  FormDescription,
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAdminStoreItems, useRereadStoreItems, useCreateStoreItem, useUpdateStoreItem, useDeleteStoreItem, useSetStoreItemActive, useItemsBeingSaved, type StoreItemChange, type StoreItem } from "@/hooks/use-admin-store-items";
import { useAvatarFrames } from "@/hooks/use-avatar-frames";
import { useToast } from "@/hooks/use-toast";
import { extractApiMessage, getApiErrorMessage } from "@/lib/api-error";
import { limitValues } from "@/lib/form-limits";
import { newSaveKey } from "@/lib/form-requests";
import { changedSinceSent, followRow, offlineNow, rowNow, saveFailure, useSaveDialog, type PendingSave } from "@/lib/form-save";
import { numberBoxValue, numberFromBox, wholeNumber } from "@/lib/number-box";
import { characterCount, localizedText } from "@/lib/utils";

import { rewardProblemKey } from "./reward-problem";

const storeItemSchema = z.object({
  name: z.string(),
  nameAr: z.string(),
  description: z.string().optional().nullable(),
  descriptionAr: z.string().optional().nullable(),
  type: z.enum(SELLABLE_STORE_ITEM_TYPES as [StoreItemType, ...StoreItemType[]]),
  xpCost: wholeNumber(0),
  rewardValue: z.string(),
  icon: z.string(),
  isActive: z.boolean(),
  minLevel: wholeNumber(1),
  maxPerStudent: wholeNumber(0).nullable(),
  stock: wholeNumber(0).nullable(),
});

type StoreItemFormValues = z.infer<typeof storeItemSchema>;

/**
 * The checks a field must pass when it is set or changed; an older item's
 * field left as it was keeps its value (it isn't sent or checked)
 */
const CHECKS: { [K in "name" | "nameAr" | "icon" | "rewardValue"]: (value: string) => string | null } = {
  name: (name) => (characterCount(name.trim()) < LIMITS.itemNameMin || characterCount(name.trim()) > LIMITS.text ? "nameLength" : null),
  nameAr: (name) => (characterCount(name.trim()) < LIMITS.itemNameMin || characterCount(name.trim()) > LIMITS.text ? "nameLength" : null),
  icon: (icon) => (icon.trim() === "" ? "required" : characterCount(icon.trim()) > LIMITS.icon ? "iconTooLong" : null),
  rewardValue: (value) => (value.trim() === "" ? "required" : characterCount(value.trim()) > LIMITS.text ? "tooLong" : null),
};


/** An item's fields without its stock, which students' purchases change */
const withoutStock = ({ stock: _stock, ...rest }: StoreItemFormValues) => rest;
/** What an edit sends, less its stock (and the stock it was read at) */
const withoutStockChanges = ({ stock: _stock, stockWas: _stockWas, ...rest }: PendingSave<StoreItemFormValues, StoreItem>["changes"]) => rest;

/** An item's fields as the form holds them */
// (an XP value in Western digits, as a save would store it, so an older one stored otherwise isn't taken for a change)
const pickItem = (item: StoreItem): StoreItemFormValues =>
  xpInWesternDigits(item.type, {
    name: item.name,
    nameAr: item.nameAr,
    description: item.description,
    descriptionAr: item.descriptionAr,
    type: item.type,
    xpCost: item.xpCost,
    rewardValue: item.rewardValue,
    icon: item.icon,
    isActive: item.isActive,
    minLevel: item.minLevel,
    maxPerStudent: item.maxPerStudent,
    stock: item.stock,
  });


export function StoreTab() {
  const t = useTranslations("GamificationHub.store");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const tAdmin = useTranslations("AdminGamification");
  const tErr = useTranslations("ApiErrors");
  const tValidation = useTranslations("Validation");
  const frameNames = useAvatarFrames();
  const { data: storeItems = [], isLoading } = useAdminStoreItems();
  const rereadItems = useRereadStoreItems();
  const createItem = useCreateStoreItem();
  const updateItem = useUpdateStoreItem();
  const deleteItem = useDeleteStoreItem();
  const setItemActive = useSetStoreItemActive();
  const itemsBeingSaved = useItemsBeingSaved();
  const { toast } = useToast();

  // What the admin typed for each kind in this opening, kept for a way back to it
  const typedFor = useRef<Partial<Record<string, string>>>({});
  const [editingItem, setEditingItem] = useState<StoreItem | null>(null);
  
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);

  const form = useForm<StoreItemFormValues>({
    resolver: zodResolver(storeItemSchema),
    defaultValues: {
      name: "",
      nameAr: "",
      description: "",
      descriptionAr: "",
      type: StoreItemType.REAL_WORLD,
      xpCost: 100,
      rewardValue: "",
      icon: "🎁",
      isActive: true,
      minLevel: 1,
      maxPerStudent: null,
      stock: null,
    },
  });
  const { isDialogOpen, showDialog, closeDialog, sendSave, resendPending } = useSaveDialog<StoreItemFormValues, StoreItem>(form, {
    noAnswer: () => toast({ title: t("toast.noAnswer"), variant: "destructive" }),
    failed: async (error, failure) => {
      if (failure === "gone" && editingItem) {
        closeDialog();
        toast({ title: t("toast.deletedElsewhere"), variant: "destructive" });
        return;
      }
      // A purchase landed while saving a new stock: nothing was saved; the stock now is shown, what was typed stays
      if (editingItem && extractApiMessage(error, true) === STORE_FORM_MESSAGES.stockMoved) {
        const now = await rowNow(rereadItems, editingItem.id);
        if (now.kind === "gone") {
          closeDialog();
          toast({ title: t("toast.deletedElsewhere"), variant: "destructive" });
          return;
        }
        if (now.kind === "found") {
          // Only the stock moves on: any other change made meanwhile is still found by the next save's check
          setEditingItem({ ...editingItem, stock: now.latest.stock });
          toast({ title: t("toast.stockMovedMeanwhile", { stock: now.latest.stock ?? t("form.unlimited") }) });
          return;
        }
      }
      toast({ title: t("toast.operationFailed"), description: getApiErrorMessage(error, tErr, { frames: frameNames.list }), variant: "destructive" });
    },
    // An edit goes again only while no other admin has changed what it sends (checked against the
    // row the save came from, whatever the form shows now)
    mayResend: async (save) => {
      if (!save.edited) return "resend";
      const now = await rowNow(rereadItems, save.edited.id);
      if (now.kind === "readFailed") {
        toast({ title: t("toast.operationFailed"), description: getApiErrorMessage(now.error, tErr), variant: "destructive" });
        return "stop";
      }
      if (now.kind === "gone") {
        closeDialog();
        toast({ title: t("toast.deletedElsewhere"), variant: "destructive" });
        return "stop";
      }
      // (the stock aside: purchases move it all the time, and the server checks a new stock itself)
      return changedSinceSent(withoutStockChanges(save.changes), save.edited.opened, pickItem(now.latest)) ? "drop" : "resend";
    },
    uncertain: (why) => toast({ title: t(`toast.earlier_${why}`), variant: "destructive" }),
  });

  const handleOpenCreate = () => {
    setEditingItem(null);
    typedFor.current = {};
    form.reset({
      name: "",
      nameAr: "",
      description: "",
      descriptionAr: "",
      type: StoreItemType.REAL_WORLD,
      xpCost: 100,
      rewardValue: "",
      icon: "🎁",
      isActive: true,
      minLevel: 1,
      maxPerStudent: null,
      stock: null,
    });
    showDialog(true);
  };

  const handleOpenEdit = (item: StoreItem) => {
    setEditingItem(item);
    typedFor.current = {};
    form.reset(pickItem(item));
    showDialog(true);
  };

  /**
   * Every field's problem at once (the reward's, then each changed field's),
   * so one save says all there is to fix
   */
  const fieldProblems = (values: StoreItemFormValues, changed: (keyof StoreItemFormValues)[]) => {
  // Like the server, an older item keeps its reward when only other fields change
  const unchanged =
    editingItem !== null &&
    editingItem.type === values.type &&
    (editingItem.rewardValue ?? "").trim() === (values.rewardValue ?? "").trim();
  // Every field's problem is shown at once, so one save says all there is to fix
  const problems = new Map<keyof StoreItemFormValues, string>();
  // A level-up would replace a title that reuses a level title's name
  if (!unchanged && values.type === StoreItemType.TITLE && clashesWithLevelTitle(values.rewardValue)) {
    problems.set("rewardValue", t("levelTitleTaken"));
  }
  // An item that can't give what it sells (a frame the app can't draw, XP
  // that isn't a whole number, a title with no text) would sell nothing
  const key = unchanged ? null : rewardProblemKey(storeItemProblem(values.type, values.rewardValue));
  if (key && !problems.has("rewardValue")) problems.set("rewardValue", t(key, { frames: frameNames.list, max: String(LEVEL_GIFT_MAX_XP) }));
  for (const field of ["name", "nameAr", "icon", "rewardValue"] as const) {
    const problem = changed.includes(field) ? CHECKS[field](values[field]) : null;
    if (problem && !problems.has(field)) problems.set(field, tValidation(problem, limitValues));
  }
    return problems;
  };

  /** The fields changed since the form opened (every field of a new one) */
  const changedSinceOpen = (values: StoreItemFormValues) => (editingItem ? changedFields(values, pickItem(editingItem)) : (Object.keys(values) as (keyof StoreItemFormValues)[]));

  /** A save the schema stops (a number field) still shows the other fields' problems */
  const onInvalid = (errors: FieldErrors<StoreItemFormValues>) => {
    const values = form.getValues();
    fieldProblems(values, changedSinceOpen(values)).forEach((message, field) => {
      if (!errors[field]) form.setError(field, { message });
    });
  };

  const onSubmit = async (typed: StoreItemFormValues) => {
    // (as the server saves it: an XP value in Western digits, so comparing with the server's row is fair)
    const values = xpInWesternDigits(typed.type, { ...typed });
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
      const now = await rowNow(rereadItems, resent.row.id);
      if (now.kind === "gone") {
        closeDialog();
        toast({ title: t("toast.deletedElsewhere"), variant: "destructive" });
        return;
      }
      // (the row couldn't be read: fields follow the row as the save left it, and the form says so)
      const latest = now.kind === "found" ? now.latest : resent.row;
      const moved = followRow(form, resent.sent, pickItem(latest), {
        groups: [["type", "rewardValue"]],
        asSent: (typedNow) => xpInWesternDigits(typedNow.type, { ...typedNow }),
      });
      setEditingItem({ ...resent.row, ...Object.fromEntries(moved.map((field) => [field, latest[field]])) });
      toast({ title: t("toast.savedEarlier"), description: now.kind === "readFailed" ? getApiErrorMessage(now.error, tErr) : undefined });
      return;
    }
    // An edit checks the item as the server has it now and sends only what
    // this admin changed (a value always with its kind), so it doesn't undo a
    // change another admin saved
    let changed = Object.keys(values) as (keyof StoreItemFormValues)[];
    // The stock the server held at the last read, which a new stock is saved against
    let stockWas: number | null = null;
    if (editingItem) {
      const now = await rowNow(rereadItems, editingItem.id);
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
      const { latest } = now;
      // The stock is compared on its own: students' purchases lower it all the time
      const standing = editStanding(withoutStock(values), withoutStock(pickItem(editingItem)), withoutStock(pickItem(latest)), [["type", "rewardValue"]]);
      // A stock set to what the item holds now needs nothing sent
      const stockChanged = !sameFieldValue(values.stock, editingItem.stock) && !sameFieldValue(values.stock, latest.stock);
      // A stock this admin set from a number that has changed since they last saw it (purchases,
      // a restock): asked every time, so a typed stock never writes over a purchase
      const stockMoved = stockChanged && !sameFieldValue(latest.stock, editingItem.stock);
      const stockNow = t("toast.stockNow", { stock: latest.stock ?? t("form.unlimited") });
      if (standing.state === "changedElsewhere" && standing.changed.length === 0 && !stockChanged) {
        closeDialog();
        toast({ title: t("toast.updatedElsewhere") });
        return;
      }
      if (standing.state === "changedElsewhere") {
        setEditingItem(latest);
        // The stock this admin typed stays; a field both changed shows the other change
        form.reset({ ...standing.merged, stock: stockChanged ? values.stock : latest.stock });
        standing.conflicts.forEach((field) => form.setError(field, { message: "changedElsewhere" }));
        toast({ title: t("toast.changedMeanwhile"), description: stockMoved ? stockNow : undefined });
        return;
      }
      if (stockMoved) {
        setEditingItem(latest);
        toast({ title: t("toast.stockMovedMeanwhile", { stock: latest.stock ?? t("form.unlimited") }) });
        return;
      }
      changed = [...standing.changed, ...(stockChanged ? (["stock"] as const) : [])];
      stockWas = latest.stock;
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
    const dto = Object.fromEntries(changed.map((field) => [field, values[field]])) as StoreItemChange;
    // A new stock is saved only from the number read just now, so a purchase meanwhile isn't undone
    if (changed.includes("stock")) dto.stockWas = stockWas;
    const editing = editingItem;
    const save: PendingSave<StoreItemFormValues, StoreItem> = {
      sent: values,
      changes: editing ? dto : values,
      isNew: !editing,
      edited: editing ? { id: editing.id, opened: pickItem(editing) } : undefined,
      sentAt: Date.now(),
      send: editing ? () => updateItem.mutateAsync({ id: editing.id, dto, saveKey }) : () => createItem.mutateAsync({ dto: values, saveKey }),
    };
    if (!(await sendSave(save))) return;
    toast({ title: t(editing ? "toast.updated" : "toast.created") });
    closeDialog();
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;
    // (the confirmation closes on confirm, so a delete coming back leaves any other one opened meanwhile alone)
    const id = itemToDelete;
    const settle = () => setItemToDelete((current) => (current === id ? null : current));
    const sentOffline = offlineNow();
    try {
      await deleteItem.mutateAsync(id);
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
      header: t("columns.icon"),
      cell: (row: StoreItem) => <span className="text-2xl">{row.icon}</span>,
    },
    {
      header: t("columns.name"),
      accessorFn: (row: StoreItem) => row.nameAr,
      className: "font-medium",
    },
    {
      header: t("columns.type"),
      cell: (row: StoreItem) => (
        <span className="flex items-center gap-2">
          <Badge variant="outline">{t(`types.${row.type}`)}</Badge>
          {/* Set up before the rule: students don't see it until it's fixed */}
          {storeItemProblem(row.type, row.rewardValue) && <Badge variant="destructive">{t("needsFixing")}</Badge>}
        </span>
      ),
    },
    {
      header: t("columns.cost"),
      accessorFn: (row: StoreItem) => tCommon("xpAmount", { xp: row.xpCost }),
    },
    {
      header: t("columns.level"),
      accessorFn: (row: StoreItem) => tCommon("levelShort", { level: row.minLevel }),
    },
    {
      header: t("columns.stock"),
      cell: (row: StoreItem) => (
        <span className="text-sm text-muted-foreground">
          {row.stock === null ? t("form.unlimited") : row.stock}
        </span>
      ),
    },
    {
      header: t("columns.status"),
      cell: (row: StoreItem) => (
        <Badge variant={row.isActive ? "default" : "secondary"}>
          {row.isActive ? t("columns.active") : t("columns.inactive")}
        </Badge>
      ),
    },
    {
      header: t("columns.actions"),
      className: "w-[160px] text-right",
      cell: (row: StoreItem) => (
        <div className="flex items-center justify-end gap-2">
          <Switch
            checked={row.isActive}
            onCheckedChange={(isActive) => {
              const sentOffline = offlineNow();
              // (awaited, so the answer shows even if the admin leaves the tab meanwhile)
              void setItemActive
                .mutateAsync({ id: row.id, isActive })
                .then(() => toast({ title: t("toast.updated") }))
                .catch((error: unknown) =>
                  // (not confirmed: the list, read again, shows whether it went)
                  saveFailure(error, sentOffline) === "unknown"
                    ? toast({ title: t("toast.unknownOutcome"), variant: "destructive" })
                    : toast({ title: t("toast.operationFailed"), description: getApiErrorMessage(error, tErr), variant: "destructive" }),
                );
            }}
            // (only the row being saved waits)
            disabled={itemsBeingSaved.includes(row.id)}
            aria-label={t("rowActions.onSale", { name: localizedText(locale, row.name, row.nameAr) })}
          />
          <Button
            variant="outline"
            size="icon"
            onClick={() => handleOpenEdit(row)}
            aria-label={tAdmin("rowEdit", { name: localizedText(locale, row.name, row.nameAr) })}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-destructive hover:bg-destructive/10"
            onClick={() => {
              setItemToDelete(row.id);
              setDeleteDialogOpen(true);
            }}
            aria-label={tAdmin("rowDelete", { name: localizedText(locale, row.name, row.nameAr) })}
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
        data={storeItems}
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
        title={editingItem ? t("editTitle") : t("createTitle")}
      >
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="nameAr"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.nameAr")}</FormLabel>
                    <FormControl>
                      <Input placeholder={t("form.placeholderNameAr")} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.nameEn")}</FormLabel>
                    <FormControl>
                      <Input placeholder={t("form.placeholderNameEn")} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="descriptionAr"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.descAr")}</FormLabel>
                    <FormControl>
                      <Textarea {...field} value={field.value || ""} />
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
                    <FormLabel>{t("form.descEn")}</FormLabel>
                    <FormControl>
                      <Textarea {...field} value={field.value || ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.type")}</FormLabel>
                    {/* A new kind takes a new value: the old one (a frame, a number) means something else now */}
                    <Select
                      onValueChange={(kind) => {
                        // What was typed for the kind left is kept for a way back
                        typedFor.current[field.value] = form.getValues("rewardValue");
                        field.onChange(kind);
                        // Back to a kind: what was typed for it, or its saved value
                        form.setValue(
                          "rewardValue",
                          typedFor.current[kind] ?? (editingItem && editingItem.type === kind ? (editingItem.rewardValue ?? "") : ""),
                        );
                        form.clearErrors("rewardValue");
                      }}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {SELLABLE_STORE_ITEM_TYPES
                          .map((type) => (
                            <SelectItem key={type} value={type}>
                              {t(`types.${type}`)}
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
                name="icon"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.icon")}</FormLabel>
                    <FormControl>
                      <Input placeholder="🎁" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="xpCost"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.xpCost")}</FormLabel>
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
                name="minLevel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.minLevel")}</FormLabel>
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
                name="rewardValue"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.rewardValue")}</FormLabel>
                    <FormControl>
                      <RewardValueInput
                        isFrame={form.watch("type") === "AVATAR_FRAME"}
                        ref={field.ref}
                        name={field.name}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        placeholder={t("form.placeholderRewardValue")}
                        framePlaceholder={t("form.framePlaceholder")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="maxPerStudent"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.maxPerStudent")}</FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        placeholder={t("form.unlimited")}
                        {...field} 
                        value={numberBoxValue(field.value)}
                        // (a cleared box means no limit; an entry that isn't a number is refused)
                        onChange={(e) => field.onChange(numberFromBox(e.target, null))} 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="stock"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.stock")}</FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        placeholder={t("form.unlimited")}
                        {...field} 
                        value={numberBoxValue(field.value)}
                        // (a cleared box means no limit; an entry that isn't a number is refused)
                        onChange={(e) => field.onChange(numberFromBox(e.target, null))} 
                      />
                    </FormControl>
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
                    <FormLabel className="text-base">{t("form.status")}</FormLabel>
                    <FormDescription>
                      {t("form.activeDesc")}
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => showDialog(false)} disabled={form.formState.isSubmitting}>
                {t("form.cancel")}
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting || createItem.isPending || updateItem.isPending}>
                {editingItem ? t("form.save") : t("form.create")}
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
        isPending={deleteItem.isPending}
      />
    </div>
  );
}
