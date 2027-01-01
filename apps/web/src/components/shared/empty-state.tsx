/**
 * What a list shows when it has nothing yet: a faint icon, one line, an
 * optional second line and an optional next step (a button). One look on every
 * screen, so "empty" always reads the same.
 */

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
  className,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  /** The next step, such as an "add" button */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/20 px-4 py-12 text-center",
        className,
      )}
    >
      {Icon && <Icon className="mb-2 h-10 w-10 text-muted-foreground/50" aria-hidden />}
      <p className="font-medium text-muted-foreground">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {children && <div className="mt-2">{children}</div>}
    </div>
  );
}
