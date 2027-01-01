"use client";

/**
 * The mosque's seasons (ADR 0003): 8 weeks from a Saturday, with a name and a
 * story. The admin picks a free Saturday after today; a season that hasn't
 * started can be moved or removed, and one that has started keeps its dates.
 */

import { SEASON, seasonEndOf, seasonState, seasonsOverlap, type SeasonView } from "@halaqat/types";
import { Flag, Pencil, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCreateSeason, useRemoveSeason, useSeasons, useUpdateSeason } from "@/hooks/use-seasons";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { addDays, formatDate } from "@/lib/utils";

/** How many Saturdays ahead the start list offers (about a year) */
const SATURDAYS_OFFERED = 52;

/** The Saturdays after today, a year ahead */
function saturdaysAfter(today: string): string[] {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const first = addDays(today, ((6 - weekday + 7) % 7) || 7);
  return Array.from({ length: SATURDAYS_OFFERED }, (_, i) => addDays(first, i * 7));
}

const stateOf = (season: SeasonView, today: string) => seasonState(season.startsOn, season.endsOn, today);

export function SeasonsTab() {
  const t = useTranslations("Seasons");
  const tCommon = useTranslations("Common");
  const tErr = useTranslations("ApiErrors");
  const locale = useLocale();
  const { toast } = useToast();
  const { data } = useSeasons();
  const create = useCreateSeason();
  const update = useUpdateSeason();
  const remove = useRemoveSeason();

  const [editing, setEditing] = useState<SeasonView | null>(null);
  const [name, setName] = useState("");
  const [story, setStory] = useState("");
  const [pickedStart, setStart] = useState("");
  const [confirmRemove, setConfirmRemove] = useState<SeasonView | null>(null);

  const today = data?.today ?? "";
  const seasons = data?.seasons ?? [];
  const dateText = (day: string) => formatDate(locale, day, { day: "numeric", month: "long", year: "numeric" });
  const editingStarted = !!editing && stateOf(editing, today) !== "upcoming";
  // Saturdays whose 8 weeks share no day with another season
  const free = today
    ? saturdaysAfter(today).filter((day) =>
        seasons.every((s) => s.id === editing?.id || !seasonsOverlap(s.startsOn, day)),
      )
    : [];
  const startsOn = editingStarted ? editing.startsOn : pickedStart || free[0] || "";
  const pending = create.isPending || update.isPending;

  const clear = () => {
    setEditing(null);
    setName("");
    setStory("");
    setStart("");
  };

  const startEdit = (season: SeasonView) => {
    setEditing(season);
    setName(season.name);
    setStory(season.story ?? "");
    setStart(season.startsOn);
  };

  const save = async () => {
    try {
      if (editing) {
        await update.mutateAsync({
          id: editing.id,
          name: name.trim(),
          story: story.trim(),
          ...(editingStarted ? {} : { startsOn }),
        });
        toast({ title: t("saved") });
      } else {
        await create.mutateAsync({ name: name.trim(), story: story.trim() || undefined, startsOn });
        toast({ title: t("added") });
      }
      clear();
    } catch (error) {
      toast({ variant: "destructive", title: t("saveFailed"), description: getApiErrorMessage(error, tErr) });
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Flag className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="season-name">{t("nameLabel")}</Label>
            <Input id="season-name" value={name} maxLength={SEASON.nameMax} onChange={(e) => setName(e.target.value)} placeholder={t("namePlaceholder")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="season-story">{t("storyLabel")}</Label>
            <Textarea id="season-story" value={story} maxLength={SEASON.storyMax} rows={2} onChange={(e) => setStory(e.target.value)} placeholder={t("storyPlaceholder")} />
          </div>
          <div className="space-y-1">
            <Label>{t("startLabel")}</Label>
            {editingStarted ? (
              <p className="text-sm text-muted-foreground">{t("startedNote")}</p>
            ) : (
              <Select value={startsOn} onValueChange={setStart}>
                <SelectTrigger className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {free.map((day) => (
                    <SelectItem key={day} value={day}>
                      {dateText(day)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {startsOn && <p className="text-sm text-muted-foreground">{t("endsOn", { date: dateText(seasonEndOf(startsOn)) })}</p>}
          </div>
          <div className="flex gap-2">
            <Button className="h-11 flex-1" onClick={save} disabled={pending || !name.trim() || !startsOn}>
              {editing ? t("saveChanges") : t("add")}
            </Button>
            {editing && (
              <Button variant="outline" className="h-11" onClick={clear}>
                {t("cancelEdit")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {seasons.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      ) : (
        <div className="space-y-2">
          {seasons.map((season) => {
            const state = stateOf(season, today);
            return (
              <Card key={season.id}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{season.name}</span>
                    <Badge variant={state === "running" ? "default" : "secondary"}>{t(`state.${state}`)}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{t("dates", { start: dateText(season.startsOn), end: dateText(season.endsOn) })}</p>
                  {season.story && <p className="text-sm">{season.story}</p>}
                  {state !== "ended" && (
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" className="gap-2" onClick={() => startEdit(season)}>
                        <Pencil className="h-4 w-4" />
                        {t("edit")}
                      </Button>
                      {state === "upcoming" && (
                        <Button variant="ghost" size="sm" className="gap-2 text-destructive" onClick={() => setConfirmRemove(season)}>
                          <Trash2 className="h-4 w-4" />
                          {t("remove")}
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmationDialog
        open={!!confirmRemove}
        onOpenChange={(o) => !o && setConfirmRemove(null)}
        title={t("removeTitle")}
        description={confirmRemove ? t("removeDescription", { name: confirmRemove.name }) : ""}
        confirmLabel={t("remove")}
        cancelLabel={tCommon("cancel")}
        variant="destructive"
        isPending={remove.isPending}
        onConfirm={async () => {
          if (!confirmRemove) return;
          try {
            await remove.mutateAsync(confirmRemove.id);
            if (editing?.id === confirmRemove.id) clear();
            toast({ title: t("removed") });
          } catch (error) {
            toast({ variant: "destructive", title: t("removeFailed"), description: getApiErrorMessage(error, tErr) });
          }
          setConfirmRemove(null);
        }}
      />
    </div>
  );
}
