# إعداد دخول المسؤول وحماية بيانات المسابقات

> هذه الخطوات مطلوبة قبل نشر النسخة. لم يتم تنفيذها تلقائياً لأن مخطط قاعدة البيانات وصلاحيات المشروع تُدار من لوحة Supabase/Lovable.

## 1) إعداد أسرار الخادم

في إعدادات Secrets / Environment الخاصة ببيئة النشر، أضف:

- `ADMIN_EMAIL`: عنوان Gmail الوحيد الذي تريد السماح له بإدارة الموقع.
- تأكد من وجود `SUPABASE_URL` و`SUPABASE_PUBLISHABLE_KEY` و`SUPABASE_SERVICE_ROLE_KEY` في بيئة الخادم. مفتاح Service Role سري ولا يجوز كشفه للمتصفح.

## 2) إنشاء حساب المسؤول الوحيد

1. أنشئ حساب Auth للمسؤول من لوحة Supabase، أو أرسل له دعوة من لوحة التحكم.
2. استخدم عنوان البريد نفسه الذي وضعته في `ADMIN_EMAIL`.
3. لا تمنح دور admin لأي مستخدم آخر.

بعد استبدال البريد في السطر أدناه بعنوان المسؤول الفعلي، نفّذ كتلة SQL في Supabase SQL Editor. تتأكد الكتلة من وجود المستخدم، وتحذف أدوار admin القديمة الأخرى، ثم تمنح دور admin لهذا الحساب فقط.

```sql
DO $$
DECLARE
  allowed_email text := lower('REPLACE_WITH_THE_ONE_ADMIN_EMAIL');
  allowed_user_id uuid;
BEGIN
  SELECT id INTO allowed_user_id
  FROM auth.users
  WHERE lower(email) = allowed_email
  LIMIT 1;

  IF allowed_user_id IS NULL THEN
    RAISE EXCEPTION 'Admin auth user not found for %', allowed_email;
  END IF;

  DELETE FROM public.user_roles
  WHERE role = 'admin'::public.app_role
    AND user_id <> allowed_user_id;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (allowed_user_id, 'admin'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;
END
$$;
```

## 3) منع قراءة مفاتيح الإجابة ونتائج المتسابقين مباشرة

تنقل النسخة الجديدة اختيار الأسئلة والتحقق من الإجابة وحساب الدرجة إلى وظائف الخادم. يجب أيضاً إزالة صلاحية قراءة `correct_index` من واجهة قاعدة البيانات، ومنع قراءة سجلات المحاولات الخام من الزوار.

نفّذ SQL التالي بعد مراجعة صلاحيات مشروعك:

```sql
-- Keep the public quiz readable, but never expose the answer key column.
DROP POLICY IF EXISTS public_questions ON public.quiz_questions;
DROP POLICY IF EXISTS public_questions_safe ON public.quiz_questions;
CREATE POLICY public_questions_safe
  ON public.quiz_questions
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE SELECT ON TABLE public.quiz_questions FROM anon, authenticated;
GRANT SELECT (id, quiz_id, prompt, options, source, sort_order)
  ON TABLE public.quiz_questions
  TO anon, authenticated;

-- Answer keys are retrieved by trusted server code with the service role.
-- The browser no longer needs direct access to raw attempts.
DROP POLICY IF EXISTS public_attempts ON public.quiz_attempts;
REVOKE SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.quiz_attempts
  FROM anon, authenticated;

-- Ensure only the configured owner account has the admin role.
-- Run the DO block above whenever the authorized administrator changes.
```

**مهم:** صلاحيات `user_roles` و`posts` و`categories` و`quizzes` و`storage.objects` تعتمد على سياسات `has_role(..., 'admin')` الموجودة في المشروع. كتلة إنشاء المسؤول أعلاه تجعل حساباً واحداً فقط يملك هذا الدور، وتمنع الزوار من اكتساب دور الإدارة عبر واجهة الموقع.

## 4) تسجيل الدخول

صفحة `/login` تعرض زر/نموذج «تسجيل الدخول» العام بالبريد وكلمة المرور ولا تعرض خيار إنشاء حساب. لا توجد روابط عامة إلى لوحة الإدارة؛ رابطها لا يظهر إلا بعد التحقق من الحساب المصرح به. تحقق الخادم يتطلب تطابق البريد مع `ADMIN_EMAIL` ووجود دور admin في قاعدة البيانات. إنشاء حساب Auth أو تغيير إعدادات مزوّد البريد يتم من لوحة Supabase، وليس من الصفحة العامة.

