import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Search } from "lucide-react";
import { getAdminStudents, manageAdminStudent } from "@/lib/library.functions";
import { normalizeArabic, pageHead } from "@/lib/library";
import { useAdminGuard } from "@/lib/use-admin-guard";
import { Empty } from "@/components/library-ui";
import { AdminSessionBar } from "@/components/admin-session-bar";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/students")({
  head: () => {
    const page = pageHead("إدارة حسابات الطلاب", "حسابات الطلاب المسجلين — للمسؤول فقط.");
    return { ...page, meta: [...page.meta, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: AdminStudents,
});

type Student = Awaited<ReturnType<typeof getAdminStudents>>[number];
type Action = "suspend" | "activate" | "confirm" | "delete" | "rename";

const date = (value: string | null) => (value ? new Date(value).toLocaleDateString("ar-EG") : "—");

function AdminStudents() {
  const allowed = useAdminGuard();
  if (!allowed) return <Empty>جارٍ التحقق من صلاحية الوصول...</Empty>;
  return (
    <main className="container page-main">
      <AdminSessionBar />
      <StudentsManager />
    </main>
  );
}

function StudentsManager() {
  const loadStudents = useServerFn(getAdminStudents);
  const manage = useServerFn(manageAdminStudent);
  const [students, setStudents] = useState<Student[] | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const reload = useCallback(async () => {
    try {
      setStudents(await loadStudents({ data: {} }));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذّر تحميل حسابات الطلاب.");
    }
  }, [loadStudents]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const filtered = useMemo(() => {
    const term = normalizeArabic(search);
    return (students ?? []).filter((student) => {
      if (status === "active" && student.suspended) return false;
      if (status === "suspended" && !student.suspended) return false;
      if (status === "unconfirmed" && student.confirmed) return false;
      if (!term) return true;
      return normalizeArabic([student.fullName, student.email, student.city, student.phone].join(" ")).includes(term);
    });
  }, [students, search, status]);

  async function run(student: Student, action: Action) {
    let fullName: string | undefined;
    if (action === "rename") {
      const value = prompt("اسم الطالب", student.fullName);
      if (!value || value.trim().length < 2) return;
      fullName = value.trim();
    }
    if (action === "delete" && !confirm(`حذف حساب «${student.fullName || student.email}» نهائياً؟ لا يمكن التراجع.`)) return;
    if (action === "suspend" && !confirm(`إيقاف حساب «${student.fullName || student.email}»؟ لن يستطيع تسجيل الدخول.`)) return;
    setBusy(true);
    setMessage("");
    try {
      await manage({ data: { userId: student.id, action, ...(fullName ? { fullName } : {}) } });
      setMessage(
        {
          suspend: "تم إيقاف الحساب.",
          activate: "تم تفعيل الحساب.",
          confirm: "تم تأكيد البريد الإلكتروني.",
          delete: "تم حذف الحساب.",
          rename: "تم تعديل اسم الطالب.",
        }[action],
      );
      await reload();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "تعذّر تنفيذ العملية.");
    } finally {
      setBusy(false);
    }
  }

  if (error && !students) return <p className="form-error">{error}</p>;
  if (!students) return <Empty>جارٍ تحميل حسابات الطلاب...</Empty>;

  return (
    <section className="vlib" aria-labelledby="students-title">
      <header className="vlib-header">
        <div>
          <span className="vlib-kicker">لوحة المسؤول · الحسابات</span>
          <h1 id="students-title">إدارة حسابات الطلاب</h1>
          <p>
            الطلاب المسجلون في الموقع وبياناتهم ونتائجهم. حساب المسؤول لا يظهر هنا ولا يمكن تعديله من هذه
            الصفحة، ولا يستطيع أي طالب رؤية بيانات طالب آخر.
          </p>
        </div>
      </header>

      <div className="vlib-stats">
        <div><strong>{students.length}</strong><span>إجمالي الطلاب</span></div>
        <div><strong>{students.filter((student) => !student.suspended).length}</strong><span>حساب نشط</span></div>
        <div><strong>{students.filter((student) => student.suspended).length}</strong><span>حساب موقوف</span></div>
        <div><strong>{students.filter((student) => !student.confirmed).length}</strong><span>بريد غير مؤكد</span></div>
      </div>

      <div className="vlib-toolbar">
        <label className="vlib-search">
          <Search aria-hidden="true" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث بالاسم أو البريد أو المدينة..."
            aria-label="البحث في الطلاب"
          />
        </label>
        <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="تصفية حسب الحالة">
          <option value="">كل الحسابات</option>
          <option value="active">النشطة</option>
          <option value="suspended">الموقوفة</option>
          <option value="unconfirmed">بريد غير مؤكد</option>
        </select>
      </div>
      {message && <p className="form-success vlib-message" role="status">{message}</p>}

      {filtered.length ? (
        <ol className="qbank-list">
          {filtered.map((student) => (
            <li key={student.id}>
              <div className="qbank-tags">
                <span className={student.suspended ? "is-warning" : "qbank-level"}>{student.suspended ? "موقوف" : "نشط"}</span>
                {!student.confirmed && <span className="is-warning">البريد غير مؤكد</span>}
                <span>انضم: {date(student.createdAt)}</span>
                <span>آخر دخول: {date(student.lastSignInAt)}</span>
              </div>
              <strong className="qbank-prompt">{student.fullName || "بدون اسم"}</strong>
              <p dir="ltr" className="text-right text-sm">{student.email}</p>
              <p className="text-sm text-muted-foreground">
                {[student.city, student.phone].filter(Boolean).join(" · ") || "لا توجد بيانات إضافية"}
                {" — "}المسابقات المكتملة: {student.attempts}
                {student.attempts > 0 && `، أفضل نتيجة: ${student.bestPercentage}%`}
              </p>
              <div className="qbank-actions">
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(student, "rename")}>تعديل الاسم</Button>
                {!student.confirmed && (
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(student, "confirm")}>تأكيد البريد</Button>
                )}
                {student.suspended ? (
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(student, "activate")}>تفعيل الحساب</Button>
                ) : (
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(student, "suspend")}>إيقاف الحساب</Button>
                )}
                <Button variant="outline" size="sm" className="vlib-danger" disabled={busy} onClick={() => void run(student, "delete")}>حذف الحساب</Button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <Empty>{students.length ? "لا توجد حسابات مطابقة." : "لا يوجد طلاب مسجلون بعد."}</Empty>
      )}
    </section>
  );
}
