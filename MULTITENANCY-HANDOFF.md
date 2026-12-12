# Halaqat — Multi-Tenancy Hardening · Handoff

> ملف تسليم لمتابعة الشغل بمحادثة جديدة. آخر تحديث: 2026-12-12.

---

## 1) المشروع
- **Halaqat**: SaaS متعدّد المستأجرين لإدارة حلقات تحفيظ القرآن بالمساجد. **كل مسجد = tenant**.
- Repo: `github.com/MHD-Ammar/Halaqat`
- **Stack**: pnpm monorepo →
  - `apps/api`: NestJS + TypeORM + PostgreSQL 16
  - `apps/web`: Next.js
  - `@halaqat/types`: أنواع/ثوابت مشتركة
- TypeORM: `SnakeNamingStrategy`؛ الـ migrations بتنشغل بـ **transaction واحدة** (الافتراضي)؛ datasource: `apps/api/src/database.datasource.ts`؛ glob: `src/migrations/*`.
- `.env` بجذر الريبو — يحتاج: `DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET(≥32)`.

## 2) الهدف
تقسية الـ schema لـ multi-tenant حقيقي + تخصيص لكل مسجد + feature flags + white-label، **بينما الداتا لسا قليلة** (الوقت المثالي للتغييرات الجذرية).

---

## 3) الخطة (من التقييم الأولي)

**P0 (عاجل):**
- **P0-1** عزل تينانت مركزي — بدل فلترة `mosque_id` يدوياً بـ ~41 ملف.
- **P0-2** denormalize `mosque_id` على جداول الأحداث الساخنة.
- **P0-3** جعل إعدادات الـ gamification قابلة للتخصيص لكل مسجد.

**P1 (اتساق/تصحيح):**
- **P1-4** باگ: `seasonal_event` و`event_quest` بيعملوا `import { BaseEntity } from "typeorm"` (الغلط) بدل `common/entities/base.entity` → بيخسروا الـ soft-delete.
- **P1-5** عدم اتساق PK/timestamp (بعض الجداول int PK، بعضها uuid؛ بعضها يورث BaseEntity، بعضها لأ).
- **P1-6** أعمدة `student_milestones` بـ camelCase (`studentId`/`milestoneId`) بدل snake_case.
- **P1-7** كيان `Mosque` رفيع (`name, code, manualPointLimit` بس) → يحتاج settings/branding/feature-flags (جدول `mosque_settings` + `feature_flag`). بيتقاطع مع الـ white-label.

---

## حالة الـ git (شو مرفوع وشو لأ) — لحظة التسليم
- `main == origin/main` تماماً → **كل المتثبّت مرفوع، مافي ولا كوميت محلي عالق**.
- **مرفوع على origin/main:** كل P0-2 (الجداول الخمسة: `16c4b3d`, `9d4e55d`, `dbfbd4e`) + migration الـ Align + إصلاح سكربت generate + كل إصلاحات الجودة.
- **غير متثبّت (بشجرة العمل، لسا بدها commit + push):**
  - 8 ملفات P0-3 (معدّلة): `quest.entity`, `achievement.entity`, `milestone-reward.entity`, `achievement.service`, `admin-gamification.service`, `admin-gamification.controller`, `progress.service`, `student-portal.service`.
  - migration الـ P0-3 **لسا ما انعمل** (لازم `migration:generate` بعد ما القاعدة تشتغل).
  - `MULTITENANCY-HANDOFF.md` (هالملف — untracked).
- يعني: **الوحيد اللي بده رفع = P0-3** (كود + migrationه)، وهو موقوف على تشغيل قاعدة بيانات محلية أول.

---

## 4) ✅ اللي خلص ومتثبّت (committed + مدفوع)

**P0-2 — denormalize `mosque_id` على كل الجداول الساخنة (5/5):**
`point_transaction`, `attendance`, `quest_completion`, `recitation`, `recitation_mistake`.
- لكل جدول: عمود `mosque_id NOT NULL` + FK (CASCADE) + composite index + تحديث **كل** مسارات الكتابة + backfill.
- الكوميتات: `16c4b3d` (point_transaction)، `9d4e55d` (attendance + quest_completion)، `dbfbd4e` (recitation + recitation_mistake).
- migrations: `1781827200000` → `1781827600000`.