## 5) مكتبة الفيديوهات المركزية

تُحفظ سجلات الفيديوهات في جدول `public.posts` الموجود بالفعل. يستخدم `kind='video'` للفيديو المنشور و`kind='video_hidden'` للفيديو المحفوظ لكن المخفي عن الزوار؛ ولا يتطلب ذلك إضافة عمود أو حذف بيانات موجودة. يحفظ `category_slug` القسم المرتبط، ويحفظ `source` اسم القسم أو الموضوع المرتبط، بينما يكون `title` عنوان الفيديو الذي يكتبه المسؤول. الملفات ترفع إلى مساحة `site-media`، وتحفظ مساراتها في قاعدة البيانات. لا تُنشأ فيديوهات تلقائياً، وتظل جميع الفيديوهات القديمة كما هي.

تُدار السجلات من الصفحة المحمية `/admin/videos`: إضافة عنوان ووصف وصورة مصغرة وملف فيديو أو رابط، اختيار القسم أو الموضوع، تعديل البيانات ونقل الفيديو وحذفه، مع زر سريع للنشر أو الإخفاء. يسترجع المسؤول الفيديوهات المنشورة والمخفية من وظيفة خادم تتحقق من البريد المصرح به ودور admin؛ أما دالة المكتبة العامة فلا تعيد السجلات المخفية.

**نفّذ SQL التالي في Supabase SQL Editor حتى يصبح الإخفاء محمياً أيضاً من REST وStorage، وليس مجرد إخفاء بصري في الصفحة.** يفترض SQL أن دالة `public.has_role(uuid, public.app_role)` وسياسات المسؤول الحالية موجودة:

```sql
-- Public visitors can read published posts, but never hidden videos.
DROP POLICY IF EXISTS public_posts ON public.posts;
DROP POLICY IF EXISTS public_posts_visible ON public.posts;
CREATE POLICY public_posts_visible
  ON public.posts FOR SELECT TO anon, authenticated
  USING (kind <> 'video_hidden');

-- The authorized administrator can also read hidden videos.
DROP POLICY IF EXISTS admin_posts_read ON public.posts;
CREATE POLICY admin_posts_read
  ON public.posts FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

-- Keep the bucket private so public URLs cannot bypass object policies.
UPDATE storage.buckets SET public = false WHERE id = 'site-media';

-- SECURITY DEFINER is required because ordinary visitors cannot SELECT hidden posts.
CREATE OR REPLACE FUNCTION public.is_hidden_video_media(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $hidden_video_media$
  SELECT EXISTS (
    SELECT 1
    FROM public.posts p
    WHERE p.kind = 'video_hidden'
      AND (p.video_url = object_name OR p.image_path = object_name)
  );
$hidden_video_media$;
REVOKE ALL ON FUNCTION public.is_hidden_video_media(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_hidden_video_media(text) TO anon, authenticated;

-- Publicly read ordinary media, but not files belonging to hidden videos.
DROP POLICY IF EXISTS media_read ON storage.objects;
CREATE POLICY media_read
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'site-media'
    AND (
      NOT public.is_hidden_video_media(name)
      OR (
        (select auth.role()) = 'authenticated'
        AND (select public.has_role((select auth.uid()), 'admin'))
      )
    )
  );
```

لا تحذف أي سجل فيديو قديم لتنفيذ هذا التغيير. الفيديوهات الموجودة حالياً تظل `kind='video'` وتبقى ظاهرة؛ استخدم زر «إخفاء» فقط للسجلات التي تريد إخفاءها. بعد تطبيق SQL، اختبر أن الزائر لا يستطيع قراءة سجل `video_hidden` أو تنزيل ملفه، بينما يستطيع المسؤول معاينته ونشره.

## 6) ملاحظات المسابقات

