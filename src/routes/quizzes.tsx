import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Trophy, ArrowLeft } from "lucide-react";
import { libraryOptions, pageHead } from "@/lib/library";
import { PageTitle, Empty } from "@/components/library-ui";
export const Route = createFileRoute("/quizzes")({
  loader: ({ context }) => context.queryClient.ensureQueryData(libraryOptions),
  head: () =>
    pageHead(
      "المسابقات الدينية",
      "اختبر معرفتك بالقرآن والسنة مع مسابقات موثّقة ومتعددة المستويات.",
    ),
  component: Quizzes,
});
function Quizzes() {
  const { data } = useSuspenseQuery(libraryOptions);
  const [level, setLevel] = useState("");
  const [cat, setCat] = useState("");
  const rows = data.quizzes.filter(
    (q) => (!level || q.level === level) && (!cat || q.category_slug === cat),
  );
  return (
    <main className="container page-main">
      <PageTitle title="المسابقات الدينية" description="تعلّم مع كل سؤال، وارتقِ بمعرفتك" />
      <div className="toolbar">
        <select
          aria-label="مستوى المسابقة"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option value="">جميع المستويات</option>
          <option value="easy">سهل</option>
          <option value="medium">متوسط</option>
          <option value="hard">صعب</option>
        </select>
        <select aria-label="تصنيف المسابقة" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">جميع التصنيفات</option>
          {data.categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="quizzes-grid">
        {rows.map((q) => (
          <Link key={q.id} to="/quiz/$id" params={{ id: q.id }} className="quiz-card">
            <Trophy />
            <span className="chip">
              {q.level === "easy" ? "سهل" : q.level === "medium" ? "متوسط" : "صعب"}
            </span>
            <h3>{q.title}</h3>
            <p>{q.description}</p>
            <span className="text-link">
              ابدأ المسابقة
              <ArrowLeft />
            </span>
          </Link>
        ))}
      </div>
      {!rows.length && <Empty>لا توجد مسابقات مطابقة.</Empty>}
    </main>
  );
}
