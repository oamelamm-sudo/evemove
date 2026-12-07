import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { BookOpen, ArrowLeft, Search, ShieldCheck, Trophy, Play } from "lucide-react";
import { libraryOptions, pageHead } from "@/lib/library";
import { CategoryCard, PostCard } from "@/components/library-ui";
import { Button } from "@/components/ui/button";
import hero from "@/assets/mosque-hero.asset.json";
import { useSiteText } from "@/lib/site-texts";
import { PlayVideo } from "@/components/video-player";
import { pageAnchor } from "@/lib/video-library";
export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(libraryOptions),
  head: () => ({
    ...pageHead(
      "كلية التربية النوعية — علمٌ ينفع وإيمانٌ يرتقي",
      "مكتبتك الإسلامية للقرآن الكريم والأحاديث والأذكار والمعرفة الموثّقة والمسابقات الدينية.",
    ),
    meta: [
      ...pageHead(
        "كلية التربية النوعية — علمٌ ينفع وإيمانٌ يرتقي",
        "مكتبتك الإسلامية للقرآن الكريم والأحاديث والأذكار والمعرفة الموثّقة والمسابقات الدينية.",
      ).meta,
    ],
  }),
  component: Home,
});
function Home() {
  const { data } = useSuspenseQuery(libraryOptions);
  const navigate = useNavigate();
  const heroTitle = useSiteText("site_text_hero_title");
  const heroSubtitle = useSiteText("site_text_hero_subtitle");
  const heroText = useSiteText("site_text_hero_text");
  const heroTrust = useSiteText("site_text_hero_trust");
  return (
    <>
      <section className="hero">
        <img className="hero-image" src={hero.url} alt="فناء مسجد بأقواس وقبة ومئذنة" />
        <div className="container hero-content">
          <div className="hero-kicker">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
          <div className="title-with-video hero-title-row">
            <h1>{heroTitle}</h1>
            <PlayVideo anchor={pageAnchor("/")} label={heroTitle} />
          </div>
          <h2>{heroSubtitle}</h2>
          <p>{heroText}</p>
          <div className="hero-actions">
            <Button size="lg" asChild>
              <Link to="/sections">
                <BookOpen />
                تصفّح أقسام الموقع
                <ArrowLeft />
              </Link>
            </Button>
            <Button variant="outline" className="hero-secondary" size="lg" asChild>
              <Link to="/quizzes">
                <Trophy />
                اختبر معرفتك
              </Link>
            </Button>
          </div>
          <div className="hero-trust">
            <ShieldCheck />
            {heroTrust}
          </div>
        </div>
      </section>
      <section className="container quick-links-grid" aria-label="روابط سريعة">
        <Link to="/category/$slug" params={{ slug: "videos" }} className="quick-link-card">
          <Play />
          <span><strong>شاهد الفيديو</strong><small>الدروس والمرئيات الإسلامية</small></span>
          <ArrowLeft />
        </Link>
        <Link to="/category/$slug" params={{ slug: "leaderboard" }} className="quick-link-card">
          <Trophy />
          <span><strong>المتصدرون</strong><small>لوحة شرف أبطال المعرفة</small></span>
          <ArrowLeft />
        </Link>
      </section>
      <div className="search-strip">
        <div className="container">
          <form
            className="search-form"
            onSubmit={(e) => {
              e.preventDefault();
              const q = new FormData(e.currentTarget).get("q")?.toString() ?? "";
              void navigate({ to: "/search", search: { q, category: "" } });
            }}
          >
            <Search />
            <input
              name="q"
              aria-label="البحث الشامل"
              placeholder="ابحث عن آية، حديث، دعاء، أو موضوع يهمّك..."
            />
            <Button type="submit">
              بحث
              <ArrowLeft />
            </Button>
          </form>
        </div>
      </div>
      <section className="section container">
        <div className="section-heading">
          <div>
            <div className="title-with-video">
              <h2>اكتشف أبواب المعرفة</h2>
              <PlayVideo anchor={pageAnchor("/#categories")} label="اكتشف أبواب المعرفة" />
            </div>
            <p>كل ما تحتاجه لتتعلّم دينك، في مكان واحد</p>
          </div>
          <Link className="text-link" to="/sections">
            جميع الأقسام
            <ArrowLeft />
          </Link>
        </div>
        <div className="categories-grid">
          {data.categories.map((c) => (
            <CategoryCard key={c.slug} category={c} />
          ))}
        </div>
      </section>
      <section className="daily-band">
        <div className="container daily-inner">
          <div className="daily-label">
            آيةٌ تضيء يومك
            <PlayVideo inline anchor={pageAnchor("/#daily")} label="آيةٌ تضيء يومك" />
          </div>
          <div className="daily-verse">
            ﴿ وَقُل رَّبِّ زِدْنِي عِلْمًا ﴾
            <span className="daily-source">سورة طه • الآية ١١٤</span>
          </div>
          <Link className="text-link" to="/quran" search={{ surah: 20, verse: 114 }}>
            اقرأ السورة
            <ArrowLeft />
          </Link>
        </div>
      </section>
      <section className="section container">
        <div className="section-heading">
          <div>
            <div className="title-with-video">
              <h2>زادك من المعرفة</h2>
              <PlayVideo anchor={pageAnchor("/#topics")} label="زادك من المعرفة" />
            </div>
            <p>موضوعات مختارة تنفعك في دينك وحياتك</p>
          </div>
          <Link to="/search" search={{ q: "", category: "" }} className="text-link">
            كل الموضوعات
            <ArrowLeft />
          </Link>
        </div>
        <div className="posts-grid">
          {data.posts.slice(0, 3).map((p) => (
            <PostCard key={p.id} post={p} />
          ))}
        </div>
      </section>
      <section className="section container">
        <div className="section-heading">
          <div>
            <h2>تعلّم، واختبر معرفتك</h2>
            <p>خطوة جديدة في رحلتك مع العلم</p>
          </div>
          <Link to="/quizzes" className="text-link">
            جميع المسابقات
            <ArrowLeft />
          </Link>
        </div>
        <div className="quizzes-grid">
          {data.quizzes.map((q) => (
            <Link key={q.id} to="/quiz/$id" params={{ id: q.id }} className="quiz-card">
              <Trophy />
              <h3>{q.title}</h3>
              <p>{q.description}</p>
              <span className="text-link">
                ابدأ المسابقة
                <Play />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