- خيارات عدد الأسئلة: 10 أو 15 أو 20 أو 30 أو 50 (حسب المتاح) بالإضافة إلى «كل الأسئلة».
- جلسة المسابقة تُحفظ كسجل محاولة معلّق في قاعدة البيانات بمعرّف UUID عشوائي؛ يتم حفظ اختيار المتسابق لكل سؤال على الخادم، ثم اعتماد النتيجة بعد إكمال الجميع. لا يحتاج هذا المسار إلى سر تشفير إضافي.
- يستخدم الترتيب هوية متسابق مستعارة محفوظة في متصفح الزائر. حذف بيانات المتصفح أو استخدام جهاز آخر ينشئ هوية جديدة؛ هذا ليس تحققاً من الهوية المدنية.
- القيمة الافتراضية 10 نقاط لكل إجابة صحيحة. يمكن تغييرها من تبويب «نظام النقاط» داخل لوحة الإدارة، وتُحسب لوحة الشرف وفق القيمة الحالية؛ لذلك فإن تغيير القيمة يعيد احتساب ترتيب النقاط للمحاولات السابقة أيضاً.
- هوية المتسابق المستعار تحفظ في `localStorage` لربط مشاركاته على المتصفح نفسه. يستطيع صاحب الجهاز مسح بيانات المتصفح أو تغيير هذه الهوية، لذلك هذا الربط يمنع تكرار الهوية العادي لكنه لا يساوي تسجيل حساب موثّق ولا يوقف إنشاء هويات متعددة بواسطة شخص متعمد.
- مستوى الصعوبة موجود حالياً على المسابقة. إضافة مستوى صعوبة مستقل لكل سؤال، أو حقل شرح تعليمي مستقل عن المصدر، تحتاج حقولاً جديدة في قاعدة البيانات ومزامنة ملفات الأنواع المولّدة.
- المسابقات التجريبية الموجودة في قاعدة البيانات تحتوي حالياً على 3 أسئلة فقط لكل مسابقة. يجب على المسؤول إضافة ما لا يقل عن 10 أسئلة رباعية الاختيارات للمسابقة قبل أن يصبح خيار 10 أسئلة متاحاً، و20 أو 30 عند إضافة هذا العدد. لا تنشئ الواجهة أسئلة دينية من تلقاء نفسها ولا تختلق بيانات.

## 7) ما يجب اختباره بعد تنفيذ إعدادات Supabase

1. تسجيل الدخول بالبريد المصرح له يفتح `/admin`.
2. حساب آخر حتى لو كان مسجلاً لا يحصل على صلاحيات الإدارة.
3. مستخدم مجهول أو مسجل عادي لا يستطيع الكتابة إلى `posts` أو `categories` أو `quizzes` أو `quiz_questions` أو رفع ملفات `site-media`.
4. طلبات REST المباشرة من anon/authenticated لا تستطيع قراءة `correct_index` أو سجلات `quiz_attempts`.
5. لا تبدأ مسابقة من 10 أو 20 أو 30 سؤالاً إلا عند توفر العدد؛ لا تتكرر الأسئلة في الجلسة.
6. لا يمكن تسجيل إجابة ثانية للسؤال نفسه، ولا اعتماد نتيجة قبل الإجابة على جميع الأسئلة.
7. يتم ترتيب لوحة الشرف حسب النقاط ثم نسبة الإجابات الصحيحة ثم عدد المسابقات المكتملة.
8. يستطيع المسؤول حفظ فيديو بحالة «مخفي» ومعاينته، بينما لا يظهر للزائر في صفحة الفيديوهات أو البحث أو رابط الموضوع المباشر، ولا يستطيع تنزيل ملفه من Storage.
9. عند نشر الفيديو يظهر للزوار في المكتبة والقسم المرتبط والبحث، ويعمل زر «شاهد الفيديو» على تشغيله داخل الموقع.
10. بعد رفع فيديو وصورة مصغرة، أعد تحميل الموقع وتأكد من بقاء السجل والملفات؛ ثم جرّب تعديل الفيديو ونقله وحذفه من لوحة المسؤول.

## 8) صفحة «إدارة مكتبة الفيديوهات» (`/admin/videos`)

عنوان الصفحة «مكتبة فيديوهات الموقع». تجمع كل فيديو موجود في الموقع من جدول `public.posts` الدائم:

