DROP POLICY IF EXISTS public_attempts ON public.quiz_attempts;
DROP POLICY IF EXISTS public_questions ON public.quiz_questions;
DROP POLICY IF EXISTS public_posts ON public.posts;
DROP POLICY IF EXISTS public_categories ON public.categories;
DROP POLICY IF EXISTS public_quizzes ON public.quizzes;
DROP POLICY IF EXISTS public_settings ON public.site_settings;
CREATE POLICY admin_posts_read ON public.posts FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY admin_categories_read ON public.categories FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY admin_quizzes_read ON public.quizzes FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY admin_settings_read ON public.site_settings FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY admin_questions_read ON public.quiz_questions FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
DROP POLICY IF EXISTS media_read ON storage.objects;
CREATE POLICY media_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id='site-media' AND (select public.has_role((select auth.uid()), 'admin')));
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT (_user_id = auth.uid() OR auth.role() = 'service_role') AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role) $$;