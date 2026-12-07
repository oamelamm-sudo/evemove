import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Trophy, ArrowLeft, Sparkles, Flag, Award, XCircle, CheckCircle2 } from "lucide-react";
import { getQuizInfo, startQuiz, checkQuizAnswer, saveAttempt } from "@/lib/library.functions";
import { PASS_PERCENTAGE, QUIZ_LENGTHS, hasPassed, pageHead, questionCountChoices } from "@/lib/library";
import { QUIZ_LEVELS } from "@/lib/quran-question-bank";
import { PageTitle, Empty } from "@/components/library-ui";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/lib/use-account";

type Question = {
  id: string;
  prompt: string;
  options: string[];
};
type ReviewItem = {
  prompt: string;
  options: string[];
  chosenIndex: number;
  correctIndex: number;
  explanation: string;
  reference: string;
};
type Result = { score: number; total: number; pointsEarned: number; review: ReviewItem[] };

export const Route = createFileRoute("/quiz/$id")({
  loader: ({ params }) => getQuizInfo({ data: params.id }),
  head: () => pageHead("اختبر معرفتك", "مسابقة تفاعلية بأسئلة عشوائية ونتيجة نهائية."),
  component: Quiz,
});

function participantIdentity(userId?: string) {
  // A signed-in student's results are linked to their own account («حسابي»).
  if (userId) return userId;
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

function questionsLabel(number: number) {
  if (number === 1) return "سؤال واحد";
  if (number === 2) return "سؤالان";
  if (number >= 3 && number <= 10) return `${number} أسئلة`;
  return `${number} سؤالاً`;
}

function Quiz() {
  const { id } = Route.useParams();
  const { quiz, questionCount, levelCounts } = Route.useLoaderData();
  const startRequest = useServerFn(startQuiz);
  const recordAnswer = useServerFn(checkQuizAnswer);
  const saveResult = useServerFn(saveAttempt);
  const { user } = useAccount();

  const [level, setLevel] = useState(0);
  const available =
    level === 0 ? questionCount : levelCounts[String(level) as "1" | "2" | "3" | "4"];
  const countChoices = questionCountChoices(available);
  const [count, setCount] = useState<number>(0);
  const chosenCount = countChoices.includes(count) ? count : (countChoices[0] ?? 0);
  const [name, setName] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [sessionToken, setSessionToken] = useState("");
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [lastChoice, setLastChoice] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const fullName = user?.user_metadata?.["full_name"];
    if (typeof fullName === "string" && fullName.trim()) setName((value) => value || fullName.trim().slice(0, 40));
  }, [user?.id]);

  const current = questions[index];
  const onLastQuestion = questions.length > 0 && index === questions.length - 1;
  const allAnswered = questions.length > 0 && answered === questions.length;

  function resetToSetup() {
    setQuestions([]);
    setSessionToken("");
    setIndex(0);
    setAnswered(0);
    setLastChoice(null);
    setResult(null);
    setMessage("");
  }

  async function beginQuiz() {
    setBusy(true);
    setMessage("");
    try {
      const response = await startRequest({
        data: { quizId: id, count: chosenCount, level, participantId: participantIdentity(user?.id), name: name.trim() },
      });
      if (!response.questions.length) {
        setMessage(
          response.totalAvailable === 0
            ? "لا توجد أسئلة في هذا المستوى حتى الآن."
            : `هذا المستوى يضم ${questionsLabel(response.totalAvailable)} فقط. اختر عدداً أقل.`,
        );
        return;
      }
      setQuestions(response.questions as Question[]);
      setSessionToken(response.sessionToken);
      setIndex(0);
      setAnswered(0);
      setLastChoice(null);
      setResult(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذّر بدء المسابقة. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  async function chooseAnswer(optionIndex: number) {
    if (!current || busy || answered > index) return;
    setBusy(true);
    setMessage("");
    try {
      // The server only stores the choice; nothing about correctness is revealed until the end.
      await recordAnswer({ data: { sessionToken, questionId: current.id, selectedIndex: optionIndex } });
      setAnswered(index + 1);
      if (onLastQuestion) setLastChoice(optionIndex);
      else setIndex(index + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذّر حفظ الإجابة. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  async function finishQuiz() {
    setBusy(true);
    setMessage("");
    try {
      setResult(await saveResult({ data: { sessionToken } }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذّر حفظ النتيجة. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  if (!quiz) return <Empty>المسابقة غير موجودة.</Empty>;

  return (
    <main className="container page-main">
      <PageTitle title={quiz.title} description={quiz.description || "اختر عدد الأسئلة وابدأ رحلتك في المعرفة."} />
      <div className="form-panel quiz-panel max-w-3xl mx-auto">
        {result ? (
          <QuizResult
            result={result}
            name={name}
            onRestart={() => {
              resetToSetup();
              void beginQuiz();
            }}
            onSettings={resetToSetup}
          />
        ) : !questions.length ? (
          <>
            <div className="mb-5 text-center">
              <Trophy className="mx-auto size-10 text-primary" />
              <h2 className="mt-3 text-2xl font-bold">استعد للتحدي</h2>
              <p className="mt-2 text-muted-foreground">
                تُختار الأسئلة عشوائياً دون تكرار، وتظهر النتيجة ومراجعة الإجابات بشرحها بعد إنهاء المسابقة.
              </p>
            </div>
            <div className="field">
              <label htmlFor="player-name">اسم المتسابق (يظهر في لوحة المتصدرين)</label>
              <input
                id="player-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
                maxLength={40}
                placeholder="اكتب اسمك أو اسماً مستعاراً"
              />
            </div>

            <h3 className="quiz-setup-title">مستوى الصعوبة</h3>
            <div className="quiz-choice-grid quiz-levels">
              {[{ value: 0, label: "كل المستويات", hint: "أسئلة من الجميع" }, ...QUIZ_LEVELS].map((option) => {
                const total =
                  option.value === 0 ? questionCount : levelCounts[String(option.value) as "1" | "2" | "3" | "4"];
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={busy || total === 0}
                    aria-pressed={level === option.value}
                    onClick={() => {
                      setLevel(option.value);
                      setMessage("");
                    }}
                    className={level === option.value ? "quiz-choice is-active" : "quiz-choice"}
                  >
                    <strong>{option.label}</strong>
                    <span>{option.hint}</span>
                    <small>{total} سؤال</small>
                  </button>
                );
              })}
            </div>

            <h3 className="quiz-setup-title">عدد الأسئلة</h3>
            {countChoices.length ? (
              <div className="quiz-choice-grid quiz-counts">
                {countChoices.map((number) => (
                  <button
                    key={number}
                    type="button"
                    disabled={busy}
                    aria-pressed={chosenCount === number}
                    onClick={() => {
                      setCount(number);
                      setMessage("");
                    }}
                    className={chosenCount === number ? "quiz-choice is-active" : "quiz-choice"}
                  >
                    <strong>{number}</strong>
                    <span>{number === available && !(QUIZ_LENGTHS as readonly number[]).includes(number) ? "كل الأسئلة" : "سؤالاً"}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="form-error">لا توجد أسئلة في هذا المستوى حتى الآن.</p>
            )}

            <Button
              className="mt-6 w-full quiz-start"
              disabled={busy || name.trim().length < 2 || chosenCount < 1}
              onClick={() => void beginQuiz()}
            >
              {busy ? "جارٍ تجهيز الأسئلة..." : "ابدأ المسابقة"}
            </Button>
            {name.trim().length < 2 && (
              <p className="mt-2 text-center text-xs text-muted-foreground">اكتب اسمك (حرفان على الأقل) للبدء.</p>
            )}
          </>
        ) : current ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="eyebrow">السؤال {index + 1} من {questions.length}</span>
              <span className="text-sm text-muted-foreground">أجبت عن {answered} من {questions.length}</span>
            </div>
            <div className="progress-track my-4" aria-hidden="true">
              <span className="progress-step completed" style={{ width: `${(answered / questions.length) * 100}%` }} />
            </div>
            <h2 className="quiz-question my-6">{current.prompt}</h2>
            <div className="grid gap-3">
              {current.options.map((option, optionIndex) => {
                const locked = answered > index;
                return (
                  <Button
                    key={`${current.id}-${optionIndex}`}
                    variant="outline"
                    disabled={busy || locked}
                    className={`answer-option justify-start text-right ${locked && lastChoice === optionIndex ? "is-chosen" : ""}`}
                    onClick={() => void chooseAnswer(optionIndex)}
                  >
                    <span className="ml-2">{["أ", "ب", "ج", "د"][optionIndex]}.</span>
                    {option}
                  </Button>
                );
              })}
            </div>
            {onLastQuestion && allAnswered ? (
              <Button className="mt-6 w-full quiz-start" disabled={busy} onClick={() => void finishQuiz()}>
                <Flag /> {busy ? "جارٍ احتساب النتيجة..." : "إنهاء المسابقة وعرض النتيجة"}
              </Button>
            ) : (
              <p className="mt-5 text-center text-sm text-muted-foreground">
                اختر إجابة للانتقال تلقائياً إلى السؤال التالي.
              </p>
            )}
          </>
        ) : null}
        {message && <p className="form-error mt-4" role="status">{message}</p>}
      </div>
    </main>
  );
}

function QuizResult({
  result,
  name,
  onRestart,
  onSettings,
}: {
  result: Result;
  name: string;
  onRestart: () => void;
  onSettings: () => void;
}) {
  const [showReview, setShowReview] = useState(false);
  const passed = hasPassed(result.score, result.total);
  const percentage = result.total ? Math.round((result.score / result.total) * 100) : 0;
  return (
    <div className="quiz-result text-center">
      <div className={passed ? "quiz-verdict is-pass" : "quiz-verdict is-fail"}>
        {passed ? <Award aria-hidden="true" /> : <XCircle aria-hidden="true" />}
        <strong>{passed ? "فائز" : "راسب"}</strong>
        <span>{percentage}% — {passed ? "أحسنت، بارك الله فيك!" : `تحتاج ${PASS_PERCENTAGE}% للفوز، حاول مرة أخرى.`}</span>
      </div>
      <div className="quiz-result-grid">
        <div><strong>{result.score}</strong><span>إجابات صحيحة</span></div>
        <div><strong>{result.total - result.score}</strong><span>إجابات خاطئة</span></div>
        <div><strong>{result.pointsEarned}</strong><span>مجموع النقاط</span></div>
        <div><strong>{result.total} / {result.total}</strong><span>الأسئلة المكتملة</span></div>
      </div>
      <p className="mb-5 text-sm text-muted-foreground">
        سُجّلت النتيجة في لوحة المتصدرين باسم «{name.trim()}».
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={onRestart}><Sparkles /> إعادة المسابقة</Button>
        <Button variant="outline" onClick={() => setShowReview((value) => !value)} aria-expanded={showReview}>
          {showReview ? "إخفاء مراجعة الإجابات" : "مراجعة الإجابات والشرح"}
        </Button>
        <Button variant="outline" onClick={onSettings}>تغيير المستوى أو العدد</Button>
        <Button asChild variant="outline"><Link to="/category/$slug" params={{ slug: "leaderboard" }}>لوحة المتصدرين</Link></Button>
        <Button asChild variant="ghost"><Link to="/quizzes">كل المسابقات <ArrowLeft /></Link></Button>
      </div>
      {showReview && (
        <ol className="quiz-review">
          {result.review.map((item, index) => {
            const right = item.chosenIndex === item.correctIndex;
            return (
              <li key={index} className={right ? "is-right" : "is-wrong"}>
                <div className="quiz-review-head">
                  {right ? <CheckCircle2 aria-hidden="true" /> : <XCircle aria-hidden="true" />}
                  <strong>{index + 1}. {item.prompt}</strong>
                </div>
                {!right && (
                  <p>إجابتك: <span className="quiz-review-wrong">{item.options[item.chosenIndex] ?? "—"}</span></p>
                )}
                <p>الإجابة الصحيحة: <span className="quiz-review-right">{item.options[item.correctIndex]}</span></p>
                {item.explanation && <p className="quiz-review-explain">{item.explanation}</p>}
                {item.reference && <small>المصدر: {item.reference}</small>}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
