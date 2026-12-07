# إعداد دخول المسؤول وحماية بيانات المسابقات

> هذه الخطوات مطلوبة قبل نشر النسخة. لم يتم تنفيذها تلقائياً لأن مخطط قاعدة البيانات وصلاحيات المشروع تُدار من لوحة Supabase/Lovable.

## 1) إعداد أسرار الخادم

في إعدادات Secrets / Environment الخاصة ببيئة النشر، أضف:

- `ADMIN_EMAIL`: عنوان Gmail الوحيد الذي تريد السماح له بإدارة الموقع.
- `QUIZ_SESSION_SECRET`: قيمة عشوائية قوية لا تقل عن 32 حرفاً. لا تضعها في ملفات الواجهة أو Git.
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

صفحة `/login` هي الآن صفحة تسجيل دخول المسؤول بالبريد وكلمة المرور، ولا تعرض خيار إنشاء حساب. تحقق الخادم يتطلب تطابق البريد مع `ADMIN_EMAIL` ووجود دور admin في قاعدة البيانات. إنشاء حساب Auth أو تغيير إعدادات مزوّد البريد يتم من لوحة Supabase، وليس من الصفحة العامة.

## 5) ملاحظات المسابقات

- لا تظهر خيارات 10 أو 20 أو 30 إلا إذا توفر هذا العدد من الأسئلة الصالحة ذات أربعة اختيارات.
- جلسة المسابقة مشفرة على الخادم، وتُنشأ لها محاولة معلقة؛ يتم تسجيل إجابة واحدة لكل سؤال ثم اعتماد النتيجة بعد إكمال الجميع.
- يستخدم الترتيب هوية متسابق مستعارة محفوظة في متصفح الزائر. حذف بيانات المتصفح أو استخدام جهاز آخر ينشئ هوية جديدة؛ هذا ليس تحققاً من الهوية المدنية.
- القيمة الافتراضية 10 نقاط لكل إجابة صحيحة. يمكن تغييرها من تبويب «نظام النقاط» داخل لوحة الإدارة، وتُحسب لوحة الشرف وفق القيمة الحالية؛ لذلك فإن تغيير القيمة يعيد احتساب ترتيب النقاط للمحاولات السابقة أيضاً.
- هوية المتسابق المستعار تحفظ في `localStorage` لربط مشاركاته على المتصفح نفسه. يستطيع صاحب الجهاز مسح بيانات المتصفح أو تغيير هذه الهوية، لذلك هذا الربط يمنع تكرار الهوية العادي لكنه لا يساوي تسجيل حساب موثّق ولا يوقف إنشاء هويات متعددة بواسطة شخص متعمد.
- مستوى الصعوبة موجود حالياً على المسابقة. إضافة مستوى صعوبة مستقل لكل سؤال، أو حقل شرح تعليمي مستقل عن المصدر، تحتاج حقولاً جديدة في قاعدة البيانات ومزامنة ملفات الأنواع المولّدة.
- المسابقات التجريبية الموجودة في قاعدة البيانات تحتوي حالياً على 3 أسئلة فقط لكل مسابقة. يجب على المسؤول إضافة ما لا يقل عن 10 أسئلة رباعية الاختيارات للمسابقة قبل أن يصبح خيار 10 أسئلة متاحاً، و20 أو 30 عند إضافة هذا العدد. لا تنشئ الواجهة أسئلة دينية من تلقاء نفسها ولا تختلق بيانات.

## 6) ما يجب اختباره بعد تنفيذ إعدادات Supabase

1. تسجيل الدخول بالبريد المصرح له يفتح `/admin`.
2. حساب آخر حتى لو كان مسجلاً لا يحصل على صلاحيات الإدارة.
3. مستخدم مجهول أو مسجل عادي لا يستطيع الكتابة إلى `posts` أو `categories` أو `quizzes` أو `quiz_questions` أو رفع ملفات `site-media`.
4. طلبات REST المباشرة من anon/authenticated لا تستطيع قراءة `correct_index` أو سجلات `quiz_attempts`.
5. لا تبدأ مسابقة من 10 أو 20 أو 30 سؤالاً إلا عند توفر العدد؛ لا تتكرر الأسئلة في الجلسة.
6. لا يمكن تسجيل إجابة ثانية للسؤال نفسه، ولا اعتماد نتيجة قبل الإجابة على جميع الأسئلة.
7. يتم ترتيب لوحة الشرف حسب النقاط ثم نسبة الإجابات الصحيحة ثم عدد المسابقات المكتملة.
