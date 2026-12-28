/**
 * @halaqat/types
 *
 * Shared TypeScript types, DTOs, and interfaces for the Halaqat system.
 * This package provides type definitions used by both the API and Web applications.
 */

// Enums
export { UserRole, isUserRole } from "./UserRole";
export { Gender, isGender } from "./Gender";
export { MaterialType, isMaterialType } from "./MaterialType";
export { AttendanceStatus, attendanceAfterScan, isAttendanceStatus, type ScanAttendanceRow } from "./AttendanceStatus";
export { SessionStatus, isSessionStatus } from "./SessionStatus";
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

// Challenge Config
export {
  RAMADAN_FORM,
  CAMPAIGN_CONFIGS,
  CAMPAIGN_FORMS,
  getCampaignConfig,
  getCampaignForm,
} from "./ChallengeConfig";
export type {
  QuestionType,
  FormQuestion,
  QuestionScoringConfig,
  CampaignConfig,
} from "./ChallengeConfig";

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
export { STREAK_BONUS_PAUSED } from "./StreakPause";
export { JUZ_START_PAGES, MUSHAF_PAGES, juzOfPage, juzPageRange } from "./JuzPages";
export { DEFAULT_EXAM_RULES, examRulesOf, type ExamRules } from "./ExamRules";
