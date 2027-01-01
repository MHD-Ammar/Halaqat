"use client";

/**
 * Shows a failed request the same way everywhere: a red toast with the
 * server's message in the page's language (or "no connection", "try again").
 */

import { useTranslations } from "next-intl";
import { useCallback } from "react";

import { toast } from "@/hooks/use-toast";
import { getApiErrorMessage, type MessageValues } from "@/lib/api-error";

export function useErrorToast() {
  const tCommon = useTranslations("Common");
  const tErrors = useTranslations("ApiErrors");
  return useCallback(
    /** `title` names what failed ("Couldn't save"); the message says why */
    (error: unknown, title?: string, values?: MessageValues) =>
      toast({ variant: "destructive", title: title ?? tCommon("error"), description: getApiErrorMessage(error, tErrors, values) }),
    [tCommon, tErrors],
  );
}
