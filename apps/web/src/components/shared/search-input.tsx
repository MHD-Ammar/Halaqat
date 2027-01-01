"use client";

/** The search box above a list: an icon at the start (right in Arabic), the app's "search" hint */

import { Loader2, Search } from "lucide-react";
import { useTranslations } from "next-intl";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function SearchInput({
  value,
  onChange,
  placeholder,
  size = "md",
  busy = false,
  autoFocus,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** lg: the one big box of a search page */
  size?: "md" | "lg";
  /** Shows a small spinner at the end while the results come */
  busy?: boolean;
  autoFocus?: boolean;
  className?: string;
}) {
  const t = useTranslations("Common");
  const hint = placeholder ?? t("search");
  const large = size === "lg";
  return (
    <div className={cn("relative", large ? "max-w-lg" : "max-w-sm", className)}>
      <Search
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground",
          large ? "start-4 h-5 w-5" : "start-3 h-4 w-4",
        )}
      />
      <Input
        type="search"
        placeholder={hint}
        aria-label={hint}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoFocus={autoFocus}
        className={cn(large ? "h-14 ps-12 pe-10 text-lg shadow-sm" : "ps-10")}
      />
      {busy && (
        <Loader2 className="absolute end-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-primary" />
      )}
    </div>
  );
}
