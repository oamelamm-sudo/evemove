CREATE TYPE public.app_role AS ENUM ('admin','user');
CREATE TABLE public.user_roles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,role public.app_role NOT NULL,UNIQUE(user_id,role));
GRANT SELECT ON public.user_roles TO authenticated; GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_roles ON public.user_roles FOR SELECT TO authenticated USING(user_id=(select auth.uid()));
CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role) $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) FROM public,anon; GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated,service_role;
CREATE TABLE public.categories(slug text PRIMARY KEY,name text NOT NULL,description text NOT NULL DEFAULT '',icon text NOT NULL DEFAULT 'BookOpen',sort_order integer NOT NULL DEFAULT 0);
GRANT SELECT ON public.categories TO anon; GRANT SELECT,INSERT,UPDATE,DELETE ON public.categories TO authenticated; GRANT ALL ON public.categories TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_categories ON public.categories FOR SELECT TO anon,authenticated USING(true);
CREATE POLICY admin_categories_insert ON public.categories FOR INSERT TO authenticated WITH CHECK((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY admin_categories_update ON public.categories FOR UPDATE TO authenticated USING((select public.has_role((select auth.uid()),'admin'))) WITH CHECK((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY admin_categories_delete ON public.categories FOR DELETE TO authenticated USING((select public.has_role((select auth.uid()),'admin')));
CREATE TABLE public.posts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),category_slug text REFERENCES public.categories(slug) ON UPDATE CASCADE,title text NOT NULL,description text NOT NULL DEFAULT '',body text NOT NULL DEFAULT '',source text NOT NULL,source_url text NOT NULL DEFAULT '',image_path text NOT NULL DEFAULT '',video_url text NOT NULL DEFAULT '',kind text NOT NULL DEFAULT 'article',created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.posts TO anon; GRANT SELECT,INSERT,UPDATE,DELETE ON public.posts TO authenticated; GRANT ALL ON public.posts TO service_role;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_posts ON public.posts FOR SELECT TO anon,authenticated USING(true);
CREATE POLICY admin_posts_insert ON public.posts FOR INSERT TO authenticated WITH CHECK((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY admin_posts_update ON public.posts FOR UPDATE TO authenticated USING((select public.has_role((select auth.uid()),'admin'))) WITH CHECK((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY admin_posts_delete ON public.posts FOR DELETE TO authenticated USING((select public.has_role((select auth.uid()),'admin')));
CREATE INDEX posts_category_idx ON public.posts(category_slug,created_at DESC);
CREATE TABLE public.favorites(user_id uuid NOT NULL,post_id uuid REFERENCES public.posts(id) ON DELETE CASCADE NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,post_id));
GRANT SELECT,INSERT,DELETE ON public.favorites TO authenticated; GRANT ALL ON public.favorites TO service_role;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_favorites_read ON public.favorites FOR SELECT TO authenticated USING(user_id=(select auth.uid()));
CREATE POLICY own_favorites_insert ON public.favorites FOR INSERT TO authenticated WITH CHECK(user_id=(select auth.uid()));
CREATE POLICY own_favorites_delete ON public.favorites FOR DELETE TO authenticated USING(user_id=(select auth.uid()));
CREATE INDEX favorites_post_idx ON public.favorites(post_id);
CREATE TABLE public.quizzes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),title text NOT NULL,category_slug text REFERENCES public.categories(slug),level text NOT NULL DEFAULT 'easy',description text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.quizzes TO anon; GRANT SELECT,INSERT,UPDATE,DELETE ON public.quizzes TO authenticated; GRANT ALL ON public.quizzes TO service_role;
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_quizzes ON public.quizzes FOR SELECT TO anon,authenticated USING(true);
CREATE POLICY admin_quizzes_insert ON public.quizzes FOR INSERT TO authenticated WITH CHECK((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY admin_quizzes_update ON public.quizzes FOR UPDATE TO authenticated USING((select public.has_role((select auth.uid()),'admin'))) WITH CHECK((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY admin_quizzes_delete ON public.quizzes FOR DELETE TO authenticated USING((select public.has_role((select auth.uid()),'admin')));
CREATE INDEX quizzes_category_idx ON public.quizzes(category_slug);
CREATE TABLE public.quiz_questions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),quiz_id uuid REFERENCES public.quizzes(id) ON DELETE CASCADE NOT NULL,prompt text NOT NULL,options jsonb NOT NULL,correct_index integer NOT NULL,source text NOT NULL,sort_order integer NOT NULL DEFAULT 0);
GRANT SELECT ON public.quiz_questions TO anon; GRANT SELECT,INSERT,UPDATE,DELETE ON public.quiz_questions TO authenticated; GRANT ALL ON public.quiz_questions TO service_role;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_questions ON public.quiz_questions FOR SELECT TO anon,authenticated USING(true);
CREATE POLICY admin_questions_insert ON public.quiz_questions FOR INSERT TO authenticated WITH CHECK((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY admin_questions_update ON public.quiz_questions FOR UPDATE TO authenticated USING((select public.has_role((select auth.uid()),'admin'))) WITH CHECK((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY admin_questions_delete ON public.quiz_questions FOR DELETE TO authenticated USING((select public.has_role((select auth.uid()),'admin')));
CREATE INDEX questions_quiz_idx ON public.quiz_questions(quiz_id,sort_order);
CREATE TABLE public.quiz_attempts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,quiz_id uuid REFERENCES public.quizzes(id) ON DELETE CASCADE NOT NULL,display_name text NOT NULL DEFAULT 'متعلم',score integer NOT NULL,total integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.quiz_attempts TO anon,authenticated; GRANT ALL ON public.quiz_attempts TO service_role;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_attempts ON public.quiz_attempts FOR SELECT TO anon,authenticated USING(true);
CREATE INDEX attempts_quiz_idx ON public.quiz_attempts(quiz_id,score DESC); CREATE INDEX attempts_user_idx ON public.quiz_attempts(user_id);
CREATE TABLE public.messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,email text NOT NULL,subject text NOT NULL,body text NOT NULL,is_read boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,UPDATE,DELETE ON public.messages TO authenticated; GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_messages_read ON public.messages FOR SELECT TO authenticated USING((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY admin_messages_update ON public.messages FOR UPDATE TO authenticated USING((select public.has_role((select auth.uid()),'admin'))) WITH CHECK((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY admin_messages_delete ON public.messages FOR DELETE TO authenticated USING((select public.has_role((select auth.uid()),'admin')));
CREATE TABLE public.site_settings(key text PRIMARY KEY,value text NOT NULL DEFAULT '');
GRANT SELECT ON public.site_settings TO anon; GRANT SELECT,INSERT,UPDATE ON public.site_settings TO authenticated; GRANT ALL ON public.site_settings TO service_role;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_settings ON public.site_settings FOR SELECT TO anon,authenticated USING(true);
CREATE POLICY admin_settings_insert ON public.site_settings FOR INSERT TO authenticated WITH CHECK((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY admin_settings_update ON public.site_settings FOR UPDATE TO authenticated USING((select public.has_role((select auth.uid()),'admin'))) WITH CHECK((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY media_read ON storage.objects FOR SELECT TO anon,authenticated USING(bucket_id='site-media');
CREATE POLICY media_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='site-media' AND (select public.has_role((select auth.uid()),'admin')));
CREATE POLICY media_update ON storage.objects FOR UPDATE TO authenticated USING(bucket_id='site-media' AND (select public.has_role((select auth.uid()),'admin'))) WITH CHECK(bucket_id='site-media' AND (select public.has_role((select auth.uid()),'admin')));
CREATE POLICY media_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id='site-media' AND (select public.has_role((select auth.uid()),'admin')));
INSERT INTO public.categories(slug,name,description,icon,sort_order) VALUES ('quran','القرآن الكريم','كلام الله، نور القلوب وهدى الحياة','BookOpen',1),('tafsir','تفسير القرآن الكريم','تدبّر معاني الآيات وافهم رسالتها','BookText',2),('hadith','الأحاديث النبوية','من هدي النبي ﷺ وسنّته الشريفة','ScrollText',3),('prophets','قصص الأنبياء','عبر وحكمة من سير الأنبياء','Mountain',4),('seerah','السيرة النبوية','رحلة في حياة خير البشر ﷺ','Landmark',5),('adhkar','أذكار الصباح والمساء','ذكر يطمئن به قلبك كل يوم','Sun',6),('duas','الأدعية الإسلامية','ادعُ ربّك بقلبٍ حاضر','HandHeart',7),('fiqh','فقه العبادات','تعلّم أحكام عباداتك','Scale',8),('aqeedah','العقيدة الإسلامية','أسس الإيمان الصحيح','ShieldCheck',9),('names','أسماء الله الحسنى','تعرّف على أسماء ربّك وصفاته','Sparkles',10),('knowledge','معلومات إسلامية','معرفة تنفعك في دينك وحياتك','Lightbulb',11),('questions','أسئلة وأجوبة دينية','إجابات موثّقة لتساؤلاتك','MessageCircleQuestion',12),('occasions','المناسبات الإسلامية','أيام مباركة ومواسم الطاعات','CalendarDays',13),('videos','شاهد الفيديو','مرئيات نافعة في مختلف العلوم','CirclePlay',14),('quizzes','المسابقات الدينية','اختبر معرفتك وتعلّم شيئاً جديداً','Trophy',15);
INSERT INTO public.posts(category_slug,title,description,body,source,source_url) VALUES
('hadith','إنما الأعمال بالنيات','النية أساس العمل ومفتاح القبول.','عن عمر بن الخطاب رضي الله عنه قال: سمعت رسول الله ﷺ يقول: «إنما الأعمال بالنيات، وإنما لكل امرئ ما نوى، فمن كانت هجرته إلى دنيا يصيبها أو إلى امرأة ينكحها فهجرته إلى ما هاجر إليه».','صحيح البخاري، الحديث 1','https://sunnah.com/bukhari:1'),
('hadith','خيركم من تعلّم القرآن وعلّمه','فضل تعلّم كتاب الله وتعليمه.','عن عثمان رضي الله عنه، عن النبي ﷺ قال: «خيركم من تعلّم القرآن وعلّمه».','صحيح البخاري، الحديث 5027','https://sunnah.com/bukhari:5027'),
('adhkar','ذكر الصباح والمساء: سيّد الاستغفار','دعاء عظيم ورد في صحيح البخاري.','«اللهم أنت ربي لا إله إلا أنت، خلقتني وأنا عبدك، وأنا على عهدك ووعدك ما استطعت، أعوذ بك من شر ما صنعت، أبوء لك بنعمتك علي، وأبوء بذنبي فاغفر لي، فإنه لا يغفر الذنوب إلا أنت».\nورد فضل قوله في النهار وفي الليل مع اليقين به.','صحيح البخاري، الحديث 6306','https://sunnah.com/bukhari:6306'),
('duas','ربّنا آتنا في الدنيا حسنة','دعاء جامع لخيري الدنيا والآخرة.','﴿وَمِنْهُم مَّن يَقُولُ رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ﴾','القرآن الكريم، سورة البقرة، الآية 201','https://quran.com/2/201'),
('prophets','يوسف عليه السلام: الصبر وحسن العاقبة','من الآيات الجامعة في قصة يوسف عليه السلام.','﴿قَالُوا أَإِنَّكَ لَأَنتَ يُوسُفُ ۖ قَالَ أَنَا يُوسُفُ وَهَٰذَا أَخِي ۖ قَدْ مَنَّ اللَّهُ عَلَيْنَا ۖ إِنَّهُ مَن يَتَّقِ وَيَصْبِرْ فَإِنَّ اللَّهَ لَا يُضِيعُ أَجْرَ الْمُحْسِنِينَ﴾','القرآن الكريم، سورة يوسف، الآية 90','https://quran.com/12/90'),
('seerah','رسول الله ﷺ: رحمة للعالمين','وصف رسالة النبي ﷺ في القرآن الكريم.','﴿وَمَا أَرْسَلْنَاكَ إِلَّا رَحْمَةً لِّلْعَالَمِينَ﴾','القرآن الكريم، سورة الأنبياء، الآية 107','https://quran.com/21/107'),
('fiqh','صفة الوضوء في القرآن الكريم','آية الوضوء من سورة المائدة.','﴿يَا أَيُّهَا الَّذِينَ آمَنُوا إِذَا قُمْتُمْ إِلَى الصَّلَاةِ فَاغْسِلُوا وُجُوهَكُمْ وَأَيْدِيَكُمْ إِلَى الْمَرَافِقِ وَامْسَحُوا بِرُءُوسِكُمْ وَأَرْجُلَكُمْ إِلَى الْكَعْبَيْنِ﴾\nهذا مقتطف من آية الوضوء؛ راجع الآية كاملة في المصدر.','القرآن الكريم، سورة المائدة، الآية 6','https://quran.com/5/6'),
('aqeedah','أركان الإيمان','الإيمان كما جاء في حديث جبريل عليه السلام.','قال ﷺ في جواب سؤال جبريل عن الإيمان: «أن تؤمن بالله، وملائكته، وكتبه، ورسله، واليوم الآخر، وتؤمن بالقدر خيره وشره».','صحيح مسلم، الحديث 8a','https://sunnah.com/muslim:8a'),
('names','ولله الأسماء الحسنى','الأسماء الحسنى والدعاء بها.','﴿وَلِلَّهِ الْأَسْمَاءُ الْحُسْنَىٰ فَادْعُوهُ بِهَا﴾\nمقتطف من الآية 180 من سورة الأعراف.','القرآن الكريم، سورة الأعراف، الآية 180','https://quran.com/7/180'),
('knowledge','فضل طلب العلم','طريق العلم طريق إلى الخير.','قال رسول الله ﷺ: «ومن سلك طريقاً يلتمس فيه علماً سهّل الله له به طريقاً إلى الجنة».\nمقتطف من الحديث.','صحيح مسلم، الحديث 2699a','https://sunnah.com/muslim:2699a'),
('questions','ما الدليل على فرض صيام رمضان؟','الدليل من كتاب الله تعالى.','﴿يَا أَيُّهَا الَّذِينَ آمَنُوا كُتِبَ عَلَيْكُمُ الصِّيَامُ كَمَا كُتِبَ عَلَى الَّذِينَ مِن قَبْلِكُمْ لَعَلَّكُمْ تَتَّقُونَ﴾\nوجاء تعيين شهر رمضان في الآية 185 من السورة نفسها.','القرآن الكريم، سورة البقرة، الآيتان 183 و185','https://quran.com/2/183'),
('occasions','شهر رمضان الذي أُنزل فيه القرآن','موسم القرآن والهداية.','﴿شَهْرُ رَمَضَانَ الَّذِي أُنزِلَ فِيهِ الْقُرْآنُ هُدًى لِّلنَّاسِ وَبَيِّنَاتٍ مِّنَ الْهُدَىٰ وَالْفُرْقَانِ﴾\nمقتطف من الآية.','القرآن الكريم، سورة البقرة، الآية 185','https://quran.com/2/185');
INSERT INTO public.quizzes(id,title,category_slug,level,description) VALUES ('11111111-1111-4111-8111-111111111111','رحلة مع القرآن الكريم','quran','easy','اختبر معرفتك بكتاب الله'),('22222222-2222-4222-8222-222222222222','من هدي النبي ﷺ','hadith','medium','تعلّم من الأحاديث الصحيحة'),('33333333-3333-4333-8333-333333333333','تدبّر آيات القرآن','quran','hard','معرفة الآيات ومواضعها');
INSERT INTO public.quiz_questions(quiz_id,prompt,options,correct_index,source,sort_order) VALUES
('11111111-1111-4111-8111-111111111111','ما أول سورة في ترتيب المصحف؟','["الفاتحة","البقرة","الإخلاص","الناس"]',0,'المصحف الشريف، ترتيب السور',1),
('11111111-1111-4111-8111-111111111111','في أي شهر أُنزل القرآن؟','["رجب","رمضان","شوال","محرم"]',1,'سورة البقرة، الآية 185',2),
('11111111-1111-4111-8111-111111111111','أي سورة تبدأ بـ «قل هو الله أحد»؟','["الفلق","الناس","الإخلاص","الكوثر"]',2,'سورة الإخلاص، الآية 1',3),
('22222222-2222-4222-8222-222222222222','أكمل الحديث: إنما الأعمال ...','["بالنيات","بالأقوال","بالأموال","بالكثرة"]',0,'صحيح البخاري، الحديث 1',1),
('22222222-2222-4222-8222-222222222222','ورد في الحديث: خيركم من تعلّم القرآن و...','["كتبه","علّمه","سمعه","حمله"]',1,'صحيح البخاري، الحديث 5027',2),
('22222222-2222-4222-8222-222222222222','من راوي حديث «إنما الأعمال بالنيات»؟','["أنس بن مالك","عمر بن الخطاب","أبو هريرة","عثمان بن عفان"]',1,'صحيح البخاري، الحديث 1',3),
('33333333-3333-4333-8333-333333333333','أين ورد دعاء «ربنا آتنا في الدنيا حسنة»؟','["البقرة 201","آل عمران 8","الأعراف 23","إبراهيم 40"]',0,'سورة البقرة، الآية 201',1),
('33333333-3333-4333-8333-333333333333','أين وردت آية الوضوء؟','["المائدة 6","النساء 1","البقرة 255","النور 35"]',0,'سورة المائدة، الآية 6',2),
('33333333-3333-4333-8333-333333333333','في أي سورة ورد «وما أرسلناك إلا رحمة للعالمين»؟','["مريم","يس","الأنبياء","الفرقان"]',2,'سورة الأنبياء، الآية 107',3);
INSERT INTO public.site_settings(key,value) VALUES('contact_email','');