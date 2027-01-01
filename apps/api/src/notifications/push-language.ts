/** What a push holds, and how it comes in the language its phone chose */

export interface NotificationPayload {
  title: string;
  body: string;
  /** The English words, for a phone that turned notifications on in English */
  titleEn?: string;
  bodyEn?: string;
  icon?: string; // app icon URL
  badge?: string;
  tag?: string; // dedup tag
  data?: {
    url?: string; // the page to open on a tap; one starting "/" gets the phone's language in front
  };
}

/** The push in the language its phone turned notifications on in, opening the app in that language */
export function inLanguage(payload: NotificationPayload, locale: string) {
  // (English only when the push has both English title and words)
  const english = locale === "en" && !!payload.titleEn && !!payload.bodyEn;
  return {
    title: english ? payload.titleEn : payload.title,
    body: english ? payload.bodyEn : payload.body,
    lang: english ? "en" : "ar",
    icon: payload.icon,
    badge: payload.badge,
    tag: payload.tag,
    data: payload.data?.url?.startsWith("/") ? { url: `/${english ? "en" : "ar"}${payload.data.url}` } : payload.data,
  };
}
