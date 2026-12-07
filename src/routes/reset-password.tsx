import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/library";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/reset-password")({
  head: () => pageHead("كلمة مرور جديدة", "تعيين كلمة مرور جديدة لحسابك."),
  component: Reset,
});
function Reset() {
  const [message, setMessage] = useState("");
  return (
    <main className="container page-main">
      <form
        className="form-panel"
        onSubmit={async (e) => {
          e.preventDefault();
          const p = new FormData(e.currentTarget).get("password")?.toString() ?? "";
          const { error } = await supabase.auth.updateUser({ password: p });
          setMessage(
            error ? "رابط الاستعادة غير صالح أو كلمة المرور غير مقبولة." : "تم تحديث كلمة المرور.",
          );
        }}
      >
        <h2>كلمة مرور جديدة</h2>
        <div className="field">
          <label>
            كلمة المرور الجديدة
            <input type="password" name="password" minLength={8} required />
          </label>
        </div>
        <Button>حفظ كلمة المرور</Button>
        <p className="form-success">{message}</p>
      </form>
    </main>
  );
}
