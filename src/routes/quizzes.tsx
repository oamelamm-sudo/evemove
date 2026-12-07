import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Trophy, ArrowLeft } from "lucide-react";
import { libraryOptions, pageHead } from "@/lib/library";
import { PageTitle, Empty } from "@/components/library-ui";
import { PlayVideo } from "@/components/video-player";
import { quizAnchor, videosForAnchor } from "@/lib/video-library";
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
          <QuizCard key={q.id} quiz={q} hasVideo={videosForAnchor(quizAnchor(q.id), data.posts).length > 0} />
        ))}
      </div>
      {!rows.length && <Empty>لا توجد مسابقات مطابقة.</Empty>}
    </main>
  );
}

type QuizRow = { id: string; title: string; description: string; level: string };
const levelText = (level: string) => (level === "easy" ? "سهل" : level === "medium" ? "متوسط" : "صعب");

/** Same card as before; when a video is linked to the quiz, the card keeps one link and adds ▶ Play Video. */
function QuizCard({ quiz, hasVideo }: { quiz: QuizRow; hasVideo: boolean }) {
  if (!hasVideo) {
    return (
      <Link to="/quiz/$id" params={{ id: quiz.id }} className="quiz-card">
        <Trophy />
        <span className="chip">{levelText(quiz.level)}</span>
        <h3>{quiz.title}</h3>
        <p>{quiz.description}</p>
        <span className="text-link">
          ابدأ المسابقة
          <ArrowLeft />
        </span>
      </Link>
    );
  }
  return (
    <div className="quiz-card quiz-card-video">
      <Trophy />
      <span className="chip">{levelText(quiz.level)}</span>
      <div className="title-with-video">
        <h3>
          <Link to="/quiz/$id" params={{ id: quiz.id }} className="stretched-link">{quiz.title}</Link>
        </h3>
        <PlayVideo anchor={quizAnchor(quiz.id)} label={quiz.title} />
      </div>
      <p>{quiz.description}</p>
      <span className="text-link">
        ابدأ المسابقة
        <ArrowLeft />
      </span>
    </div>
  );
}
