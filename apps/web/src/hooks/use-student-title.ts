import { useTranslations } from "next-intl";

/**
 * Display text for a student's title. Level titles are translation keys
 * ("rising_hafiz"); titles bought in the store or given as rewards are the
 * name the admin typed ("العالم") and are shown as they are.
 */
export function useStudentTitle() {
  const t = useTranslations("StudentPortal.titles");
  return (title?: string | null): string => {
    if (!title) return "";
    return t.has(title) ? t(title) : title;
  };
}
