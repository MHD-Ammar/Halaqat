import { LEVEL_GIFT_MAX_XP, LEVEL_GIFT_MESSAGES, MILESTONE_FORM_MESSAGES, RECALL_AIM, REMINDER_MESSAGES, REWARD_FIELD_LIMITS as LIMITS, SAVE_KEY_MESSAGES, STORE_FORM_MESSAGES } from "@halaqat/types";

import { ERROR_CODES, ErrorCode } from "./error-codes";
import { MAX_CHALLENGE_DAYS } from "../../circle-challenge/challenge-rules";
import { MAX_REST_DAYS } from "../../commitment/commitment-rules";



/** Arabic message for each code, used when a message has no exact translation. */
export const ERROR_MESSAGES_AR: Record<ErrorCode, string> = {
  [ERROR_CODES.BAD_REQUEST]: "الطلب غير صحيح",
  [ERROR_CODES.VALIDATION_FAILED]: "بعض البيانات المُدخلة غير صحيحة",
  [ERROR_CODES.INVALID_ID]: "المعرّف المُرسل غير صحيح",
  [ERROR_CODES.REFERENCE_NOT_FOUND]: "أحد العناصر المرتبطة غير موجود",
  [ERROR_CODES.UNAUTHORIZED]: "يرجى تسجيل الدخول من جديد",
  [ERROR_CODES.FORBIDDEN]: "ليس لديك صلاحية لهذا الإجراء",
  [ERROR_CODES.NOT_FOUND]: "العنصر المطلوب غير موجود",
  [ERROR_CODES.CONFLICT]: "تعذّر الحفظ لأن البيانات تغيّرت، حاول مرة أخرى",
  [ERROR_CODES.ALREADY_EXISTS]: "يوجد سجل بنفس هذه القيمة مسبقاً",
  [ERROR_CODES.TOO_MANY_REQUESTS]: "طلبات كثيرة، انتظر قليلاً ثم حاول مرة أخرى",
  [ERROR_CODES.INTERNAL_ERROR]: "حدث خطأ غير متوقع، حاول مرة أخرى",
};

/** Sent while the server is behind a proxy it isn't set up for (see main.ts). */
export const PROXY_NOT_SET_UP = "The server isn't set up yet, please try again later";

/** A recall aim outside the allowed range (built from RECALL_AIM so the two never drift) */
export const RECALL_AIM_MESSAGE = `The recall aim is a whole number from ${RECALL_AIM.min} to ${RECALL_AIM.max}`;

/** Message when the login or sign-up limit is reached for a minute. */
export const TOO_MANY_ATTEMPTS = "Too many attempts, please wait a minute and try again";

/**
 * Arabic for the messages the services throw that a user actually sees.
 * Keyed by the exact English message; anything else falls back to the code.
 */