**إصلاحات جودة (من مراجعتين):**
- `awardPointsByRule`: تحقق ملكية الطالب + mosque_id من الطالب (مش المعلّم).
- `addManualPoints`: إزالة query زائدة.
- `logQuestProgress`: null-guard بعد الـ pessimistic re-fetch.
- `PageHistorySheet`: إصلاح `dir` RTL/LTR حسب locale.
- تقسية الـ migrations: `SET LOCAL lock_timeout='5s'` + `down()` بـ `IF EXISTS` + تماثل up/down.
- `bulkCreateMistakes`: الـ mosque من الـ recitation الأب + تحقق ملكيتها.

**أدوات الـ migration:**
- migration `1785594804398-AlignConstraintAndIndexNames` — وحّد أسماء constraints/indexes/enum لأسماء TypeORM الافتراضية → **خلّى `migration:generate` نظيف** (كان بيطلّع ضجيج rename لأن الأسماء القديمة يدوية).
- إصلاح سكربت `migration:generate` ليطلّع الملف بمجلد `src/migrations/` (كان بيطلّعه بجذر `src/` باسم `migrations`).

---

## 5) 🟡 P0-3 — مكتوب بالكود بس **لسا مش متثبّت** (ولا اتعمل له migration)

**gamification tenant-aware** — نموذج **additive**: عمود `mosque_id` **nullable** على `quest` + `achievement` + `milestone_rewards`:
- `mosque_id = NULL` → افتراضي للمنصّة (ظاهر لكل المساجد).
- `mosque_id = <id>` → خاص بذاك المسجد.
- **سكّرنا الـ Quest cross-tenant leak**: قراءة الطالب صارت `(mosque IS NULL أو = مسجدي) AND (circle IS NULL أو = دائرتي)`؛ وكتابة الأدمن صارت تختم `mosque_id`.
- تحصين: `completeQuest`/`logQuestProgress` بيتأكدوا إنّ الكويست ضمن نطاق الطالب (ما يقدر يتلاعب بكويست مسجد تاني).
- **`LeagueTier` ضل global** (المنافسة أصلاً per-mosque عبر `student_league`).

**الملفات المعدّلة (8، غير مثبّتة):**
```
apps/api/src/quests/entities/quest.entity.ts
apps/api/src/gamification/entities/achievement.entity.ts
apps/api/src/gamification/entities/milestone-reward.entity.ts
apps/api/src/gamification/achievement.service.ts
apps/api/src/gamification/admin-gamification.service.ts
apps/api/src/gamification/admin-gamification.controller.ts
apps/api/src/progress/progress.service.ts
apps/api/src/student-portal/student-portal.service.ts
```

**خطوات التقفيل (بعد ما قاعدة البيانات تشتغل):**
```bash
pnpm --filter @halaqat/api migration:run        # 1) يطبّق لحد الـ Align
pnpm --filter @halaqat/api migration:generate   # 2) يطلّع migration الـ P0-3
#   تحقق: grep 'ADD "mosque_id"' = 3  ،  grep -E 'NOT NULL|UPDATE|RENAME|completed_at' = فاضي
pnpm --filter @halaqat/api migration:run        # 3) يطبّق P0-3
pnpm --filter @halaqat/api build
# 4) commit: الـ 8 ملفات + الـ migration المولّد
```
رسالة الكوميت المقترحة:
`feat(api): make gamification config tenant-aware (quests, achievements, milestones)`

---

## 6) ⬜ الباقي

- **P0-1 — عزل التينانت المركزي (الأكبر):** القرار المتّفق عليه = **app-level context عبر `nestjs-cls`** (مش Postgres RLS — لأن الداتا مش شديدة الحساسية وبدنا أقل تعقيد تشغيلي). الفكرة: AsyncLocalStorage يحمل `mosqueId` لكل request + base repository/helper يحقن الفلتر تلقائياً بدل الـ 41 ملف. RLS يضل خيار مفتوح مستقبلاً.
- **P1-4 / P1-5 / P1-6 / P1-7** (شوف القسم 3). الأسرع والأرخص: P1-4 (باگ الـ import) و P1-6 (camelCase). P1-7 بيتقاطع مع الـ white-label فممكن يتدمج مع شغل الـ feature flags.

