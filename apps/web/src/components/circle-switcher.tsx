"use client";

/**
 * CircleSwitcher Component
 *
 * Lets a teacher with more than one circle pick the circle they work in.
 * Shows nothing for a teacher with one circle. `disabled` keeps the circle
 * fixed, for example while attendance is unsaved; `value` then names the circle
 * the page is still showing, when that differs from the stored choice.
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

export function CircleSwitcher({
  className,
  disabled,
  value,
}: {
  className?: string;
  disabled?: boolean;
  value?: string;
}) {
  const t = useTranslations("CircleSwitcher");
  const { circles, circleId, setCircleId } = useSelectedCircle();

  if (circles.length < 2) return null;

  return (
    <Select value={value ?? circleId} onValueChange={setCircleId} disabled={disabled}>
      <SelectTrigger aria-label={t("label")} className={cn("w-full sm:w-56", className)}>
        <SelectValue placeholder={t("placeholder")} />
      </SelectTrigger>
      <SelectContent>
        {circles.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
