import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getAdminStatus } from "@/lib/library.functions";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/lib/use-account";
import { pageHead } from "@/lib/library";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/login")({
  head: () => pageHead("تسجيل دخول المسؤول", "دخول آمن إلى لوحة إدارة موقع اعرف دينك."),
  component: Login,
});

function Login() {
  const { user } = useAccount();
  const navigate = useNavigate();
  const verifyAdmin = useServerFn(getAdminStatus);
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function signOut() {
    await supabase.auth.signOut();
    setMessage("تم تسجيل الخروج.");
  }

  return (
    <main className="container page-main">
      <div className="form-panel max-w-xl mx-auto">
        <div className="mb-5 flex justify-center text-primary">
          <ShieldCheck className="size-10" />
        </div>
        <h1 className="text-center text-2xl font-bold">تسجيل دخول المسؤول</h1>
        <p className="my-4 text-center text-muted-foreground">
          هذه الصفحة مخصصة للمسؤول المصرّح له بإدارة الموقع فقط.
        </p>
        {user ? (
          <div className="text-center">
            <p className="mb-4" dir="ltr">{user.email}</p>
            <div className="form-actions justify-center">
              <Button asChild><Link to="/admin">الانتقال إلى لوحة التحكم</Link></Button>
              <Button variant="outline" onClick={() => void signOut()}>تسجيل الخروج</Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              setBusy(true);
              setMessage("");
              const form = new FormData(event.currentTarget);
              const email = String(form.get("email")).trim().toLowerCase();
              const password = String(form.get("password"));
              const signIn = await supabase.auth.signInWithPassword({ email, password });
              if (signIn.error || !signIn.data.user) {
                setMessage("تعذّر تسجيل الدخول. راجع البريد الإلكتروني وكلمة المرور.");
                setBusy(false);
                return;
              }
              let allowed = false;
              try {
                allowed = await verifyAdmin({ data: {} });
              } catch {
                allowed = false;
              }
              if (!allowed) {
                await supabase.auth.signOut();
                setMessage("هذا الحساب غير مصرح له بإدارة الموقع.");
                setBusy(false);
                return;
              }
              await navigate({ to: "/admin" });
              setBusy(false);
            }}
          >
            <div className="field">
              <label htmlFor="admin-email">البريد الإلكتروني</label>
              <input
                id="admin-email"
                name="email"
                type="email"
                required
                dir="ltr"
                autoComplete="username"
                placeholder="name@example.com"
              />
            </div>
            <div className="field">
              <label htmlFor="admin-password">كلمة المرور</label>
              <div className="relative">
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  className="w-full"
                />
                <button
                  type="button"
                  className="absolute inset-y-0 left-3 flex items-center text-muted-foreground"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              </div>
            </div>
            <Button className="w-full" disabled={busy}>
              {busy ? "جارٍ التحقق..." : "تسجيل الدخول"}
            </Button>
          </form>
        )}
        {message && <p className="form-success mt-4" role="status">{message}</p>}
      </div>
    </main>
  );
}
