import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getAdminAccess } from "@/lib/library.functions";
import { Eye, EyeOff, ShieldCheck, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/lib/use-account";
import { pageHead } from "@/lib/library";
import { Button } from "@/components/ui/button";
import { ADMISSION_STATUS_TEXT, admissionStatus, useAdmission } from "@/lib/admission";

export const Route = createFileRoute("/login")({
  head: () => {
    const page = pageHead("تسجيل الدخول", "دخول آمن إلى حسابك في الموقع، أو إنشاء حساب طالب جديد.");
    return { ...page, meta: [...page.meta, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: Login,
});

type Mode = "signin" | "signup";

function PasswordInput({
  id,
  name,
  autoComplete,
  minLength,
}: {
  id: string;
  name: string;
  autoComplete: string;
  minLength?: number;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        required
        minLength={minLength}
        autoComplete={autoComplete}
        className="w-full"
      />
      <button
        type="button"
        className="absolute inset-y-0 left-3 flex items-center text-muted-foreground"
        onClick={() => setShow((value) => !value)}
        aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
        aria-pressed={show}
      >
        {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  );
}

/**
 * The site's only sign-in page, for students and the administrator alike.
 * After signing in, each account goes to its own place (checked on the server):
 * - the administrator → the admin dashboard;
 * - a student → «حسابي» (their own profile page).
 * The session is kept by Supabase in the browser until «تسجيل الخروج».
 */
function Login() {
  const { user, ready } = useAccount();
  const navigate = useNavigate();
  const checkAccess = useServerFn(getAdminAccess);
  const [mode, setMode] = useState<Mode>("signin");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  const registration = admissionStatus(useAdmission());

  useEffect(() => {
    let active = true;
    if (!ready || !user) return;
    setCheckFailed(false);
    void checkAccess({ data: {} })
      .then((result) => {
        if (!active) return;
        if (result === "admin") void navigate({ to: "/admin", replace: true });
        else if (result === "error") setCheckFailed(true);
        else void navigate({ to: "/account", replace: true });
      })
      .catch(() => {
        if (active) setCheckFailed(true);
      });
    return () => {
      active = false;
    };
  }, [ready, user?.id, checkAccess, navigate]);

  function show(text: string, ok = false) {
    setMessage(text);
    setSuccess(ok);
  }

  async function signOut() {
    await supabase.auth.signOut();
    show("تم تسجيل الخروج.", true);
  }

  async function resetPassword(email: string) {
    if (!email) {
      show("اكتب بريدك الإلكتروني أولاً ثم اضغط «نسيت كلمة المرور؟».");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    show(
      error ? "تعذّر إرسال رابط الاستعادة. حاول لاحقاً." : "أرسلنا رابط تعيين كلمة مرور جديدة إلى بريدك.",
      !error,
    );
  }

  return (
    <main className="container page-main">
      <div className="form-panel max-w-xl mx-auto">
        <div className="mb-5 flex justify-center text-primary">
          <ShieldCheck className="size-10" />
        </div>
        <h1 className="text-center text-2xl font-bold">
          {mode === "signin" ? "تسجيل الدخول" : "إنشاء حساب طالب"}
        </h1>

        {!ready ? (
          <p className="my-6 text-center text-muted-foreground" role="status">جارٍ التحقق من الجلسة...</p>
        ) : user ? (
          <div className="my-6 text-center">
            <p className="text-muted-foreground">أنت مسجّل الدخول بالحساب:</p>
            <p className="my-2 font-semibold" dir="ltr">{user.email}</p>
            {checkFailed ? (
              <p className="form-error" role="alert">تعذّر التحقق من الحساب الآن. حدّث الصفحة وحاول مرة أخرى.</p>
            ) : (
              <p className="text-muted-foreground" role="status">جارٍ فتح صفحتك...</p>
            )}
            <div className="form-actions mt-5 justify-center">
              <Button asChild variant="outline"><Link to="/">العودة للرئيسية</Link></Button>
              <Button variant="outline" onClick={() => void signOut()}><LogOut /> تسجيل الخروج</Button>
            </div>
          </div>
        ) : (
          <>
            <div className="auth-switch my-5" role="tablist" aria-label="نوع الدخول">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signin"}
                className={mode === "signin" ? "is-active" : ""}
                onClick={() => {
                  setMode("signin");
                  show("");
                }}
              >
                لدي حساب
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                className={mode === "signup" ? "is-active" : ""}
                onClick={() => {
                  setMode("signup");
                  show("");
                }}
              >
                طالب جديد
              </button>
            </div>

            {mode === "signin" ? (
              <form
                onSubmit={async (event) => {
                  event.preventDefault();
                  setBusy(true);
                  show("");
                  const form = new FormData(event.currentTarget);
                  const email = String(form.get("email")).trim().toLowerCase();
                  const password = String(form.get("password"));
                  const signIn = await supabase.auth.signInWithPassword({ email, password });
                  setBusy(false);
                  if (signIn.error || !signIn.data.user) {
                    const text = signIn.error?.message.toLowerCase() ?? "";
                    show(
                      text.includes("email not confirmed")
                        ? "لم يتم تأكيد البريد الإلكتروني بعد. افتح رسالة التأكيد في بريدك ثم أعد المحاولة."
                        : text.includes("banned")
                          ? "هذا الحساب موقوف. تواصل مع إدارة الموقع."
                          : "تعذّر تسجيل الدخول. راجع البريد الإلكتروني وكلمة المرور.",
                    );
                  }
                  // On success the effect above sends the account to its own page.
                }}
              >
                <div className="field">
                  <label htmlFor="login-email">البريد الإلكتروني</label>
                  <input id="login-email" name="email" type="email" required dir="ltr" autoComplete="username" placeholder="name@example.com" />
                </div>
                <div className="field">
                  <label htmlFor="login-password">كلمة المرور</label>
                  <PasswordInput id="login-password" name="password" autoComplete="current-password" />
                </div>
                <Button className="w-full" disabled={busy}>
                  {busy ? "جارٍ التحقق..." : "تسجيل الدخول"}
                </Button>
                <button
                  type="button"
                  className="auth-link mt-3"
                  onClick={(event) => {
                    const email = (event.currentTarget.form?.elements.namedItem("email") as HTMLInputElement | null)?.value ?? "";
                    void resetPassword(email.trim().toLowerCase());
                  }}
                >
                  نسيت كلمة المرور؟
                </button>
              </form>
            ) : registration !== "open" ? (
              <div className="my-4 text-center">
                <p className="form-error" role="status">{ADMISSION_STATUS_TEXT[registration]}، لذلك لا يمكن إنشاء حساب جديد الآن.</p>
                <Button asChild variant="outline" className="mt-4"><Link to="/admission">شروط القبول ومواعيد التسجيل</Link></Button>
              </div>
            ) : (
              <form
                onSubmit={async (event) => {
                  event.preventDefault();
                  const formElement = event.currentTarget;
                  const form = new FormData(formElement);
                  const fullName = String(form.get("full_name")).trim();
                  const email = String(form.get("email")).trim().toLowerCase();
                  const password = String(form.get("new_password"));
                  if (password !== String(form.get("confirm_password"))) {
                    show("كلمتا المرور غير متطابقتين.");
                    return;
                  }
                  setBusy(true);
                  show("");
                  const signUp = await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                      data: { full_name: fullName, account_type: "student" },
                      emailRedirectTo: `${window.location.origin}/account`,
                    },
                  });
                  setBusy(false);
                  if (signUp.error) {
                    show(
                      signUp.error.message.toLowerCase().includes("registered")
                        ? "هذا البريد مسجّل بالفعل. اختر «لدي حساب» وسجّل الدخول."
                        : "تعذّر إنشاء الحساب. تأكد من البيانات وأن كلمة المرور 8 أحرف على الأقل.",
                    );
                    return;
                  }
                  formElement.reset();
                  if (!signUp.data.session) {
                    setMode("signin");
                    show("تم إنشاء حسابك. افتح رسالة التأكيد المرسلة إلى بريدك، ثم سجّل الدخول.", true);
                  }
                  // With an immediate session, the effect above opens «حسابي».
                }}
              >
                <div className="field">
                  <label htmlFor="signup-name">الاسم الكامل</label>
                  <input id="signup-name" name="full_name" required minLength={2} maxLength={80} autoComplete="name" />
                </div>
                <div className="field">
                  <label htmlFor="signup-email">البريد الإلكتروني</label>
                  <input id="signup-email" name="email" type="email" required dir="ltr" autoComplete="email" placeholder="name@example.com" />
                </div>
                <div className="field">
                  <label htmlFor="signup-password">كلمة المرور (8 أحرف على الأقل)</label>
                  <PasswordInput id="signup-password" name="new_password" autoComplete="new-password" minLength={8} />
                </div>
                <div className="field">
                  <label htmlFor="signup-confirm">تأكيد كلمة المرور</label>
                  <PasswordInput id="signup-confirm" name="confirm_password" autoComplete="new-password" minLength={8} />
                </div>
                <Button className="w-full" disabled={busy}>
                  {busy ? "جارٍ إنشاء الحساب..." : "إنشاء الحساب"}
                </Button>
              </form>
            )}
          </>
        )}
        {message && (
          <p className={success ? "form-success mt-4" : "form-error mt-4"} role="status">
            {message}
          </p>
        )}
      </div>
    </main>
  );
}
