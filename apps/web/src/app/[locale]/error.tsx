"use client";

import { PageError } from "@/components/shared/page-error";

/** The sign-in, setup and other pages have no layout that gives a main part, so this one does */
export default function LocaleError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <PageError {...props} asMain />;
}
