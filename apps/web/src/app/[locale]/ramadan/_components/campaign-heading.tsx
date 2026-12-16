"use client";

import { useTranslations } from "next-intl";

import { useActiveCampaign } from "@/hooks/use-daily-challenge";

/** The page heading shows the mosque's active campaign by name. */
export function CampaignHeading() {
  const t = useTranslations("ChallengesDashboard");
  const { data } = useActiveCampaign();
  return <>🌙 {data?.title || t("heading")}</>;
}