- **فيديو مستقل**: سجل `kind='video'` (منشور) أو `kind='video_hidden'` (مخفي). يرتبط بالدرس عندما يساوي `source` عنوان الدرس حرفياً ويطابق `category_slug` قسمه، أو بالقسم عندما يساوي `source` اسم القسم.
- **فيديو داخل درس**: درس عادي يحتوي على `video_url`. يظهر في المكتبة باسم الدرس نفسه، ولا يُغيَّر اسم الدرس عند تعديل الفيديو أو نقله أو حذفه (يُفرَّغ `video_url` فقط).

لا توجد بيانات تجريبية، ولا يُنشأ أي فيديو تلقائياً؛ كل ما يظهر في الصفحة هو ما في قاعدة البيانات فعلاً. يظهر زر ▶ صغير بجوار عنوان كل درس أو قسم مرتبط بفيديو منشور، ويختفي تلقائياً عند حذف الفيديو أو إخفائه.

الحماية: الصفحة تتحقق من المسؤول في الخادم (`ADMIN_EMAIL` + دور `admin`)، وكل عمليات الإضافة والتعديل والحذف والرفع محمية بسياسات قاعدة البيانات والتخزين `has_role(..., 'admin')`. لا توجد سياسة تسمح لأي مستخدم بإضافة دور لنفسه.

### إعدادات اختيارية تُطبَّق من Lovable / Supabase SQL Editor

```sql
-- 1) مسؤول رئيسي واحد فقط: تمنع قاعدة البيانات وجود أكثر من حساب بدور admin.
CREATE UNIQUE INDEX IF NOT EXISTS user_roles_single_admin
  ON public.user_roles (role) WHERE role = 'admin'::public.app_role;

-- 2) تاريخ آخر تعديل لكل فيديو (تعرضه الصفحة تلقائياً عند وجوده).
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS posts_touch_updated_at ON public.posts;
CREATE TRIGGER posts_touch_updated_at BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
```

بعد إضافة العمود، أعد توليد ملف الأنواع من Lovable. حتى ذلك الحين تعرض الصفحة تاريخ الإضافة فقط.

## 9) الوضع الداكن والفاتح

زر ☀️/🌙 في رأس كل الصفحات (ومنها لوحة الإدارة). يُحفظ الاختيار في متصفح الزائر (`localStorage`)، ويُطبَّق قبل ظهور الصفحة حتى لا يحدث وميض. الوضع الفاتح يبقى بالألوان الأصلية نفسها.

## 10) بنك أسئلة «رحلة مع القرآن الكريم»

من لوحة الإدارة ← «المسابقات والأسئلة» ← اختر المسابقة ← زر «📚 إضافة بنك أسئلة المصحف». يضيف الخادم (للمسؤول فقط) أكثر من 700 سؤال مولّدة من بيانات المصحف المحفوظة في جدول `quran_surahs` (رواية حفص)، ويتخطى أي سؤال موجود مسبقاً، لذا يمكن إعادة الضغط دون تكرار.

أنواع الأسئلة: ترتيب السور، السورة حسب رقمها، السورة التالية، عدد آيات كل سورة (العدّ الكوفي)، السور المكية والمدنية (مع استبعاد السور المختلف في تصنيفها: الفاتحة، الرعد، الحج، الرحمن، الصف، التغابن، الإنسان، المطففين، البينة، الزلزلة، الإخلاص، الفلق، الناس)، وفي أي سورة وردت الآية (فقط الآيات التي لا يتكرر نصها في سورة أخرى).

**لم تُولَّد أسئلة عن قصص الأنبياء وأسباب النزول والصحابة ومعاني الكلمات**، لأنها تحتاج مراجعة علمية من مصدر موثوق ولا يمكن استخراجها من نص المصحف وحده. أضفها يدوياً من نموذج «إضافة سؤال» مع ذكر المصدر.

المستوى محفوظ في `sort_order` (المستوى × 100000 + الترتيب): 1 سهل، 2 متوسط، 3 صعب، 4 تحدٍّ. الأسئلة القديمة بدون مستوى تظهر في «كل المستويات» فقط.

أثناء المسابقة لا يرسل الخادم أي معلومة عن صحة الإجابة؛ تُحسب النتيجة بعد «إنهاء المسابقة» فقط: الصحيح، الخطأ، النقاط، والنتيجة (فائز عند 60% أو أكثر، وإلا راسب).

## 11. Student accounts, question bank and site texts