export const KNOWN_MESSAGES_AR: Readonly<Record<string, string>> = {
  [TOO_MANY_ATTEMPTS]: "محاولات كثيرة، انتظر دقيقة ثم حاول مرة أخرى",
  "Student not found": "الطالب غير موجود",
  "Circle not found": "الحلقة غير موجودة",
  "User not found": "المستخدم غير موجود",
  "Quest not found": "المهمة غير موجودة",
  "Recitation not found": "التسميع غير موجود",
  "Purchase not found": "عملية الشراء غير موجودة",
  "Item not found": "الغرض غير موجود",
  "Rule not found": "القاعدة غير موجودة",
  "Mosque not found": "الجامع غير موجود",
  "You do not have access to this circle": "ليس لديك صلاحية على هذه الحلقة",
  "You do not have permission to view this student": "ليس لديك صلاحية لعرض هذا الطالب",
  "You do not have permission to view or manage this session": "ليس لديك صلاحية على هذه الجلسة",
  "You can only view your own records": "يمكنك عرض سجلاتك فقط",
  "Quest is not active": "المهمة غير مفعّلة",
  "Quest already completed for this period": "أنجزت هذه المهمة مسبقاً لهذه الفترة",
  "Invalid username or password": "اسم المستخدم أو كلمة المرور غير صحيحة",
  "Invalid email or password": "البريد الإلكتروني أو كلمة المرور غير صحيحة",
  "Invalid invite code": "رمز الدعوة غير صحيح",
  "Purchase limit reached": "وصلت للحد الأقصى من شراء هذا الغرض",
  "Out of stock": "نفدت الكمية",
  "Not enough XP": "نقاط الخبرة غير كافية",
  "Level too low": "مستواك أقل من المطلوب لهذا الغرض",
  "Item is not available": "هذا الغرض غير متاح حالياً",
  "The file could not be read; save it as .xlsx or CSV": "تعذّرت قراءة الملف؛ احفظه بصيغة .xlsx أو CSV",
  "The file is too large": "الملف كبير جداً",
  "This request was already decided": "هذا الطلب تمت معالجته من قبل",
  "Only the platform owner can do this": "هذا الإجراء لصاحب المنصة فقط",
  "Request not found": "الطلب غير موجود",
  "This student has no plan": "لا توجد خطة حفظ لهذا الطالب",
  "This student has no parent link": "لا يوجد رابط متابعة للأهل لهذا الطالب",
  "A new link was just made; refresh the page": "أُنشئ رابط جديد للتو؛ حدّث الصفحة",
  "This link doesn't work any more; ask the teacher for a new one": "هذا الرابط لم يعد صالحاً؛ اطلب رابطاً جديداً من الأستاذ",
  "Too many wrong codes; try again in a quarter of an hour": "أُدخل الرمز خطأً عدة مرات؛ حاول بعد ربع ساعة",
  "Enter the code from the student's card": "أدخل الرمز الموجود على بطاقة الطالب",
  "The code is not right": "الرمز غير صحيح",
  "The code is 6 digits": "الرمز مكوّن من 6 أرقام",
  "The target page must come after the start page in the plan's direction": "صفحة الهدف يجب أن تأتي بعد صفحة البداية في اتجاه الخطة",
  [PROXY_NOT_SET_UP]: "الخادم غير مُعدّ بعد، حاول مرة أخرى لاحقاً",
  "Streak badges can't be made: the daily streak was removed": "لا يمكن إنشاء أوسمة لسلسلة الأيام، فقد أُلغيت السلسلة اليومية",
  "This title is already a level title; choose another name": "هذا اللقب مستخدم كلقب مستوى، اختر اسماً آخر",
  "This reward is no longer available": "هذه المكافأة لم تعد متاحة",
  "This purchase was already handled": "تم تسليم هذا الطلب أو إلغاؤه مسبقاً",
  "This account is not linked to a mosque": "هذا الحساب غير مرتبط بجامع",
  "Student is not in this session's circle": "الطالب ليس من طلاب حلقة هذه الجلسة",
  "System rules cannot be deleted": "لا يمكن حذف قواعد النظام",
  "Password must be at least 6 characters": "كلمة المرور يجب أن تكون 6 أحرف على الأقل",
  "No circle assigned to you": "لا توجد حلقة مسندة إليك",
  "Milestone not found or not unlocked yet": "هذه الهدية غير موجودة أو لم تبلغ مستواها بعد",
  "Milestone already claimed": "استُلمت هذه الهدية من قبل",
  [LEVEL_GIFT_MESSAGES.xp]: `النقاط الإضافية تحتاج عدداً صحيحاً من 1 إلى ${LEVEL_GIFT_MAX_XP}`,
  [LEVEL_GIFT_MESSAGES.title]: "اللقب يحتاج نصه",
  [LEVEL_GIFT_MESSAGES.type]: "اختر ما تعطيه الهدية: نقاط أو إطاراً أو لقباً",
  [SAVE_KEY_MESSAGES.invalid]: "مفتاح الحفظ غير صالح",
  [SAVE_KEY_MESSAGES.reused]: "استُعمل مفتاح الحفظ هذا لحفظ آخر",
  [SAVE_KEY_MESSAGES.inProgress]: "هذا الحفظ ما زال في طريقه",
  [SAVE_KEY_MESSAGES.unsettled]: "انتهى هذا الحفظ دون جواب؛ تحقّق هل تمّ",
  [STORE_FORM_MESSAGES.name]: `الغرض يحتاج اسماً بالإنجليزية من ${LIMITS.itemNameMin} إلى ${LIMITS.text} حرفاً`,
  [STORE_FORM_MESSAGES.nameAr]: `الغرض يحتاج اسماً بالعربية من ${LIMITS.itemNameMin} إلى ${LIMITS.text} حرفاً`,
  [STORE_FORM_MESSAGES.icon]: `الغرض يحتاج أيقونة لا تزيد على ${LIMITS.icon} حرفاً`,
  [STORE_FORM_MESSAGES.number]: "السعر والكمية والحد والمستوى أعداد صحيحة ضمن ما يقبله التطبيق (من 0 فأكثر، وأدنى مستوى هو 1)",
  [STORE_FORM_MESSAGES.active]: "حدّد هل الغرض معروض للبيع",
  [STORE_FORM_MESSAGES.kind]: "اختر نوع الغرض",
  [STORE_FORM_MESSAGES.value]: `ما يعطيه الغرض نص من 1 إلى ${LIMITS.text} حرفاً`,
  [STORE_FORM_MESSAGES.description]: "الوصف يكون نصاً",
  [STORE_FORM_MESSAGES.stockWithRead]: "الكمية الجديدة تُرسل مع الكمية التي قُرئت قبلها",
  [STORE_FORM_MESSAGES.stockMoved]: "تغيّرت الكمية أثناء الحفظ (شراء أو تزويد)؛ راجع الرقم ثم احفظ من جديد",
  [MILESTONE_FORM_MESSAGES.level]: `مستوى الهدية عدد صحيح من 1 إلى ${LIMITS.giftLevel}`,
  [MILESTONE_FORM_MESSAGES.title]: `الهدية تحتاج اسماً من 1 إلى ${LIMITS.text} حرفاً`,
  [MILESTONE_FORM_MESSAGES.value]: `ما تعطيه الهدية نص لا يزيد على ${LIMITS.text} حرفاً`,
  [MILESTONE_FORM_MESSAGES.valueMissing]: "الهدية تحتاج ما تعطيه",
  [LEVEL_GIFT_MESSAGES.valueWithKind]: "اكتب قيمة المكافأة الجديدة مع نوعها الجديد",
  [LEVEL_GIFT_MESSAGES.kindWithValue]: "أرسل نوع المكافأة مع قيمتها",
  // (the screens name the frames; the app shows its own list with this message)
  [LEVEL_GIFT_MESSAGES.frame]: "الإطار يحتاج أحد إطارات التطبيق",
  [LEVEL_GIFT_MESSAGES.misconfigured]: "هذه المكافأة لم تُضبط كما يجب، تواصل مع إدارة المسجد",
  "Exam has already been completed": "تم إنهاء هذا الاختبار مسبقاً",
  "An exam needs at least one question from the part being tested": "يحتاج الاختبار إلى سؤال واحد على الأقل من الجزء المختبَر",
  "Questions on the part being tested must be from that part": "أسئلة الجزء المختبَر يجب أن تكون منه",
  "This mosque's exams don't test earlier parts": "اختبارات هذا المسجد لا تشمل الأجزاء السابقة",
  "An earlier part can't be the part being tested": "لا يمكن أن يكون الجزء السابق هو الجزء المختبَر نفسه",
  "A question's pages need a first and a last page, in order": "صفحات السؤال تحتاج صفحة أولى وصفحة أخيرة بالترتيب",
  "A question's pages must be inside its juz": "صفحات السؤال يجب أن تكون داخل جزئه",
  "A mistake must be on one of the question's pages": "يجب أن يكون الخطأ في إحدى صفحات السؤال",
  "Mistakes on words need the question's pages": "أخطاء الكلمات تحتاج صفحات السؤال",
  "Mistakes marked in an exam stay with the exam": "الأخطاء المسجّلة في اختبار تبقى مع الاختبار",
  "juz must be between 1 and 30": "رقم الجزء يجب أن يكون بين 1 و30",
  "A mistake's word doesn't match its surah, ayah and position": "موضع الكلمة لا يطابق السورة والآية والترتيب",
  "A word can have one mistake in an exam": "للكلمة خطأ واحد في الاختبار",
  "Email already registered": "البريد الإلكتروني مسجّل مسبقاً",
  "You can't change your own role": "لا يمكنك تغيير دورك بنفسك",
  "You can't remove your own account": "لا يمكنك حذف حسابك بنفسك",
  "A mosque needs at least one admin": "يجب أن يبقى للمسجد مدير واحد على الأقل",
  "Email already in use": "البريد الإلكتروني مستخدم مسبقاً",
  "Current password is incorrect": "كلمة المرور الحالية غير صحيحة",
  "Cannot move student to a circle you do not own": "لا يمكنك نقل الطالب إلى حلقة لست مسؤولاً عنها",
  "Cannot edit global quests": "لا يمكن تعديل مهام المنصة العامة",
  "Cannot delete global quests": "لا يمكن حذف مهام المنصة العامة",
  "Amount must be positive": "يجب أن تكون القيمة أكبر من صفر",
  "Custom amount is required for variable-input rules": "أدخل عدد النقاط لهذه القاعدة",
  "This reward rule is not active": "قاعدة المكافأة هذه غير مفعّلة",
  "Teacher ID is required": "اختر أستاذاً للحلقة",
  "Some of the submitted data is invalid": "بعض البيانات المُدخلة غير صحيحة",
  "The data changed while saving, please try again": "تعذّر الحفظ لأن البيانات تغيّرت، حاول مرة أخرى",
  "The challenge's dates must be real dates": "تواريخ التحدي يجب أن تكون تواريخ صحيحة",
  "The challenge can't end before it starts": "لا يمكن أن ينتهي التحدي قبل أن يبدأ",
  [`A challenge can last up to ${MAX_CHALLENGE_DAYS} days`]: `يمكن أن يستمر التحدي ${MAX_CHALLENGE_DAYS} يوماً بالأكثر`,
  "A challenge can't end in the past": "لا يمكن أن ينتهي التحدي في يوم مضى",
  "A challenge starts today or later": "يبدأ التحدي من اليوم أو بعده",
  "Pick at least one page you reviewed": "اختر صفحة واحدة على الأقل مما راجعت",
  "That's too many pages for one day's review": "هذه صفحات كثيرة لمراجعة يوم واحد",
  "A page is a number from 1 to 604": "رقم الصفحة من 1 إلى 604",
  "Each page once": "اذكر كل صفحة مرة واحدة",
  "Pick pages you have memorized": "اختر من الصفحات التي حفظتها",
  "You already marked today's review": "سجّلت مراجعة اليوم من قبل",
  "The exam date is not a real day": "تاريخ الاختبار ليس يوماً صحيحاً",
  "An exam time needs its time zone": "وقت الاختبار يحتاج إلى منطقته الزمنية",
  "Dates must be real days (YYYY-MM-DD)": "يجب أن تكون التواريخ أياماً صحيحة (YYYY-MM-DD)",
  "The start day must not be after the end day": "يجب ألا يكون يوم البداية بعد يوم النهاية",
  "Pick a range of a year at most": "اختر مدة لا تزيد على سنة",
  [RECALL_AIM_MESSAGE]: `نسبة التذكّر عدد صحيح من ${RECALL_AIM.min} إلى ${RECALL_AIM.max}`,
  "A challenge can start up to a year ahead": "يمكن أن يبدأ التحدي بعد سنة بالأكثر",
  "The circle already has a challenge in these days": "للحلقة تحدٍّ آخر في هذه الأيام",
  "Challenge not found": "التحدي غير موجود",
  "A challenge that has ended stays as it was": "التحدي الذي انتهى يبقى كما هو",
  "A season needs a name": "اكتب اسماً للموسم",
  "A season's start must be a real date": "بداية الموسم يجب أن تكون تاريخاً صحيحاً",
  "A season starts on a Saturday": "يبدأ الموسم يوم سبت",
  "A season starts after today": "يبدأ الموسم بعد اليوم",
  "A season can start up to a year ahead": "يمكن أن يبدأ الموسم بعد سنة بالأكثر",
  "The mosque already has a season in these weeks": "للجامع موسم آخر في هذه الأسابيع",
  "A season that has started keeps its dates": "الموسم الذي بدأ تبقى تواريخه كما هي",
  "A season that has started stays in the archive": "الموسم الذي بدأ يبقى في الأرشيف",
  "startsOn must be a date like 2027-02-06": "اختر يوم بداية الموسم",
  "Notifications can't be turned on from this browser": "لا يمكن تفعيل التنبيهات من هذا المتصفح",
  [REMINDER_MESSAGES.invalidTime]: "وقت التذكير يكون كل ربع ساعة من 7:00 صباحاً حتى 8:45 مساءً",
  [REMINDER_MESSAGES.oldKey]: "حدّث الصفحة ثم حاول مرة أخرى",
  "startDate must be a date like 2027-01-02": "اختر تاريخ بداية التحدي",
  "endDate must be a date like 2027-01-02": "اختر تاريخ نهاية التحدي",
  "Rest days must be real dates": "أيام الراحة يجب أن تكون تواريخ صحيحة",
  "The last rest day can't be before the first": "آخر يوم راحة لا يمكن أن يكون قبل أوله",
  [`Rest days can be up to ${MAX_REST_DAYS} days at a time`]: `يمكن تحديد ${MAX_REST_DAYS} يوم راحة بالأكثر في المرة الواحدة`,
  "Rest days start this week or later": "تبدأ أيام الراحة من هذا الأسبوع أو بعده",
  "Rest days can be set up to a year ahead": "يمكن تحديد أيام الراحة قبل سنة بالأكثر",
  "Rest days not found": "أيام الراحة غير موجودة",
  "Rest days in a week that has ended stay as they were": "أيام الراحة في أسبوع انتهى تبقى كما هي",
  "startDate must be a date like 2027-01-09": "اختر تاريخ أول يوم راحة",
  "endDate must be a date like 2027-01-09": "اختر تاريخ آخر يوم راحة",
};

/** An Arabic line as a sentence, ending with a full stop, as the app's own lines do */
export function asSentence(line: string): string {
  return /[.!؟?]$/.test(line) ? line : `${line}.`;
}

/**
 * The Arabic message for an error, always as whole sentences: the message's
 * own line when known; when several checks failed, each known check's line
 * and the kind's sentence once for those that have none; else the kind's sentence.
 */
export function arabicMessage(message: string, code: ErrorCode, parts?: readonly string[]): string {
  const whole = KNOWN_MESSAGES_AR[message];
  if (whole) return asSentence(whole);
  const lines = (parts ?? []).map((part) => KNOWN_MESSAGES_AR[part]);
  const known = lines.filter((line): line is string => Boolean(line));
  if (known.length === 0) return asSentence(ERROR_MESSAGES_AR[code]);
  const sentences = known.length === lines.length ? known : [...known, ERROR_MESSAGES_AR[code]];
  return sentences.map(asSentence).join(" ");
}
