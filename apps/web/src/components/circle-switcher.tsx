"use client";

/**
 * CircleSwitcher Component
 *
 * Lets a teacher with more than one circle pick the circle they work in.
 * Shows nothing for a teacher with one circle. `disabled` keeps the circle
 * fixed, for example while attendance is unsaved; `value` then names the circle
 * the page is still showing, when that differs from the stored choice. `all`
 * adds an "all circles" choice for a screen that can total every circle; it is
 * kept by that screen and doesn't change the circle other screens work in.
 */

import { useTranslations } from "next-intl";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSelectedCircle } from "@/hooks/use-selected-circle";
import { cn } from "@/lib/utils";

const ALL_CIRCLES = "__all__";

export function CircleSwitcher({
  className,
  disabled,
  value,
  all,
}: {
  className?: string;
  disabled?: boolean;
  value?: string;
  all?: { selected: boolean; onChange: (selected: boolean) => void };
}) {
  const t = useTranslations("CircleSwitcher");
  const { circles, circleId, setCircleId } = useSelectedCircle();

  if (circles.length < 2) return null;

  const onValueChange = (next: string) => {
    if (next === ALL_CIRCLES) return all?.onChange(true);
    all?.onChange(false);
    setCircleId(next);
  };

  return (
    <Select value={all?.selected ? ALL_CIRCLES : (value ?? circleId)} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger aria-label={t("label")} className={cn("w-full sm:w-56", className)}>
        <SelectValue placeholder={t("placeholder")} />
      </SelectTrigger>
      <SelectContent>
        {all && <SelectItem value={ALL_CIRCLES}>{t("all")}</SelectItem>}
        {circles.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
