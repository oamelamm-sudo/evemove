import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { libraryOptions } from "@/lib/library";
import { ADMISSION_KEYS, ADMISSION_STATUS_TEXT, admissionStatus, readAdmission } from "@/lib/admission";
import { Button } from "@/components/ui/button";

/** «القبول والتسجيل»: terms, information and registration dates (site_settings, admin-only write by RLS). */
export function AdmissionAdmin({ onMessage }: { onMessage: (message: string) => void }) {
  const { data } = useSuspenseQuery(libraryOptions);
  const client = useQueryClient();
  const admission = readAdmission(data.siteTexts);
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const start = String(form.get("start") ?? "");
        const end = String(form.get("end") ?? "");
        if (start && end && end < start) {
          onMessage("تاريخ نهاية التسجيل يجب أن يكون بعد تاريخ البداية.");
          return;
        }
        setBusy(true);
        const rows = [
          { key: ADMISSION_KEYS.open, value: form.get("open") === "on" ? "true" : "false" },
          { key: ADMISSION_KEYS.start, value: start },
          { key: ADMISSION_KEYS.end, value: end },
          { key: ADMISSION_KEYS.info, value: String(form.get("info") ?? "").trim() },
          { key: ADMISSION_KEYS.terms, value: String(form.get("terms") ?? "").trim() },
          { key: ADMISSION_KEYS.steps, value: String(form.get("steps") ?? "").trim() },
        ];
        const saved = await supabase.from("site_settings").upsert(rows);
        setBusy(false);
        onMessage(saved.error ? "تعذّر حفظ بيانات القبول والتسجيل." : "تم حفظ شروط القبول والتسجيل، وتظهر الآن في صفحة «القبول والتسجيل».");
        if (!saved.error) await client.invalidateQueries({ queryKey: ["library"] });
      }}
    >
      <h2 className="text-xl font-bold mb-2">القبول والتسجيل</h2>
      <p className="text-muted-foreground mb-5">
        الحالة الآن: <strong>{ADMISSION_STATUS_TEXT[admissionStatus(admission)]}</strong> —{" "}
        <Link to="/admission" className="text-link" target="_blank">عرض الصفحة كما يراها الزوار</Link>
      </p>
      <label className="vlib-check mb-4" htmlFor="admission-open">
        <input id="admission-open" name="open" type="checkbox" defaultChecked={admission.open} />
        فتح التسجيل للطلاب الجدد (عند الإغلاق يتوقف إنشاء الحسابات الجديدة من صفحة الدخول)
      </label>
      <div className="admission-dates">
        <div className="field">
          <label htmlFor="admission-start">بداية التسجيل (اختياري)</label>
          <input id="admission-start" name="start" type="date" defaultValue={admission.start} />
        </div>
        <div className="field">
          <label htmlFor="admission-end">نهاية التسجيل (اختياري)</label>
          <input id="admission-end" name="end" type="date" defaultValue={admission.end} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="admission-info">معلومات عامة</label>
        <textarea id="admission-info" name="info" rows={4} maxLength={4000} defaultValue={admission.info} />
      </div>
      <div className="field">
        <label htmlFor="admission-terms">شروط القبول (كل شرط في سطر)</label>
        <textarea id="admission-terms" name="terms" rows={6} maxLength={4000} defaultValue={admission.terms} />
      </div>
      <div className="field">
        <label htmlFor="admission-steps">خطوات التسجيل (كل خطوة في سطر)</label>
        <textarea id="admission-steps" name="steps" rows={5} maxLength={4000} defaultValue={admission.steps} />
      </div>
      <Button disabled={busy}>{busy ? "جارٍ الحفظ..." : "حفظ القبول والتسجيل"}</Button>
    </form>
  );
}
