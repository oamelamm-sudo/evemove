import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQuery } from "@tanstack/react-query";
import { searchQuran } from '@/lib/library.functions';
import { libraryOptions, pageHead, normalizeArabic } from "@/lib/library";
import { PageTitle, PostCard, Empty } from "@/components/library-ui";
export const Route = createFileRoute("/search")({
  validateSearch: (s: Record<string, unknown>) => ({
    q: typeof s["q"] === "string" ? s["q"] : "",
    category: typeof s["category"] === "string" ? s["category"] : "",
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(libraryOptions),
  head: () =>
    pageHead("البحث في المكتبة", "ابحث عن الموضوعات والأحاديث والأدعية والأسئلة والفيديوهات."),
  component: SearchPage,
});
function SearchPage() {
  const { data } = useSuspenseQuery(libraryOptions);
  const { q, category } = Route.useSearch();
  const navigate = useNavigate();
  const verses = useQuery({queryKey:['quran-search',q],queryFn:()=>searchQuran({data:q}),enabled:q.trim().length>=2&&(!category||category==='quran'),staleTime:60000});
  const posts = data.posts.filter(
    (p) =>
      (!category || p.category_slug === category) &&
      normalizeArabic(p.title + " " + p.description + " " + p.body).includes(normalizeArabic(q)),
  );
  return (
    <main className="container page-main">
      <PageTitle title="البحث في المكتبة" />
      <div className="filter-bar">
        <input
          aria-label="كلمة البحث"
          value={q}
          placeholder="ماذا تريد أن تتعلّم؟"
          onChange={(e) =>
            void navigate({ to: "/search", search: { q: e.target.value, category }, replace: true })
          }
        />
        <select
          aria-label="تصفية القسم"
          value={category}
          onChange={(e) =>
            void navigate({ to: "/search", search: { q, category: e.target.value }, replace: true })
          }
        >
          <option value="">كل الأقسام</option>
          {data.categories.map((c) => (
            <option value={c.slug} key={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      {verses.data && verses.data.length > 0 && <section className="mb-8"><h2 className="text-xl mb-4">من القرآن الكريم</h2>{verses.data.map(v=><Link key={`${v.surah_id}-${v.verse_id}`} to="/quran" search={{surah:v.surah_id,verse:v.verse_id}} className="block source-box mb-3"><strong>سورة {v.surah_name} — الآية {v.verse_id}</strong><p className="font-reading text-xl">{v.verse_text}</p></Link>)}</section>}
      {verses.isError&&<p className="form-error">تعذّر البحث في القرآن الآن.</p>}
      {posts.length ? (
        <div className="posts-grid">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} />
          ))}
        </div>
      ) : !verses.data?.length && !verses.isFetching ? (
        <Empty>لا توجد نتائج مطابقة؛ جرّب كلمات أخرى.</Empty>
      ) : null}
    </main>
  );
}
