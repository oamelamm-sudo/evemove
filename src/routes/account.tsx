import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LogOut, UserRound, Trophy, KeyRound, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAccount, useIsAdmin } from "@/lib/use-account";
import { getMyQuizResults } from "@/lib/library.functions";
import { hasPassed, pageHead } from "@/lib/library";
import { PageTitle, Empty } from "@/components/library-ui";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/account")({
  head: () => {
    const page = pageHead("حسابي", "الصفحة الشخصية للطالب: البيانات ونتائج المسابقات.");
    return { ...page, meta: [...page.meta, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: Account,
});

type QuizResultRow = Awaited<ReturnType<typeof getMyQuizResults>>[number];

const text = (value: unknown) => (typeof value === "string" ? value : "");

/**
 * «حسابي» — each student sees and edits only their own data.
 * Profile fields live in the student's own Supabase Auth record (user_metadata), which only the
 * signed-in student (and the server, for the administrator) can read or change.
 */
function Account() {
  const { user, ready } = useAccount();
  const isAdmin = useIsAdmin();
  const navigate = useNavigate();
  const loadResults = useServerFn(getMyQuizResults);
  const [results, setResults] = useState<QuizResultRow[] | null>(null);
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && !user) void navigate({ to: "/login", replace: true });
  }, [ready, user, navigate]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void loadResults({ data: {} })
      .then((rows) => {
        if (active) setResults(rows);
      })
      .catch(() => {
        if (active) setResults([]);
      });
    return () => {
      active = false;
    };
  }, [user?.id, loadResults]);

  if (!ready || !user) return <Empty>جارٍ التحقق من الجلسة...</Empty>;

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName = text(meta["full_name"]);
  const show = (value: string, success = false) => {
    setMessage(value);
    setOk(success);
  };
  const passedCount = (results ?? []).filter((row) => hasPassed(row.score, row.total)).length;

  return (
    <main className="container page-main">
      <PageTitle title="حسابي" description={fullName ? `أهلاً بك يا ${fullName}` : "صفحتك الشخصية في الموقع"} />
      <div className="account-grid">
        <section className="form-panel">
          <h2 className="account-heading"><UserRound /> بياناتي</h2>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const name = String(form.get("full_name")).trim();
              if (name.length < 2) {
                show("اكتب اسمك (حرفان على الأقل).");
                return;
              }
              setBusy(true);
              const { error } = await supabase.auth.updateUser({
                data: {
                  full_name: name,
                  phone: String(form.get("phone")).trim(),
                  city: String(form.get("city")).trim(),
                  bio: String(form.get("bio")).trim(),
                },
              });
              setBusy(false);
              show(error ? "تعذّر حفظ البيانات. حاول مرة أخرى." : "تم حفظ بياناتك.", !error);
            }}
          >
            <div className="field">
              <label htmlFor="account-email">البريد الإلكتروني</label>
              <input id="account-email" value={user.email ?? ""} readOnly dir="ltr" />
            </div>
            <div className="field">
              <label htmlFor="account-name">الاسم الكامل</label>
              <input id="account-name" name="full_name" defaultValue={fullName} required minLength={2} maxLength={80} />
            </div>
            <div className="field">
              <label htmlFor="account-phone">رقم الهاتف (اختياري)</label>
              <input id="account-phone" name="phone" type="tel" dir="ltr" maxLength={20} defaultValue={text(meta["phone"])} />
            </div>
            <div className="field">
              <label htmlFor="account-city">المدينة (اختياري)</label>
              <input id="account-city" name="city" maxLength={60} defaultValue={text(meta["city"])} />
            </div>
            <div className="field">
              <label htmlFor="account-bio">نبذة عنك (اختياري)</label>
              <textarea id="account-bio" name="bio" rows={3} maxLength={400} defaultValue={text(meta["bio"])} />
            </div>
            <Button disabled={busy}><Save /> {busy ? "جارٍ الحفظ..." : "حفظ البيانات"}</Button>
          </form>

          <form
            className="mt-8"
            onSubmit={async (event) => {
              event.preventDefault();
              const formElement = event.currentTarget;
              const form = new FormData(formElement);
              const password = String(form.get("password"));
              if (password !== String(form.get("confirm"))) {
                show("كلمتا المرور غير متطابقتين.");
                return;
              }
              setBusy(true);
              const { error } = await supabase.auth.updateUser({ password });
              setBusy(false);
              if (!error) formElement.reset();
              show(error ? "تعذّر تغيير كلمة المرور. استخدم 8 أحرف على الأقل." : "تم تغيير كلمة المرور.", !error);
            }}
          >
            <h3 className="account-heading"><KeyRound /> تغيير كلمة المرور</h3>
            <div className="field">
              <label htmlFor="account-password">كلمة المرور الجديدة</label>
              <input id="account-password" name="password" type="password" minLength={8} required autoComplete="new-password" />
            </div>
            <div className="field">
              <label htmlFor="account-confirm">تأكيدها</label>
              <input id="account-confirm" name="confirm" type="password" minLength={8} required autoComplete="new-password" />
            </div>
            <Button variant="outline" disabled={busy}>تغيير كلمة المرور</Button>
          </form>
          {message && <p className={ok ? "form-success mt-4" : "form-error mt-4"} role="status">{message}</p>}
        </section>

        <section className="form-panel">
          <h2 className="account-heading"><Trophy /> نتائجي في المسابقات</h2>
          {results === null ? (
            <p className="text-muted-foreground" role="status">جارٍ تحميل النتائج...</p>
          ) : results.length ? (
            <>
              <div className="quiz-result-grid">
                <div><strong>{results.length}</strong><span>مسابقة مكتملة</span></div>
                <div><strong>{passedCount}</strong><span>مرات الفوز</span></div>
              </div>
              <ul className="account-results">
                {results.map((row) => (
                  <li key={row.id}>
                    <span>{row.quizTitle}</span>
                    <span className={hasPassed(row.score, row.total) ? "is-pass" : "is-fail"}>
                      {row.score} / {row.total} — {hasPassed(row.score, row.total) ? "فائز" : "راسب"}
                    </span>
                    <small>{new Date(row.createdAt).toLocaleDateString("ar-EG")}</small>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-muted-foreground">لم تُكمل أي مسابقة بعد وأنت مسجّل الدخول.</p>
          )}
          <div className="form-actions mt-6">
            <Button asChild><Link to="/quizzes">ابدأ مسابقة</Link></Button>
            <Button asChild variant="outline"><Link to="/favorites">مفضلتي</Link></Button>
            {isAdmin && <Button asChild variant="outline"><Link to="/admin">لوحة الإدارة</Link></Button>}
            <Button
              variant="ghost"
              onClick={async () => {
                await supabase.auth.signOut();
                await navigate({ to: "/" });
              }}
            >
              <LogOut /> تسجيل الخروج
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}
