import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Search, Trash2 } from "lucide-react";
import {
  deleteAdminQuestion,
  getAdminQuestionBank,
  importFullQuestionBank,
  saveAdminQuestion,
} from "@/lib/library.functions";
import { normalizeArabic, pageHead } from "@/lib/library";
import { QUIZ_LEVELS } from "@/lib/quran-question-bank";
import { QUESTION_SECTIONS, sectionLabel, type QuestionSection } from "@/lib/question-meta";
import { useAdminGuard } from "@/lib/use-admin-guard";
import { Empty } from "@/components/library-ui";
import { AdminSessionBar } from "@/components/admin-session-bar";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/questions")({
  head: () => {
    const page = pageHead("إدارة بنك الأسئلة", "بنك أسئلة المسابقات — للمسؤول فقط.");
    return { ...page, meta: [...page.meta, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: AdminQuestions,
});

type Bank = Awaited<ReturnType<typeof getAdminQuestionBank>>;
type BankQuestion = Bank["questions"][number];
type Draft = {
  id?: string;
  quizId: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  level: number;
  section: QuestionSection;
  explanation: string;
  reference: string;
};

const PAGE_SIZE = 40;
const LETTERS = ["أ", "ب", "ج", "د"];
const levelLabel = (level: number) => QUIZ_LEVELS.find((item) => item.value === level)?.label ?? "بدون مستوى";

function emptyDraft(quizId: string): Draft {
  return {
    quizId,
    prompt: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    level: 1,
    section: "quran",
    explanation: "",
    reference: "",
  };
}

function AdminQuestions() {
  const allowed = useAdminGuard();
  if (!allowed) return <Empty>جارٍ التحقق من صلاحية الوصول...</Empty>;
  return (
    <main className="container page-main">
      <AdminSessionBar />
      <QuestionBankManager />
    </main>
  );
}

function QuestionBankManager() {
  const loadBank = useServerFn(getAdminQuestionBank);
  const saveQuestion = useServerFn(saveAdminQuestion);
  const removeQuestion = useServerFn(deleteAdminQuestion);
  const importBank = useServerFn(importFullQuestionBank);
  const client = useQueryClient();

  const [bank, setBank] = useState<Bank | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [quizFilter, setQuizFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [sectionFilter, setSectionFilter] = useState("");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [draft, setDraft] = useState<Draft | null>(null);

  const reload = useCallback(async () => {
    try {
      setBank(await loadBank({ data: {} }));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذّر تحميل بنك الأسئلة.");
    }
  }, [loadBank]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const quizTitle = useMemo(() => {
    const titles = new Map((bank?.quizzes ?? []).map((quiz) => [quiz.id, quiz.title]));
    return (id: string) => titles.get(id) ?? "—";
  }, [bank]);

  const filtered = useMemo(() => {
    const term = normalizeArabic(search);
    return (bank?.questions ?? []).filter((question) => {
      if (quizFilter && question.quizId !== quizFilter) return false;
      if (levelFilter && String(question.level ?? 0) !== levelFilter) return false;
      if (sectionFilter && (question.section || "none") !== sectionFilter) return false;
      if (!term) return true;
      return normalizeArabic(
        [question.prompt, ...question.options, question.reference, question.explanation].join(" "),
      ).includes(term);
    });
  }, [bank, search, quizFilter, levelFilter, sectionFilter]);

  useEffect(() => setShown(PAGE_SIZE), [search, quizFilter, levelFilter, sectionFilter]);

  if (error && !bank) return <p className="form-error">{error}</p>;
  if (!bank) return <Empty>جارٍ تحميل بنك الأسئلة...</Empty>;

  const questions = bank.questions;
  const levelCount = (level: number) => questions.filter((question) => question.level === level).length;
  const sectionCount = (section: string) => questions.filter((question) => question.section === section).length;
  const unclassified = questions.filter((question) => !question.level || !question.section).length;

  async function refreshEverywhere() {
    await reload();
    // Question counts on the quiz pages come straight from the database, so they update by themselves.
    await client.invalidateQueries({ queryKey: ["library"] });
  }

  async function submitDraft(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await saveQuestion({
        data: {
          ...(draft.id ? { id: draft.id } : {}),
          quizId: draft.quizId,
          prompt: draft.prompt,
          options: draft.options,
          correctIndex: draft.correctIndex,
          level: draft.level,
          section: draft.section,
          explanation: draft.explanation,
          reference: draft.reference,
        },
      });
      setMessage(result.created ? "تمت إضافة السؤال إلى بنك الأسئلة." : "تم حفظ تعديل السؤال.");
      setDraft(null);
      await refreshEverywhere();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "تعذّر حفظ السؤال.");
    } finally {
      setBusy(false);
    }
  }

  function editQuestion(question: BankQuestion) {
    setDraft({
      id: question.id,
      quizId: question.quizId,
      prompt: question.prompt,
      options: [0, 1, 2, 3].map((index) => question.options[index] ?? "") as Draft["options"],
      correctIndex: question.correctIndex,
      level: question.level || 1,
      section: question.section || "quran",
      explanation: question.explanation,
      reference: question.reference,
    });
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <section className="vlib qbank" aria-labelledby="qbank-title">
      <header className="vlib-header">
        <div>
          <span className="vlib-kicker">لوحة المسؤول · المسابقات</span>
          <h1 id="qbank-title">إدارة بنك الأسئلة</h1>
          <p>
            كل أسئلة المسابقات في قائمة واحدة: أضف وعدّل واحذف، وغيّر المستوى والقسم، واكتب الشرح والمصدر.
            أي تغيير يظهر فوراً في عدد الأسئلة داخل صفحات المسابقات.
          </p>
        </div>
        <Button
          className="vlib-add"
          disabled={busy || !bank.quizzes.length}
          onClick={() => {
            setDraft(emptyDraft(quizFilter || bank.quizzes[0]?.id || ""));
            setMessage("");
          }}
        >
          ➕ إضافة سؤال جديد
        </Button>
      </header>

      <div className="vlib-stats qbank-levels">
        <div><strong>{questions.length}</strong><span>إجمالي الأسئلة</span></div>
        {QUIZ_LEVELS.map((level) => (
          <div key={level.value}><strong>{levelCount(level.value)}</strong><span>مستوى {level.label}</span></div>
        ))}
      </div>
      <div className="qbank-sections" aria-label="عدد الأسئلة في كل قسم">
        {QUESTION_SECTIONS.map((section) => (
          <span key={section.value}>{section.label}: <strong>{sectionCount(section.value)}</strong></span>
        ))}
        {unclassified > 0 && <span className="is-warning">غير مصنّف: <strong>{unclassified}</strong></span>}
      </div>

      <div className="quiz-bank-panel">
        <div>
          <strong>تحميل بنك الأسئلة الكامل</strong>
          <p>
            يضيف أسئلة المصحف الشريف (من نص المصحف المحفوظ في الموقع) والأسئلة المراجَعة في الأحاديث
            الصحيحة والسيرة وقصص الأنبياء والعقيدة والفقه والأخلاق والصحابة، كلٌّ إلى مسابقته، ويصنّف
            الأسئلة القديمة غير المصنفة. لا يحذف أي سؤال ولا يكرر سؤالاً موجوداً، ويمكن تشغيله أكثر من مرة.
          </p>
        </div>
        <Button
          disabled={busy}
          onClick={async () => {
            if (!confirm("تحميل بنك الأسئلة الكامل إلى قاعدة البيانات؟")) return;
            setBusy(true);
            setMessage("");
            try {
              const result = await importBank({ data: {} });
              setMessage(
                `تمت إضافة ${result.added} سؤال، وتصنيف ${result.classified} سؤال قديم` +
                  (result.skipped ? `، وتخطّي ${result.skipped} موجود مسبقاً.` : "."),
              );
              await refreshEverywhere();
            } catch (reason) {
              setMessage(reason instanceof Error ? reason.message : "تعذّر تحميل بنك الأسئلة.");
            } finally {
              setBusy(false);
            }
          }}
        >
          📚 {busy ? "جارٍ التنفيذ..." : "تحميل بنك الأسئلة"}
        </Button>
      </div>

      {message && <p className="form-success vlib-message" role="status">{message}</p>}

      {draft && (
        <form className="vlib-form qbank-form" onSubmit={(event) => void submitDraft(event)}>
          <div className="vlib-form-head">
            <h2>{draft.id ? "تعديل السؤال" : "إضافة سؤال جديد"}</h2>
          </div>
          <div className="vlib-form-grid">
            <div className="field vlib-span">
              <label htmlFor="q-prompt">نص السؤال</label>
              <textarea
                id="q-prompt"
                rows={2}
                required
                minLength={5}
                maxLength={600}
                value={draft.prompt}
                onChange={(event) => setDraft({ ...draft, prompt: event.target.value })}
              />
            </div>
            {draft.options.map((option, index) => (
              <div className="field" key={index}>
                <label htmlFor={`q-option-${index}`}>
                  الاختيار {LETTERS[index]}
                  {draft.correctIndex === index && " ✔ (الإجابة الصحيحة)"}
                </label>
                <input
                  id={`q-option-${index}`}
                  required
                  maxLength={300}
                  value={option}
                  onChange={(event) => {
                    const options = [...draft.options] as Draft["options"];
                    options[index] = event.target.value;
                    setDraft({ ...draft, options });
                  }}
                />
              </div>
            ))}
            <div className="field">
              <label htmlFor="q-correct">الإجابة الصحيحة</label>
              <select
                id="q-correct"
                value={draft.correctIndex}
                onChange={(event) => setDraft({ ...draft, correctIndex: Number(event.target.value) })}
              >
                {LETTERS.map((letter, index) => (
                  <option key={letter} value={index}>الاختيار {letter}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="q-level">مستوى الصعوبة</label>
              <select
                id="q-level"
                value={draft.level}
                onChange={(event) => setDraft({ ...draft, level: Number(event.target.value) })}
              >
                {QUIZ_LEVELS.map((level) => (
                  <option key={level.value} value={level.value}>{level.label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="q-section">القسم</label>
              <select
                id="q-section"
                value={draft.section}
                onChange={(event) => setDraft({ ...draft, section: event.target.value as QuestionSection })}
              >
                {QUESTION_SECTIONS.map((section) => (
                  <option key={section.value} value={section.value}>{section.label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="q-quiz">المسابقة</label>
              <select
                id="q-quiz"
                value={draft.quizId}
                onChange={(event) => setDraft({ ...draft, quizId: event.target.value })}
              >
                {bank.quizzes.map((quiz) => (
                  <option key={quiz.id} value={quiz.id}>{quiz.title}</option>
                ))}
              </select>
            </div>
            <div className="field vlib-span">
              <label htmlFor="q-explanation">شرح الإجابة (يظهر في المراجعة بعد انتهاء المسابقة)</label>
              <textarea
                id="q-explanation"
                rows={2}
                maxLength={1500}
                value={draft.explanation}
                onChange={(event) => setDraft({ ...draft, explanation: event.target.value })}
              />
            </div>
            <div className="field vlib-span">
              <label htmlFor="q-reference">المصدر أو المرجع (مثال: رواه البخاري (13) ومسلم (45)، أو سورة البقرة، الآية 255)</label>
              <input
                id="q-reference"
                required
                minLength={3}
                maxLength={600}
                value={draft.reference}
                onChange={(event) => setDraft({ ...draft, reference: event.target.value })}
              />
            </div>
          </div>
          <div className="form-actions">
            <Button disabled={busy}>{busy ? "جارٍ الحفظ..." : draft.id ? "حفظ التعديل" : "إضافة السؤال"}</Button>
            <Button type="button" variant="outline" onClick={() => setDraft(null)}>إلغاء</Button>
          </div>
        </form>
      )}

      <div className="vlib-toolbar qbank-toolbar">
        <label className="vlib-search">
          <Search aria-hidden="true" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث في نص السؤال أو الاختيارات أو المصدر..."
            aria-label="البحث في الأسئلة"
          />
        </label>
        <select value={quizFilter} onChange={(event) => setQuizFilter(event.target.value)} aria-label="تصفية حسب المسابقة">
          <option value="">كل المسابقات</option>
          {bank.quizzes.map((quiz) => (
            <option key={quiz.id} value={quiz.id}>{quiz.title}</option>
          ))}
        </select>
        <select value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)} aria-label="تصفية حسب المستوى">
          <option value="">كل المستويات</option>
          {QUIZ_LEVELS.map((level) => (
            <option key={level.value} value={level.value}>{level.label}</option>
          ))}
          <option value="0">بدون مستوى</option>
        </select>
        <select value={sectionFilter} onChange={(event) => setSectionFilter(event.target.value)} aria-label="تصفية حسب القسم">
          <option value="">كل الأقسام</option>
          {QUESTION_SECTIONS.map((section) => (
            <option key={section.value} value={section.value}>{section.label}</option>
          ))}
          <option value="none">غير مصنّف</option>
        </select>
      </div>
      <p className="text-sm text-muted-foreground">النتائج: {filtered.length} سؤال</p>

      {filtered.length ? (
        <ol className="qbank-list">
          {filtered.slice(0, shown).map((question) => (
            <li key={question.id}>
              <div className="qbank-tags">
                <span className="qbank-level">{levelLabel(question.level ?? 0)}</span>
                <span>{sectionLabel(question.section)}</span>
                <span>{quizTitle(question.quizId)}</span>
              </div>
              <strong className="qbank-prompt">{question.prompt}</strong>
              <ul className="qbank-options">
                {question.options.map((option, index) => (
                  <li key={index} className={index === question.correctIndex ? "is-correct" : ""}>
                    {LETTERS[index]}. {option}
                    {index === question.correctIndex && " ✔"}
                  </li>
                ))}
              </ul>
              {question.explanation && <p className="qbank-explain">{question.explanation}</p>}
              {question.reference && <small>المصدر: {question.reference}</small>}
              <div className="qbank-actions">
                <Button variant="outline" size="sm" disabled={busy} onClick={() => editQuestion(question)}>
                  <Pencil /> تعديل
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="vlib-danger"
                  disabled={busy}
                  onClick={async () => {
                    if (!confirm(`حذف السؤال نهائياً؟\n«${question.prompt}»`)) return;
                    setBusy(true);
                    try {
                      await removeQuestion({ data: { id: question.id } });
                      setMessage("تم حذف السؤال.");
                      await refreshEverywhere();
                    } catch (reason) {
                      setMessage(reason instanceof Error ? reason.message : "تعذّر حذف السؤال.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Trash2 /> حذف
                </Button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <Empty>لا توجد أسئلة مطابقة.</Empty>
      )}
      {filtered.length > shown && (
        <Button variant="outline" className="mx-auto" onClick={() => setShown((value) => value + PAGE_SIZE)}>
          عرض المزيد ({filtered.length - shown} متبقية)
        </Button>
      )}
    </section>
  );
}
