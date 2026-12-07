import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/lib/use-account";
import { Button } from "@/components/ui/button";

/** Top bar of every admin page: who is signed in, links between admin areas and «تسجيل الخروج». */
export function AdminSessionBar() {
  const { user } = useAccount();
  const navigate = useNavigate();
  return (
    <div className="admin-session">
      <div className="admin-session-who">
        <ShieldCheck aria-hidden="true" />
        <span>
          <strong>المسؤول الرئيسي</strong>
          <small dir="ltr">{user?.email}</small>
        </span>
      </div>
      <nav className="admin-session-links" aria-label="أقسام الإدارة">
        <Link to="/admin" activeOptions={{ exact: true }}>لوحة الإدارة</Link>
        <Link to="/admin/videos" search={{}}>الفيديوهات</Link>
        <Link to="/admin/questions">بنك الأسئلة</Link>
        <Link to="/admin/students">الطلاب</Link>
      </nav>
      <Button
        variant="outline"
        size="sm"
        className="admin-logout"
        onClick={async () => {
          await supabase.auth.signOut();
          await navigate({ to: "/login", replace: true });
        }}
      >
        <LogOut /> تسجيل الخروج
      </Button>
    </div>
  );
}
