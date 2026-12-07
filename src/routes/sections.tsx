import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { libraryOptions, pageHead } from "@/lib/library";
import { PageTitle, CategoryCard } from "@/components/library-ui";
export const Route = createFileRoute("/sections")({
  loader: ({ context }) => context.queryClient.ensureQueryData(libraryOptions),
  head: () =>
    pageHead("أقسام الموقع", "أبواب المعرفة الإسلامية من القرآن والسنة إلى الفقه والمسابقات."),
  component: Sections,
});
function Sections() {
  const { data } = useSuspenseQuery(libraryOptions);
  return (
    <main className="container page-main">
      <PageTitle title="أبواب المعرفة" description="رحلتك مع العلم تبدأ من هنا" />
      <div className="categories-grid">
        {data.categories.map((c) => (
          <CategoryCard key={c.slug} category={c} />
        ))}
      </div>
    </main>
  );
}
