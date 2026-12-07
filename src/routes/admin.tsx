import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trash2, Pencil, Plus, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/lib/use-account";
import { libraryOptions, pageHead, videoThumbnail } from "@/lib/library";
import { PageTitle, Empty } from "@/components/library-ui";
import { Button } from "@/components/ui/button";
import {
  getAdminStatus,
  getAdminQuizQuestions,
  getAdminAttempts,
  deleteAdminAttempt,
  updateAdminAttemptScore,
} from "@/lib/library.functions";
import type { Database } from "@/integrations/supabase/types";
type Post = Database["public"]["Tables"]["posts"]["Row"];
export const Route = createFileRoute("/admin")({
  loader: ({ context }) => context.queryClient.ensureQueryData(libraryOptions),
  head: () => pageHead("لوحة الإدارة", "إدارة المحتوى الموثق والمكتبة والمسابقات والرسائل."),
  component: Admin,
});
function Admin() {
  const { user, ready } = useAccount();
  const [admin, setAdmin] = useState(false);
  const [checked, setChecked] = useState(false);
  const [tab, setTab] = useState("posts");
  const [edit, setEdit] = useState<Post | null>(null);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState<Database["public"]["Tables"]["quiz_attempts"]["Row"][]>([]);
  const [attemptsPage, setAttemptsPage] = useState(1);
  const [attemptsTotalPages, setAttemptsTotalPages] = useState(1);
  const [attemptsTotal, setAttemptsTotal] = useState(0);
  const [pointsPerCorrect, setPointsPerCorrect] = useState("10");
  const checkAdmin = useServerFn(getAdminStatus);
  const loadAttempts = useServerFn(getAdminAttempts);
  const removeAttempt = useServerFn(deleteAdminAttempt);
  const changeAttemptScore = useServerFn(updateAdminAttemptScore);
  const [media, setMedia] = useState("");
  const [video, setVideo] = useState("");
  const { data } = useSuspenseQuery(libraryOptions);
  const client = useQueryClient();
  useEffect(() => {
    let active = true;
    if (user) {
      void checkAdmin({ data: {} })
        .then((allowed) => {
          if (active) setAdmin(allowed);
        })
        .catch(() => {
          if (active) setAdmin(false);
        })
        .finally(() => {
          if (active) setChecked(true);
        });
    } else if (ready) {
      setAdmin(false);
      setChecked(true);
    }
    return () => { active = false; };
  }, [user, ready, checkAdmin]);
  useEffect(() => {
    if (admin && tab === "results")
      void loadAttempts({ data: attemptsPage })
        .then((data) => {
          setAttempts(data.entries as Database["public"]["Tables"]["quiz_attempts"]["Row"][]);
          setAttemptsTotal(data.total);
          setAttemptsTotalPages(data.totalPages);
        })
        .catch(() => setMessage("تعذّر تحميل نتائج المسابقات."));
    if (admin && tab === "scoring")
      void supabase.from("site_settings").select("value")
        .eq("key", "quiz_points_per_correct").maybeSingle()
        .then(({ data, error }) => {
          if (error) setMessage("تعذّر تحميل إعداد النقاط.");
          else setPointsPerCorrect(data?.value ?? "10");
        });
  }, [admin, tab, loadAttempts, attemptsPage]);
  async function refresh() {
    await client.invalidateQueries({ queryKey: ["library"] });
  }
  async function upload(file: File, isVideo: boolean) {
    setBusy(true);
    let body: File | Blob = file;
    let ext = file.name.split(".").at(-1) ?? "bin";
    if (file.type.startsWith("image/") && file.type !== "image/svg+xml") {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1600 / bitmap.width);
      canvas.width = bitmap.width * scale;
      canvas.height = bitmap.height * scale;
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.82),
      );
      if (blob) {
        body = blob;
        ext = "webp";
      }
      bitmap.close();
    }
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("site-media").upload(path, body);
    if (error) setMessage("تعذّر رفع الملف. الحد الأقصى ٢٥٠ ميجابايت.");
    else {
      isVideo ? setVideo(path) : setMedia(path);
      setMessage("تم رفع الملف وحفظه.");
    }
    setBusy(false);
  }
  if (!ready || !checked) return <Empty>جارٍ التحقق من الحساب...</Empty>;
  if (!user)
    return (
      <Empty>
        لوحة الإدارة تتطلب تسجيل الدخول.
        <div className="mt-5">
          <Button asChild>
            <Link to="/login">تسجيل الدخول</Link>
          </Button>
        </div>
      </Empty>
    );
  if (!admin) return <Empty>هذا الحساب لا يملك صلاحية الإدارة.</Empty>;
  return (
    <main className="container page-main">
      <PageTitle title="لوحة الإدارة" description="محتوى موثّق، وإدارة من مكان واحد" />
      <div className="admin-layout">
        <aside className="admin-nav">
          {[
            ["posts", "الموضوعات والفيديوهات"],
            ["categories", "الأقسام"],
            ["quizzes", "المسابقات والأسئلة"],
            ["results", "نتائج المتسابقين"],
            ["scoring", "نظام النقاط"],
          ].map(([id, label]) => (
            <Button
              key={id}
              variant={tab === id ? "default" : "outline"}
              onClick={() => {
                if (id) setTab(id);
                setAdding(false);
                setEdit(null);
                setMessage("");
              }}
            >
              {label}
            </Button>
          ))}
        </aside>
        <section>
          {message && (
            <p role="status" className="form-success">
              {message}
            </p>
          )}
          {tab === "posts" && (
            <>
              {!adding && !edit ? (
                <>
                  <Button
                    onClick={() => {
                      setAdding(true);
                      setMedia("");
                      setVideo("");
                    }}
                  >
                    <Plus />
                    إضافة موضوع أو فيديو
                  </Button>
                  {data.posts.map((p) => (
                    <div className="admin-row" key={p.id}>
                      <div>
                        {p.title}
                        <small>{p.source}</small>
                      </div>
                      <Button
                        title="تعديل الموضوع"
                        variant="outline"
                        size="icon"
                        onClick={() => {
                          setEdit(p);
                          setMedia(p.image_path);
                          setVideo(p.video_url);
                        }}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        title="حذف الموضوع"
                        variant="outline"
                        size="icon"
                        onClick={async () => {
                          if (!confirm("حذف هذا الموضوع نهائياً؟")) return;
                          const { error } = await supabase.from("posts").delete().eq("id", p.id);
                          setMessage(error ? "تعذّر الحذف." : "تم حذف الموضوع.");
                          await refresh();
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                </>
              ) : (
                <form
                  className="admin-form"
                  key={edit?.id ?? "new"}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    const values = {
                      title: String(f.get("title")),
                      description: String(f.get("description")),
                      body: String(f.get("body")),
                      source: String(f.get("source")),
                      source_url: String(f.get("source_url")),
                      category_slug: String(f.get("category_slug")),
                      kind: String(f.get("kind")),
                      image_path: media,
                      video_url: String(f.get("video_url")) || video,
                    };
                    if (values.kind === "video" && !values.video_url) {
                      setMessage("أدخل رابط الفيديو أو ارفع ملف الفيديو أولاً.");
                      return;
                    }
                    if (
                      values.kind === "video" &&
                      !values.image_path &&
                      !videoThumbnail(values.video_url)
                    ) {
                      setMessage("ارفع صورة مصغّرة للفيديو حتى تظهر بطاقته بشكل صحيح.");
                      return;
                    }
                    setBusy(true);
                    const r = edit
                      ? await supabase.from("posts").update(values).eq("id", edit.id)
                      : await supabase.from("posts").insert(values);
                    setBusy(false);
                    setMessage(r.error ? "تعذّر الحفظ." : "تم حفظ الموضوع.");
                    if (!r.error) {
                      setAdding(false);
                      setEdit(null);
                      await refresh();
                    }
                  }}
                >
                  {[
                    ["title", "عنوان الموضوع"],
                    ["description", "الوصف"],
                    ["source", "المصدر الموثوق"],
                    ["source_url", "رابط المصدر"],
                  ].map(([name, label]) => (
                    <div className="field" key={name}>
                      <label>
                        {label}
                        <input
                          name={name}
                          required={name === "title" || name === "source"}
                          defaultValue={name ? String(edit?.[name as keyof Post] ?? "") : ""}
                        />
                      </label>
                    </div>
                  ))}
                  <div className="field">
                    <label>
                      القسم
                      <select name="category_slug" defaultValue={edit?.category_slug ?? "hadith"}>
                        {data.categories.map((c) => (
                          <option value={c.slug} key={c.slug}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="field">
                    <label>
                      نوع المحتوى
                      <select name="kind" defaultValue={edit?.kind ?? "article"}>
                        <option value="article">موضوع</option>
                        <option value="video">فيديو</option>
                        <option value="question">سؤال وجواب</option>
                      </select>
                    </label>
                  </div>
                  <div className="field">
                    <label>
                      المحتوى
                      <textarea name="body" defaultValue={edit?.body ?? ""} />
                    </label>
                  </div>
                  <div className="field">
                    <label>
                      رابط YouTube أو الفيديو
                      <input
                        name="video_url"
                        type="url"
                        defaultValue={edit?.video_url.startsWith("https://") ? edit.video_url : ""}
                      />
                    </label>
                  </div>
                  <div className="field">
                    <label>
                      <Upload className="inline size-4" /> صورة أو ملف
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void upload(f, false);
                        }}
                      />
                    </label>
                    {media && <small>ملف محفوظ: {media}</small>}
                  </div>
                  <div className="field">
                    <label>
                      رفع فيديو
                      <input
                        type="file"
                        accept="video/mp4,video/webm"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void upload(f, true);
                        }}
                      />
                    </label>
                    {video && <small>فيديو محفوظ</small>}
                  </div>
                  <div className="form-actions">
                    <Button disabled={busy}>حفظ</Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setAdding(false);
                        setEdit(null);
                      }}
                    >
                      إلغاء
                    </Button>
                  </div>
                </form>
              )}
            </>
          )}
          {tab === "categories" && (
            <>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const f = new FormData(form);
                  const r = await supabase
                    .from("categories")
                    .insert({
                      slug: String(f.get("slug")),
                      name: String(f.get("name")),
                      description: String(f.get("description")),
                      sort_order: data.categories.length + 1,
                    });
                  setMessage(r.error ? "تعذّر إضافة القسم." : "تمت إضافة القسم.");
                  if (!r.error) {
                    form.reset();
                    await refresh();
                  }
                }}
              >
                <h2 className="mb-5 text-xl">إضافة قسم</h2>
                <div className="field">
                  <label>
                    اسم القسم
                    <input name="name" required />
                  </label>
                </div>
                <div className="field">
                  <label>
                    معرّف القسم
                    <input name="slug" pattern="[a-z0-9-]+" required dir="ltr" />
                  </label>
                </div>
                <div className="field">
                  <label>
                    الوصف
                    <input name="description" required />
                  </label>
                </div>
                <Button>
                  <Plus />
                  إضافة القسم
                </Button>
              </form>
              {data.categories.map((c) => (
                <div className="admin-row" key={c.slug}>
                  <div>{c.name}</div>
                  <Button
                    variant="outline"
                    size="icon"
                    title="تعديل القسم"
                    onClick={async () => {
                      const name = prompt("اسم القسم", c.name);
                      if (!name) return;
                      const description = prompt("وصف القسم", c.description);
                      if (description === null) return;
                      const r = await supabase
                        .from("categories")
                        .update({ name, description })
                        .eq("slug", c.slug);
                      setMessage(r.error ? "تعذّر التعديل." : "تم تعديل القسم.");
                      await refresh();
                    }}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    title="حذف القسم"
                    onClick={async () => {
                      if (!confirm("حذف القسم؟ يجب نقل موضوعاته أولاً.")) return;
                      const r = await supabase.from("categories").delete().eq("slug", c.slug);
                      setMessage(
                        r.error
                          ? "القسم يحتوي على موضوعات أو مسابقات؛ انقلها أولاً."
                          : "تم حذف القسم.",
                      );
                      await refresh();
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </>
          )}
          {tab === "quizzes" && <QuizAdmin />}
          {tab === "results" && (
            <div>
              <h2 className="text-xl font-bold mb-4">نتائج المتسابقين</h2>
              {attempts.length ? attempts.map((attempt) => (
                <div className="admin-row" key={attempt.id}>
                  <div>
                    <strong>{attempt.display_name}</strong>
                    <small>{attempt.score} من {attempt.total} — {new Date(attempt.created_at).toLocaleString("ar-EG")}</small>
                  </div>
                  <Button
                    variant="outline"
                    onClick={async () => {
                      const value = prompt("الدرجة الجديدة", String(attempt.score));
                      if (value === null) return;
                      const score = Number(value);
                      if (!Number.isInteger(score) || score < 0 || score > attempt.total) {
                        setMessage("أدخل درجة صحيحة لا تتجاوز عدد الأسئلة.");
                        return;
                      }
                      try {
                        await changeAttemptScore({ data: { attemptId: attempt.id, score } });
                        setAttempts((current) => current.map((row) => row.id === attempt.id ? { ...row, score } : row));
                        setMessage("تم تعديل الدرجة.");
                      } catch {
                        setMessage("تعذّر تعديل الدرجة.");
                      }
                    }}
                  >
                    <Pencil /> تعديل النقاط
                  </Button>
                  <Button
                    variant="outline"
                    onClick={async () => {
                      if (!confirm("حذف نتيجة المتسابق نهائياً؟")) return;
                      try {
                        await removeAttempt({ data: { attemptId: attempt.id } });
                        setAttempts((current) => current.filter((row) => row.id !== attempt.id));
                        setMessage("تم حذف النتيجة.");
                      } catch {
                        setMessage("تعذّر حذف النتيجة.");
                      }
                    }}
                  >
                    <Trash2 /> حذف
                  </Button>
                </div>
              )) : <Empty>لا توجد نتائج مكتملة حتى الآن.</Empty>}
              {attemptsTotal > 0 && (
                <div className="leaderboard-pagination">
                  <Button
                    variant="outline"
                    disabled={attemptsPage <= 1}
                    onClick={() => setAttemptsPage((page) => page - 1)}
                  >
                    السابق
                  </Button>
                  <span>صفحة {attemptsPage} من {attemptsTotalPages} — {attemptsTotal} نتيجة</span>
                  <Button
                    variant="outline"
                    disabled={attemptsPage >= attemptsTotalPages}
                    onClick={() => setAttemptsPage((page) => page + 1)}
                  >
                    التالي
                  </Button>
                </div>
              )}
            </div>
          )}
          {tab === "scoring" && (
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                const value = Number(pointsPerCorrect);
                if (!Number.isInteger(value) || value < 1 || value > 100) {
                  setMessage("اختر عدداً صحيحاً من 1 إلى 100 نقطة لكل إجابة صحيحة.");
                  return;
                }
                const saved = await supabase.from("site_settings").upsert({
                  key: "quiz_points_per_correct",
                  value: String(value),
                });
                setMessage(saved.error ? "تعذّر حفظ نظام النقاط." : "تم حفظ نظام النقاط الجديد. سيُطبق على النتائج المعروضة.");
              }}
            >
              <h2 className="text-xl font-bold mb-3">نظام النقاط</h2>
              <p className="text-muted-foreground mb-5">حدد عدد النقاط المضافة لكل إجابة صحيحة. النطاق المسموح من 1 إلى 100 نقطة.</p>
              <div className="field">
                <label htmlFor="points-per-correct">النقاط لكل إجابة صحيحة</label>
                <input
                  id="points-per-correct"
                  type="number"
                  min="1"
                  max="100"
                  step="1"
                  required
                  value={pointsPerCorrect}
                  onChange={(event) => setPointsPerCorrect(event.target.value)}
                />
              </div>
              <Button>حفظ نظام النقاط</Button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
function QuizAdmin() {
  const { data } = useSuspenseQuery(libraryOptions);
  const client = useQueryClient();
  const [quiz, setQuiz] = useState("");
  const [message, setMessage] = useState("");
  const [questions, setQuestions] = useState<
    Database["public"]["Tables"]["quiz_questions"]["Row"][]
  >([]);
  const loadQuestions = useServerFn(getAdminQuizQuestions);
  useEffect(() => {
    if (!quiz) {
      setQuestions([]);
      return;
    }
    let active = true;
    void loadQuestions({ data: { quizId: quiz } })
      .then((data) => { if (active) setQuestions(data); })
      .catch(() => { if (active) setMessage("تعذّر تحميل أسئلة الإدارة."); });
    return () => { active = false; };
  }, [quiz, message, loadQuestions]);
  return (
    <>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          const r = await supabase
            .from("quizzes")
            .insert({
              title: String(f.get("title")),
              description: String(f.get("description")),
              level: String(f.get("level")),
              category_slug: String(f.get("category")),
            });
          setMessage(r.error ? "تعذّر الحفظ." : "تم إنشاء المسابقة.");
          if (!r.error) {
            form.reset();
            await client.invalidateQueries({ queryKey: ["library"] });
          }
        }}
      >
        <h2 className="text-xl mb-5">إنشاء مسابقة</h2>
        <div className="field">
          <label>
            العنوان
            <input name="title" required />
          </label>
        </div>
        <div className="field">
          <label>
            الوصف
            <input name="description" required />
          </label>
        </div>
        <div className="toolbar">
          <select name="level">
            <option value="easy">سهل</option>
            <option value="medium">متوسط</option>
            <option value="hard">صعب</option>
          </select>
          <select name="category">
            {data.categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <Button>إنشاء المسابقة</Button>
      </form>
      <div className="field mt-8">
        <label>
          المسابقة
          <select value={quiz} onChange={(e) => setQuiz(e.target.value)}>
            <option value="">اختر مسابقة لإدارة أسئلتها</option>
            {data.quizzes.map((q) => (
              <option key={q.id} value={q.id}>
                {q.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {quiz && (
        <>
          <div className="form-actions mb-5">
            <Button
              variant="outline"
              onClick={async () => {
                const current = data.quizzes.find((q) => q.id === quiz);
                const title = prompt("عنوان المسابقة", current?.title);
                if (!title) return;
                const r = await supabase.from("quizzes").update({ title }).eq("id", quiz);
                setMessage(r.error ? "تعذّر التعديل." : "تم تعديل المسابقة.");
                await client.invalidateQueries({ queryKey: ["library"] });
              }}
            >
              <Pencil />
              تعديل المسابقة
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                if (!confirm("حذف المسابقة وجميع أسئلتها؟")) return;
                const r = await supabase.from("quizzes").delete().eq("id", quiz);
                if (!r.error) {
                  setQuiz("");
                  await client.invalidateQueries({ queryKey: ["library"] });
                }
              }}
            >
              <Trash2 />
              حذف المسابقة
            </Button>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              const options = [0, 1, 2, 3].map((i) => String(f.get("option" + i))).filter(Boolean);
              const correct = Number(f.get("correct"));
              if (correct >= options.length) {
                setMessage("اختر إجابة صحيحة موجودة.");
                return;
              }
              const r = await supabase
                .from("quiz_questions")
                .insert({
                  quiz_id: quiz,
                  prompt: String(f.get("prompt")),
                  options,
                  correct_index: correct,
                  source: String(f.get("source")),
                  sort_order: questions.length + 1,
                });
              setMessage(
                r.error ? "تعذّر إضافة السؤال." : `تمت إضافة السؤال ${questions.length + 1}.`,
              );
              if (!r.error) form.reset();
            }}
          >
            <h3 className="text-lg mb-4">إضافة سؤال</h3>
            <div className="field">
              <label>
                السؤال
                <input name="prompt" required />
              </label>
            </div>
            {[0, 1, 2, 3].map((i) => (
              <div className="field" key={i}>
                <label>
                  الاختيار {i + 1}
                  <input name={"option" + i} required />
                </label>
              </div>
            ))}
            <div className="field">
              <label>
                الإجابة الصحيحة
                <select name="correct">
                  {[0, 1, 2, 3].map((i) => (
                    <option value={i} key={i}>
                      الاختيار {i + 1}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="field">
              <label>
                التوضيح المختصر أو المصدر (يظهر بعد الإجابة)
                <input name="source" required placeholder="اكتب سبب الإجابة أو مرجعها الموثوق" />
              </label>
            </div>
            <Button>إضافة السؤال</Button>
          </form>
          {questions.map((q) => (
            <div className="admin-row" key={q.id}>
              <div>
                {q.prompt}
                <small>{q.source}</small>
              </div>
              <Button
                title="تعديل السؤال"
                variant="outline"
                size="icon"
                onClick={async () => {
                  const promptValue = prompt("نص السؤال", q.prompt);
                  if (!promptValue) return;
                  const optionsText = prompt(
                    "الاختيارات مفصولة بعلامة |",
                    Array.isArray(q.options) ? q.options.join("|") : "",
                  );
                  if (!optionsText) return;
                  const options = optionsText
                    .split("|")
                    .map((s) => s.trim())
                    .filter(Boolean);
                  const correct_index =
                    Number(
                      prompt("رقم الاختيار الصحيح (من 1 إلى 4)", String(q.correct_index + 1)),
                    ) - 1;
                  if (
                    options.length < 3 ||
                    options.length > 4 ||
                    correct_index < 0 ||
                    correct_index >= options.length
                  )
                    return;
                  const source = prompt("التوضيح المختصر أو المصدر", q.source);
                  if (!source) return;
                  const r = await supabase
                    .from("quiz_questions")
                    .update({ prompt: promptValue, options, correct_index, source })
                    .eq("id", q.id);
                  setMessage(r.error ? "تعذّر التعديل." : `تم تعديل ${q.prompt}`);
                }}
              >
                <Pencil />
              </Button>
              <Button
                title="حذف السؤال"
                variant="outline"
                size="icon"
                onClick={async () => {
                  if (!confirm("حذف السؤال؟")) return;
                  const r = await supabase.from("quiz_questions").delete().eq("id", q.id);
                  setMessage(r.error ? "تعذّر الحذف." : `تم حذف ${q.prompt}`);
                }}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </>
      )}
      {message && <p className="form-success">{message}</p>}
    </>
  );
}
