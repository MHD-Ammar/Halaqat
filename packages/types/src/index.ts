/**
 * @halaqat/types
 *
 * Shared TypeScript types, DTOs, and interfaces for the Halaqat system.
 * This package provides type definitions used by both the API and Web applications.
 */

// Enums
export { UserRole, isUserRole, STAFF_ROLES, type StaffRole } from "./UserRole";
export { Gender, isGender } from "./Gender";
export { MaterialType, isMaterialType } from "./MaterialType";
export { AttendanceStatus, attendanceAfterScan, isAttendanceStatus, type ScanAttendanceRow } from "./AttendanceStatus";
export { SessionStatus, isSessionStatus } from "./SessionStatus";
export { CircleChallengeMetric, isCircleChallengeMetric, suggestedWeeklyCap } from "./CircleChallengeMetric";
export { RecitationType, isRecitationType } from "./RecitationType";
export { RecitationQuality, isRecitationQuality } from "./RecitationQuality";
export { PointSourceType, isPointSourceType } from "./PointSourceType";
export { ExamStatus, isExamStatus } from "./ExamStatus";
export { ExamQuestionType, isExamQuestionType } from "./ExamQuestionType";
export { QuestFrequency } from "./QuestFrequency";
export { QuestCategory } from "./QuestCategory";
export { SELLABLE_STORE_ITEM_TYPES, StoreItemType, isStoreItemType } from "./StoreItemType";

// Level titles
export { LEVEL_TITLES, isLevelTitle, clashesWithLevelTitle } from "./LevelTitles";

// Mushaf
export { MistakeType, isMistakeType } from "./MistakeType";
export type {
  WordLocation,
  MushafWord,
  MushafSurahMeta,
  MushafAyah,
  MushafPage,
  StudentMushafStateDto,
  RecitationMistakeDto,
} from "./MushafTypes";
export {
  DEFAULT_SCORING_CONFIG,
  calculatePageScore,
  averagePageScores,
  tallyMistakes,
} from "./MushafScoring";
export type {
  ScoringConfig,
  PageScoreResult,
  MistakeCounts,
} from "./MushafScoring";
export { JUZ_START_PAGES, MUSHAF_PAGES, juzOfPage, juzPageRange } from "./JuzPages";
export { DEFAULT_EXAM_RULES, examRulesOf, type ExamRules } from "./ExamRules";
export { RECALL_AIM } from "./RecallAim";
export { HOME_REVIEW } from "./HomeReview";
export { AVATAR_FRAMES, INT_COLUMN_MAX, LEVEL_GIFT_MAX_XP, LEVEL_GIFT_MESSAGES, MILESTONE_FORM_MESSAGES, REWARD_FIELD_LIMITS, STORE_FORM_MESSAGES, isAvatarFrame, levelGiftProblem, levelGiftXp, storeItemProblem, xpInWesternDigits } from "./LevelGifts";
export type { LevelGiftProblem } from "./LevelGifts";
export { VALIDATION_FAILED, failedCheckMessages } from "./ApiErrors";
export { editStanding, type EditStanding, type FieldValue, changedFields, sameFieldValue } from "./EditStanding";
export { SAVE_KEY_HEADER, SAVE_KEY_KEPT_MS, SAVE_KEY_MESSAGES, SAVE_KEY_PATTERN, SAVE_ON_ITS_WAY_MS, SAVE_ENDED_HEADER, SAVE_REPLAYED_HEADER } from "./SaveKeys";
export { SEASON, seasonEndOf, seasonState, seasonsOverlap } from "./Seasons";
export type { MosqueSeasons, SeasonTally, SeasonView, SeasonWithTally, StudentSeasons } from "./Seasons";
export { REMINDER, REMINDER_MESSAGES, isReminderTime, minutesOf, reminderTimes } from "./Reminders";
export type { ReminderSettings } from "./Reminders";
