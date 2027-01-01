/**
 * A person's round avatar with the first letters of their name: every list
 * row, profile and header that shows a student, teacher or user uses it.
 */

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn, initialsOf } from "@/lib/utils";

const SIZES = {
  sm: "h-8 w-8 text-sm",
  md: "h-10 w-10",
  lg: "h-12 w-12 text-lg",
  xl: "h-20 w-20 text-2xl sm:h-24 sm:w-24 sm:text-3xl",
} as const;

export function InitialsAvatar({
  name,
  size = "md",
  className,
}: {
  name?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <Avatar className={cn("shrink-0", SIZES[size], className)}>
      <AvatarFallback className="bg-primary/10 font-semibold text-primary">{initialsOf(name)}</AvatarFallback>
    </Avatar>
  );
}
