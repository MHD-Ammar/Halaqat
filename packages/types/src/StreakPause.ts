/**
 * The streak is out of the app for now (docs/adr/0001-simplify-gamification.md):
 * no screen shows it, it gives no XP bonus, and shields are not sold, earned or
 * used up. Shared by the API and the web app; set back to false when the
 * streak returns.
 */
export const STREAK_BONUS_PAUSED = true;
