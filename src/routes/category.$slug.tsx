import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Trophy, ChevronRight, ChevronLeft, Search, Settings } from "lucide-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useIsAdmin } from "@/lib/use-account";
import { VideoTitleButton } from "@/components/video-player";
import { videosForSection } from "@/lib/video-library";
import { libraryOptions, pageHead, normalizeArabic } from "@/lib/library";
import { getLeaderboard } from "@/lib/library.functions";
import { PageTitle, PostCard, Empty } from "@/components/library-ui";
import { Button } from "@/components/ui/button";

type LeaderboardPage = Awaited<ReturnType<typeof getLeaderboard>>;

export const Route = createFileRoute("/category/$slug")({
  loader: ({ context }) => context.queryClient.ensureQueryData(libraryOptions),
  head: ({ loaderData, params }) =>
    pageHead(
      params.slug === "videos"
        ? "شاهد الفيديو"
        : params.slug === "leaderboard"
          ? "المتصدرون — لوحة الشرف"
          : loaderData?.categories.find((c) => c.slug === params.slug)?.name ?? "المكتبة الإسلامية",
      "تصفّح محتوى كلية التربية النوعية وابحث في الموضوعات والمرئيات ولوحة الشرف.",
    ),
  component: Category,
});

function Category() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(libraryOptions);
  const [q, setQ] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [page, setPage] = useState(1);
  const [leaders, setLeaders] = useState<LeaderboardPage | null>(null);
  const [leaderError, setLeaderError] = useState("");
  const loadLeaders = useServerFn(getLeaderboard);
  const isAdmin = useIsAdmin();
  const videoPage = slug === "videos";
  const leaderboardPage = slug === "leaderboard";
  const category = data.categories.find((c) => c.slug === slug);
  useEffect(() => {
    if (!leaderboardPage) return;
    let active = true;
    void loadLeaders({ data: page })
      .then((result) => {
        if (active) {
          setLeaders(result);
          setLeaderError("");
        }
      })
      .catch(() => {
        if (active) setLeaderError("تعذّر تحميل لوحة الشرف. حاول تحديث الصفحة.");
      });
    return () => { active = false; };
  }, [leaderboardPage, page, loadLeaders]);

  const sourcePosts = videoPage
    ? data.posts.filter((post) => post.kind === "video" && Boolean(post.video_url))
    : data.posts.filter((post) => post.category_slug === slug);
  const posts = sourcePosts.filter((post) => {
    const matchesCategory = !filterCategory || post.category_slug === filterCategory;
    const searchable = normalizeArabic([post.title, post.description, post.body, post.source].join(" "));
    return matchesCategory && searchable.includes(normalizeArabic(q));
  });

  if (leaderboardPage) {
    return (
      <main className="container page-main">
        <PageTitle title="🏆 لوحة الشرف" description="أبطال المعرفة الإسلامية — نتعلم ونتنافس في الخير." />
        <section className="leaderboard-panel">
          <div className="leaderboard-heading">
            <Trophy className="size-9" />
            <div>
              <h2>المتصدرون</h2>
              <p>أفضل المتسابقين حسب مجموع النقاط ثم دقة الإجابات وعدد المسابقات المكتملة</p>
            </div>
          </div>
          {leaderError && <p role="alert" className="form-error">{leaderError}</p>}
          {!leaders && !leaderError && <Empty>جارٍ تحميل لوحة الشرف...</Empty>}
          {leaders && (
            <>
              <p className="mb-4 text-sm text-muted-foreground">
                عدد المشاركين: {leaders.totalParticipants}
              </p>
              {leaders.entries.length >= 3 && (
                <div className="leaderboard-podium">
                  {leaders.entries.slice(0, 3).map((entry, i) => (
                    <article key={entry.rank} className={`podium-card podium-${entry.rank}`}>
                      <span className="podium-medal">{["🥇", "🥈", "🥉"][i]}</span>
                      <strong className="podium-rank">المركز {entry.rank}</strong>
                      <h3>{entry.displayName}</h3>
                      <b>{entry.points} نقطة</b>
                      <small>{entry.level}</small>
                    </article>
                  ))}
                </div>
              )}
              <div className="leaderboard-table-wrap">
                <div className="leaderboard-row leaderboard-head">
                  <span>الترتيب</span><span>المتسابق</span><span>النقاط</span><span>المستوى</span><span>المسابقات</span><span>الصحيح</span>
                </div>
                {leaders.entries.map((entry) => (
                  <div className="leaderboard-row" key={entry.rank}>
                    <strong>{entry.rank <= 3 ? ["🥇", "🥈", "🥉"][entry.rank - 1] : entry.rank}</strong>
                    <span className="font-semibold">{entry.displayName}</span>
                    <strong>{entry.points}</strong>
                    <span>{entry.level}</span>
                    <span>{entry.completed}</span>
                    <span>{entry.correct} ({entry.accuracy}%)</span>
                  </div>
                ))}
              </div>
              {leaders.entries.length === 0 && <Empty>لا توجد نتائج مسجلة بعد. شارك في مسابقة لتظهر هنا.</Empty>}
              <div className="leaderboard-pagination">
                <Button variant="outline" disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>
                  <ChevronRight /> السابق
                </Button>
                <span>صفحة {leaders.page} من {leaders.totalPages}</span>
                <Button variant="outline" disabled={page >= leaders.totalPages} onClick={() => setPage((n) => n + 1)}>
                  التالي <ChevronLeft />
                </Button>
              </div>
            </>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className="container page-main">
      <PageTitle
        title={videoPage ? "شاهد الفيديو" : category?.name ?? "القسم غير موجود"}
        titleAction={
          !videoPage && category ? (
            <VideoTitleButton videos={videosForSection(category, data.posts)} label={category.name} />
          ) : undefined
        }
        description={
          videoPage
            ? "مكتبة مرئية للدروس والموضوعات الإسلامية، شاهد ما ينفعك وتصفّح حسب الموضوع."
            : category?.description ?? ""
        }
      />
      {videoPage && isAdmin && (
        <div className="admin-video-actions">
          <Button asChild className="admin-add-video-button">
            <Link to="/admin/videos" search={{ new: true }}>➕ إضافة فيديو جديد</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/admin/videos" search={{ new: false }}><Settings /> إدارة مكتبة الفيديوهات</Link>
          </Button>
        </div>
      )}
      {slug === "quizzes" ? (
        <a className="text-link" href="/quizzes">تصفّح المسابقات</a>
      ) : (
        <>
          <div className="filter-bar">
            <Search className="size-5" />
            <input
              aria-label={videoPage ? "البحث عن فيديو" : "البحث في القسم"}
              placeholder={videoPage ? "ابحث عن فيديو أو موضوع..." : "ابحث في هذا القسم..."}
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
            {videoPage && (
              <select
                aria-label="تصنيف الفيديوهات"
                value={filterCategory}
                onChange={(event) => setFilterCategory(event.target.value)}
              >
                <option value="">كل الموضوعات</option>
                {data.categories.filter((item) => item.slug !== "videos" && item.slug !== "quizzes").map((item) => (
                  <option key={item.slug} value={item.slug}>{item.name}</option>
                ))}
              </select>
            )}
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            {posts.length} {videoPage ? "فيديو منشور" : "موضوع"}
          </p>
          {posts.length ? (
            <div className="posts-grid">
              {posts.map((post) => <PostCard key={post.id} post={post} />)}
            </div>
          ) : (
            <Empty>{q || filterCategory ? "لا توجد نتائج مطابقة." : videoPage ? "لا توجد فيديوهات منشورة حتى الآن." : "لم تُنشر موضوعات في هذا القسم بعد."}</Empty>
          )}
        </>
      )}
    </main>
  );
}
