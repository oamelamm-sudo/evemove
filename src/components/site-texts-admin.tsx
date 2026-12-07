import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { libraryOptions } from "@/lib/library";
import { SITE_TEXTS } from "@/lib/site-texts";
import { Button } from "@/components/ui/button";

/** «نصوص الموقع»: edit the main site texts; saved in site_settings (admin-only write by RLS). */
export function SiteTextsAdmin({ onMessage }: { onMessage: (message: string) => void }) {
  const { data } = useSuspenseQuery(libraryOptions);
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        const form = new FormData(event.currentTarget);
        const rows = SITE_TEXTS.map((text) => ({
          key: text.key,
          value: String(form.get(text.key) ?? "").trim(),
        }));
        const saved = await supabase.from("site_settings").upsert(rows);
        setBusy(false);
        onMessage(saved.error ? "تعذّر حفظ نصوص الموقع." : "تم حفظ نصوص الموقع وتظهر الآن للزوار.");
        if (!saved.error) await client.invalidateQueries({ queryKey: ["library"] });
      }}
    >
      <h2 className="text-xl font-bold mb-3">نصوص الموقع</h2>
      <p className="text-muted-foreground mb-5">
        عدّل النصوص الظاهرة للزوار. اترك الحقل فارغاً لاستخدام النص الأصلي للموقع.
      </p>
      {SITE_TEXTS.map((text) => (
        <div className="field" key={text.key}>
          <label htmlFor={text.key}>{text.label}</label>
          {text.multiline ? (
            <textarea
              id={text.key}
              name={text.key}
              rows={3}
              maxLength={600}
              defaultValue={data.siteTexts?.[text.key] ?? ""}
              placeholder={text.fallback}
            />
          ) : (
            <input
              id={text.key}
              name={text.key}
              maxLength={160}
              defaultValue={data.siteTexts?.[text.key] ?? ""}
              placeholder={text.fallback}
            />
          )}
        </div>
      ))}
      <Button disabled={busy}>{busy ? "جارٍ الحفظ..." : "حفظ النصوص"}</Button>
    </form>
  );
}