- **One login page** (`/login`) has two tabs: «لدي حساب» and «طالب جديد». After signing in, the server-side
  check sends the administrator to `/admin` and every other account to `/account` («حسابي»).
- **Student data** (name, phone, city, bio) is stored in the student's own Supabase Auth record
  (`user_metadata`), which only that student can read or change from the browser. Quiz results of a
  signed-in student are saved under their account id and shown only to them (`getMyQuizResults` filters by
  the signed-in user on the server).
- **Student management** (`/admin/students`, admin only): list, search, rename, confirm email, suspend /
  re-activate, delete. The administrator account is never listed or changed there.
- **Question bank** (`/admin/questions`, admin only): one list of every question with counts per level and
  per section, search and filters, add / edit / delete, level, section, four options with the correct one,
  explanation and source. The «تحميل بنك الأسئلة» button loads the Mushaf bank and the reviewed questions
  (hadith from al-Bukhari and Muslim with their numbers, seerah, prophets, aqeedah, fiqh, akhlaq, sahaba)
  into the database. It never deletes and never duplicates, and can be run again safely.
- The explanation and section are kept inside `quiz_questions.source` as JSON (`{"v":1,"sec","ref","exp"}`),
  because the schema is managed by Lovable. Old plain-text sources still work.
- During a quiz nothing about correctness, explanation or source is sent to the browser. After «إنهاء
  المسابقة» the result includes a per-question review with the correct answer, explanation and source.
- **Site texts** («لوحة الإدارة ← نصوص الموقع»): the home-page hero texts and the footer line are saved in
  `site_settings` (`site_text_*` keys). An empty value keeps the original text.

## 12. Admin sign-in, dashboard, sign-language videos and admission

- **One sign-in for everything**: «🔐 دخول المسؤول» in the footer goes to `/admin` when the administrator is
  already signed in, otherwise to `/login`. `/login` checks the session on the server and opens `/admin`
  directly for the administrator (no second password); students go to `/account`.
- **Session**: kept by Supabase in the browser (auto-refreshed). Every admin page listens to the session:
  signing out (here or in another tab) sends the page back to `/login`.
- **Protection layers** (tested): admin server functions reject requests without a session (401) and
  with a forged token (`Invalid token`); a real non-admin session gets «missing_role» from `has_role`;
  database RLS rejects visitor writes to posts, site_settings, quiz_questions and user_roles, and
  user_roles cannot be read or granted from the site. Admin pages render nothing until the server confirms.
- **Dashboard**: «نظرة عامة» lists every admin area; the signed-in bar on every admin page shows the
  administrator, links between admin areas and «تسجيل الخروج».
- **Sign-language videos**: in «مكتبة فيديوهات الموقع», tick «🤟 فيديو بلغة الإشارة». The marker is stored in
  `posts.source_url = "sign-language"` (never rendered as a link). Published ones appear on `/sign-language`.
- **Admission** («القبول والتسجيل» tab): open/closed switch, start/end dates, information, terms, steps,
  saved as `admission_*` keys in site_settings and shown on `/admission`. When registration is closed or
  outside the dates, the «طالب جديد» tab on `/login` stops offering sign-up. To block sign-ups at the
  Supabase level too, disable «Allow new users to sign up» in Authentication settings while it is closed.

## 13. «▶ Play Video» on every page

- One reusable component, `PlayVideo` (src/components/video-player.tsx), reads the central video library
  (posts with kind `video`) and renders a small «▶ Play Video» pill only when a published video is linked
  to that exact place. The video plays inside the site (YouTube embed or uploaded file).
- Places («anchors», stored in `posts.source` of the video record, see src/lib/video-library.ts):
  sections and lessons (as before: section name / exact lesson title), `@page:<path>` for any page title
  (every `PageTitle` checks its own path, so new pages are covered automatically) and the home-page blocks,
  `@quran:<surah>` / `@quran:<surah>:<verse>`, `@tafsir:<surah>:<verse>`, `@quiz:<id>`, and
  `@para:<lessonId>:<start of paragraph>` for one paragraph inside a lesson (the text is never changed).
- In «مكتبة فيديوهات الموقع» the place picker is searchable and grouped (pages, sections, lessons,
  paragraphs, quizzes, surahs + verse number / tafsir); each row shows where the video appears and every
  other place the same video is used.
