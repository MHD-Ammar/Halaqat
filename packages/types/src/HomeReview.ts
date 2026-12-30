/**
 * Review at home (reference study, part 4): the student marks the pages they
 * reviewed today, once a day, for small activity points. The API and the
 * screen share these limits.
 */
export const HOME_REVIEW = {
  /** Activity points for the day's review: small, once a day */
  xp: 5,
  /** The most pages one day's review can name */
  maxPages: 20,
} as const;
