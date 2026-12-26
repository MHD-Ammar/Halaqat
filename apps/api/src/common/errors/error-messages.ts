import { ERROR_CODES, ErrorCode } from "./error-codes";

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
  "Campaign not found": "الحملة غير موجودة",
  "You have already submitted for today!": "سلّمت تحدي اليوم مسبقاً",
  "This student already has today's challenge recorded": "تحدي اليوم مسجّل لهذا الطالب من قبل",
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
  "You already have the most shields": "معك أكبر عدد مسموح من الدروع",
  "The daily challenge can only be recorded for today": "تحدي اليوم يُسجَّل لليوم فقط",
  "localDate must be a date like 2026-03-10": "التاريخ غير صحيح",
  "This shield pack is more than the shields you have room for": "هذه الدروع أكثر من المكان المتبقي عندك",
  "A shield pack must give between 1 and 3 shields": "عدد الدروع في العنصر يجب أن يكون بين ١ و٣",
  "This campaign isn't running now": "هذه المسابقة غير جارية الآن",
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
  "Shields are paused while the streak is paused": "الدروع متوقفة مؤقتاً مع توقف سلسلة الأيام",
  "Streak badges are paused while the streak is paused": "أوسمة سلسلة الأيام متوقفة مؤقتاً مع توقف السلسلة",
  "This title is already a level title; choose another name": "هذا اللقب مستخدم كلقب مستوى، اختر اسماً آخر",
  "This reward is no longer available": "هذه المكافأة لم تعد متاحة",
  "This purchase was already handled": "تم تسليم هذا الطلب أو إلغاؤه مسبقاً",
  "This account is not linked to a mosque": "هذا الحساب غير مرتبط بجامع",
  "Student is not in this session's circle": "الطالب ليس من طلاب حلقة هذه الجلسة",
  "System rules cannot be deleted": "لا يمكن حذف قواعد النظام",
  "Password must be at least 6 characters": "كلمة المرور يجب أن تكون ٦ أحرف على الأقل",
  "No circle assigned to you": "لا توجد حلقة مسندة إليك",
  "No active campaign found": "لا توجد حملة مفعّلة حالياً",
  "No campaigns available": "لا توجد حملات متاحة",
  "Milestone not found or not unlocked yet": "هذه المرحلة غير موجودة أو لم تُفتح بعد",
  "Milestone already claimed": "استلمت مكافأة هذه المرحلة مسبقاً",
  "Exam has already been completed": "تم إنهاء هذا الاختبار مسبقاً",
  "Email already registered": "البريد الإلكتروني مسجّل مسبقاً",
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
};

export function arabicMessage(message: string, code: ErrorCode): string {
  return KNOWN_MESSAGES_AR[message] ?? ERROR_MESSAGES_AR[code];
}
