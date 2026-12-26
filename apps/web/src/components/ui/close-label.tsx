"use client"

import { useTranslations } from "next-intl"

/** Screen-reader label for the X button of dialogs and sheets, in the page's language. */
export function CloseLabel() {
  const tCommon = useTranslations("Common")
  return <span className="sr-only">{tCommon("close")}</span>
}
