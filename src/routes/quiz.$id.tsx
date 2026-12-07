import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, XCircle, Trophy, ArrowRight, Sparkles } from "lucide-react";
import {
  getQuizInfo,
  startQuiz,
  checkQuizAnswer,
  saveAttempt,
} from "@/lib/library.functions";
import { pageHead } from "@/lib/library";
import { PageTitle, Empty } from "@/components/library-ui";
import { Button } from "@/components/ui/button";

type Question = {
  id: string;
  prompt: string;
  options: string[];
  source: string;
};
type Feedback = {
  isCorrect: boolean;
  correctAnswer: string;
  explanation: string;
};

export const Route = createFileRoute("/quiz/$id")({
  loader: ({ params }) => getQuizInfo({ data: params.id }),
  head: () => pageHead("اختبر معرفتك", "مسابقة تفاعلية من 10 أو 20 أو 30 سؤالاً مع تصحيح فوري."),
  component: Quiz,
});

function participantIdentity() {
  try {
    const key = "e3raf-deen-participant";
    let id = localStorage.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

function Quiz() {
  const { id } = Route.useParams();
  const { quiz, questionCount } = Route.useLoaderData();
  const startRequest = useServerFn(startQuiz);
  const checkAnswer = useServerFn(checkQuizAnswer);
  const saveResult = useServerFn(saveAttempt);
  const [count, setCount] = useState<10 | 20 | 30>(10);
  const [name, setName] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [sessionToken, setSessionToken] = useState("");
  const [answers, setAnswers] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<Record<number, Feedback>>({});
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [result, setResult] = useState<{ score: number; total: number; pointsEarned: number } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const current = questions[index];
  const selected = answers[index];
  const completed = answers.filter((answer) => answer !== undefined).length;
  const localScore = questions.reduce(
    (total, _question, questionIndex) => total + (feedback[questionIndex]?.isCorrect ? 1 : 0),
    0,
  );
  const percentage = result ? Math.round((result.score / result.total) * 100) : 0;

  async function beginQuiz() {
    setBusy(true);
    setMessage("");
    try {
      const identity = participantIdentity();
      const response = await startRequest({
        data: { quizId: id, count, participantId: identity, name: name.trim() },
      });
      if (!response.questions.length) {
        setMessage(`هذه المسابقة تضم ${response.totalAvailable} سؤالاً صالحاً فقط. أضف المزيد من الأسئلة أو اختر مسابقة أخرى.`);
        return;
      }
      setQuestions(response.questions as Question[]);
      setSessionToken(response.sessionToken);
      setAnswers([]);
      setFeedback({});
      setIndex(0);
      setFinished(false);
      setResult(null);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "تعذّر بدء المسابقة. يرجى المحاولة مرة أخرى.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function chooseAnswer(optionIndex: number) {
    if (!current || selected !== undefined || busy) return;
    setBusy(true);
    try {
      const checked = await checkAnswer({
        data: {
          sessionToken,
          questionId: current.id,
          selectedIndex: optionIndex,
        },
      });
      setAnswers((previous) => {
        const next = [...previous];
        next[index] = optionIndex;
        return next;
      });
      setFeedback((previous) => ({ ...previous, [index]: checked }));
    } catch {
      setMessage("تعذّر التحقق من الإجابة. أعد تحميل المسابقة.");
    } finally {
      setBusy(false);
    }
  }

  async function finishQuiz() {
    setBusy(true);
    try {
      const saved = await saveResult({
        data: {
          sessionToken,
        },
      });
      setResult(saved);
      setFinished(true);
      setMessage("تم حفظ نتيجتك في لوحة الشرف.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "اكتملت الأسئلة، لكن تعذّر حفظ النتيجة. حاول مرة أخرى.",
      );
      // Keep the final question visible so the participant can retry saving.
    } finally {
      setBusy(false);
    }
  }

  if (!quiz) return <Empty>المسابقة غير موجودة.</Empty>;

  return (
    <main className="container page-main">
      <PageTitle
        title={quiz.title}
        description={quiz.description || "اختر عدد الأسئلة وابدأ رحلتك في المعرفة."}
      />
      <div className="form-panel max-w-3xl mx-auto">
        {!questions.length ? (
          <>
            <div className="mb-5 text-center">
              <Trophy className="mx-auto size-10 text-primary" />
              <h2 className="mt-3 text-2xl font-bold">استعد للتحدي</h2>
              <p className="mt-2 text-muted-foreground">
                اختر عدد الأسئلة واكتب اسماً مستعاراً يظهر في لوحة الشرف.
              </p>
            </div>
            <div className="field">
              <label htmlFor="player-name">اسم المتسابق</label>
              <input
                id="player-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
                maxLength={40}
                placeholder="اكتب اسماً مستعاراً"
              />
            </div>
            <h3 className="mb-3 font-bold">عدد الأسئلة</h3>
            <div className="grid grid-cols-3 gap-3">
              {([10, 20, 30] as const).map((number) => (
                <button
                  key={number}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setCount(number);
                    setMessage("");
                  }}
                  className={`rounded-xl border p-4 text-center transition ${count === number ? "border-primary bg-primary/10 text-primary" : "bg-card"} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <strong className="block text-2xl">{number}</strong>
                  <span className="text-sm">سؤالاً</span>
                  {questionCount < number && (
                    <span className="mt-1 block text-xs">المتاح {questionCount}</span>
                  )}
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              عدد الأسئلة المتاحة في هذه المسابقة: {questionCount}
            </p>
            <Button
              className="mt-5 w-full"
              disabled={busy || name.trim().length < 2}
              onClick={() => void beginQuiz()}
            >
              {busy ? "جارٍ تجهيز الأسئلة..." : "ابدأ الآن"}
            </Button>
          </>
        ) : finished ? (
          <div className="text-center">
            <Trophy className="mx-auto size-12 text-primary" />
            <h2 className="mt-3 text-2xl font-bold">
              {result && percentage >= 70 ? "تهانينا! أداء رائع" : "أحسنت المحاولة، استمر في التعلم"}
            </h2>
            {result ? (
              <>
                <div className="score my-5">{result.score} / {result.total}</div>
                <p className="mb-2 text-lg font-bold">{percentage}% إجابات صحيحة</p>
                <div className="my-4 grid grid-cols-2 gap-3">
                  <div className="rounded-lg border p-3">
                    <strong className="block text-xl text-primary">{result.score}</strong>
                    <span className="text-sm text-muted-foreground">إجابة صحيحة</span>
                  </div>
                  <div className="rounded-lg border p-3">
                    <strong className="block text-xl">{result.total - result.score}</strong>
                    <span className="text-sm text-muted-foreground">إجابة خاطئة</span>
                  </div>
                </div>
                <p className="mb-6 text-muted-foreground">
                  {percentage >= 70
                    ? "ما شاء الله، واصل طلب العلم وزيادة المعرفة."
                    : "كل محاولة تزيدك علماً. راجع الإجابات وحاول من جديد."}
                </p>
                <p className="mb-5 text-sm text-muted-foreground">
                  أُضيفت {result.pointsEarned} نقطة إلى رصيدك باسم {name}.
                </p>
              </>
            ) : (
              <p className="my-5 text-muted-foreground">درجتك المحسوبة داخل المسابقة: {localScore} من {questions.length}</p>
            )}
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={() => {
                setQuestions([]);
                setSessionToken("");
                setAnswers([]);
                setFeedback({});
                setResult(null);
                setFinished(false);
                setMessage("");
              }}>
                <Sparkles /> إعادة المسابقة
              </Button>
              <Button asChild variant="outline"><Link to="/quizzes">العودة للمسابقات</Link></Button>
              <Button asChild variant="outline"><Link to="/category/$slug" params={{ slug: "leaderboard" }}>لوحة الشرف</Link></Button>
            </div>
          </div>
        ) : current ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="eyebrow">السؤال {index + 1} من {questions.length}</span>
              <span className="text-sm text-muted-foreground">{completed} إجابة منجزة</span>
            </div>
            <div className="progress-track my-4">
              <span
                className="progress-step completed"
                style={{ width: `${((index + (selected !== undefined ? 1 : 0)) / questions.length) * 100}%` }}
              />
            </div>
            <h2 className="quiz-question my-6">{current.prompt}</h2>
            <div className="grid gap-3">
              {current.options.map((option, optionIndex) => {
                const checked = feedback[index];
                const isCorrect = checked && option === checked.correctAnswer;
                const isWrongChoice = selected === optionIndex && checked && !checked.isCorrect;
                return (
                  <Button
                    key={optionIndex}
                    variant="outline"
                    disabled={selected !== undefined || busy}
                    className={`answer-option justify-start text-right ${isCorrect ? "correct" : isWrongChoice ? "incorrect" : ""}`}
                    onClick={() => void chooseAnswer(optionIndex)}
                  >
                    <span className="ml-2">{["أ", "ب", "ج", "د"][optionIndex]}.</span>
                    {option}
                    {isCorrect && <CheckCircle2 className="mr-auto" />}
                    {isWrongChoice && <XCircle className="mr-auto" />}
                  </Button>
                );
              })}
            </div>
            {feedback[index] && (
              <div className={`mt-5 rounded-lg p-4 ${feedback[index].isCorrect ? "form-success" : "form-error"}`}>
                <strong>{feedback[index].isCorrect ? "إجابة صحيحة، بارك الله فيك!" : "إجابة غير صحيحة"}</strong>
                <p className="mt-2">الإجابة الصحيحة: {feedback[index].correctAnswer}</p>
                <p className="mt-1 text-sm">التوضيح / المصدر: {feedback[index].explanation || current.source}</p>
              </div>
            )}
            {selected !== undefined && (
              <Button
                className="mt-5 w-full"
                disabled={busy}
                onClick={() => {
                  if (index + 1 < questions.length) setIndex((value) => value + 1);
                  else void finishQuiz();
                }}
              >
                {index + 1 === questions.length ? "إنهاء وعرض النتيجة" : "السؤال التالي"}
                <ArrowRight />
              </Button>
            )}
          </>
        ) : null}
        {message && <p className="form-success mt-4" role="status">{message}</p>}
      </div>
    </main>
  );
}
