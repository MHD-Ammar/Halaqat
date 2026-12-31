"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface ConfigRowActionsProps {
  /** Platform defaults (mosqueId null) are shared by every mosque and read-only here. */
  mosqueId: string | null;
  /** The row's name as the table shows it, so a screen reader says which row each button is for */
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * Edit / delete buttons for a gamification config row (quest, milestone,
 * achievement). Platform defaults get a badge instead, because the API only
 * lets an admin change their own mosque's rows.
 */
export function ConfigRowActions({ mosqueId, name, onEdit, onDelete }: ConfigRowActionsProps) {
  const t = useTranslations("AdminGamification");

  if (mosqueId === null) {
    return (
      <div className="flex justify-end">
        <Badge variant="secondary" title={t("platformDefaultHint")}>
          {t("platformDefault")}
        </Badge>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end gap-2">
      <Button variant="outline" size="icon" onClick={onEdit} aria-label={t("rowEdit", { name })}>
        <Pencil className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="text-destructive hover:bg-destructive/10"
        onClick={onDelete}
        aria-label={t("rowDelete", { name })}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}