---

## 7) قرارات ومبادئ مهمة (لا تكسرها)

**نمط الـ migration (مهم جداً — صار فيه مشكلة وصلّحناها):**
- خلّي **`migration:generate` نظيف دايماً**. schema جديد → **عدّل الـ entity** وخلّي `generate` يكتب الـ migration (أسماء TypeORM الافتراضية). **لا تختار أسماء constraints/indexes يدوية** → بترجّع الـ drift.
- اكتب migration بإيدك **فقط لما يكون في data backfill** (نمط `nullable → UPDATE backfill → SET NOT NULL`)، لأن `generate` ما بيعرف يعمل backfill.
- بعد توليد أي migration، تحقق إنه بس اللي بدك (بلا renames لجداول تانية، بلا `NOT NULL` بلا backfill غير متوقّع).

**نمط الـ migration الآمن (للـ backfills):**
`SET LOCAL lock_timeout='5s'` → `ADD col nullable` → `UPDATE ... FROM parent` → `SET NOT NULL` → `ADD FK` → `CREATE INDEX`. والـ `down()` بـ `DROP ... IF EXISTS` وبدون `"public".` prefix (متماثل مع up).

**نموذج التينانت:**
- جداول الأحداث: `mosque_id NOT NULL` (denormalized من الأب). 
- جداول الإعدادات (config): `mosque_id NULLABLE` additive (null=افتراضي، معبّى=خاص).
- `student_league` و`store_item` و`seasonal_event` أصلاً mosque-scoped. `LeagueTier` global بقصد.

---

## 8) 🔧 الخطوة الفورية الجاية: تشغيل قاعدة بيانات محلية (Postgres مثبّت، بلا Docker)

⚠️ **حرج:** `InitialSchema` بيستخدم `uuid_generate_v4()` بس **ما بيعمل `CREATE EXTENSION`** → لازم تفعّل `uuid-ossp` يدوياً قبل الـ migrations وإلا أول migration بيفشل.

```powershell
# تأكد شغّال
Get-Service -Name postgresql*            # Running؟ وإلا: Start-Service postgresql*

# أنشئ القاعدة + الـ extension
psql -U postgres -h localhost -c "CREATE DATABASE halaqat;"
psql -U postgres -h localhost -d halaqat -c "CREATE EXTENSION IF NOT EXISTS ""uuid-ossp"";"
```
`.env` (جذر الريبو): `DB_HOST=localhost`, `DB_PORT=5432`, `DB_USER=postgres`, `DB_PASSWORD=<باسووردك>`, `DB_NAME=halaqat`.
بعدها نفّذ خطوات تقفيل P0-3 (القسم 5). بيانات تجريبية اختيارية: `pnpm --filter @halaqat/api seed`.

---

## 9) Gotchas / دروس اتعلمناها
- **`uuid-ossp`** لازم يتفعّل يدوياً على أي DB جديد قبل migrations.
- **drift الأسماء** بالـ generate: السبب الأسماء اليدوية القديمة ≠ أسماء TypeORM. انحلّ بالـ Align migration. خلّيه نظيف بالقاعدة فوق.
- **drift الـ `completed_at`**: انحلّ أصلاً (migration `1774470733940` عمل `DROP NOT NULL`) → الـ entity والـ DB متطابقين، الـ generate ما بيلمسه.
- كوميت Batch 3 (`dbfbd4e`) طلع عنوانه طويل (الـ `-m` الثاني اندمج بالعنوان) — تجميلي، ممكن تنظيفه بـ `git rebase -i` لو بدك.
- الـ migrations بتنشغل بـ transaction واحدة افتراضياً → لو وحدة فشلت بترجع الكل (مش نص-مطبّق).

---

## 10) الترتيب المقترح لما ترجع
1. شغّل القاعدة المحلية (القسم 8).
2. قفّل **P0-3** (القسم 5) → commit.
3. **P0-1** (nestjs-cls) — الأكبر.
4. **P1** (البسيط أول: P1-4 ثم P1-6، وP1-7 مع الـ feature flags).
