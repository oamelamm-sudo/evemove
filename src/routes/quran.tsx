import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getQuran, getTafsir } from "@/lib/library.functions";
import { pageHead, normalizeArabic } from "@/lib/library";
import { PageTitle } from "@/components/library-ui";
import { PlayVideo } from "@/components/video-player";
import { surahAnchor, tafsirAnchor, verseAnchor } from "@/lib/video-library";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/quran")({
  validateSearch: (s: Record<string, unknown>) => ({
    surah: Math.min(114, Math.max(1, Number(s["surah"]) || 1)),
    verse: Math.max(0, Number(s["verse"]) || 0),
  }),
  loaderDeps: ({ search }) => ({ surah: search.surah }),
  loader: ({ deps }) => getQuran({ data: deps.surah }),
  head: ({ loaderData }) =>
    pageHead(
      `القرآن الكريم — ${loaderData?.surah.name ?? "السور"}`,
      "اقرأ القرآن الكريم كاملاً وتدبّر آياته مع التفسير الميسّر.",
    ),
  component: Quran,
});
function Quran() {
  const { surahs, surah } = Route.useLoaderData();
  const { verse } = Route.useSearch();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [tafsir, setTafsir] = useState<{ numberInSurah: number; text: string }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fetchTafsir = useServerFn(getTafsir);
  const verses = Array.isArray(surah.verses)
    ? surah.verses.filter(
        (v): v is { id: number; text: string } =>
          typeof v === "object" &&
          v !== null &&
          "text" in v &&
          typeof v['text'] === "string" &&
          "id" in v &&
          typeof v['id'] === "number",
      )
    : [];
  const visible = verses.filter(
    (v) => (!verse || v.id === verse) && normalizeArabic(v.text).includes(normalizeArabic(q)),
  );
  return (
    <main className="container page-main">
      <PageTitle
        title="القرآن الكريم"
        description="﴿ كِتَابٌ أَنزَلْنَاهُ إِلَيْكَ مُبَارَكٌ لِّيَدَّبَّرُوا آيَاتِهِ ﴾ — ص: ٢٩"
      />
      <div className="toolbar">
        <select
          aria-label="اختيار السورة"
          value={surah.id}
          onChange={(e) => {
            setTafsir([]);
            void navigate({ to: "/quran", search: { surah: Number(e.target.value), verse: 0 } });
          }}
        >
          {surahs.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id}. {s.name} ({s.total_verses} آية)
            </option>
          ))}
        </select>
        <select
          aria-label="اختيار الآية"
          value={verse}
          onChange={(e) =>
            void navigate({
              to: "/quran",
              search: { surah: surah.id, verse: Number(e.target.value) },
            })
          }
        >
          <option value={0}>جميع الآيات</option>
          {verses.map((v) => (
            <option key={v.id} value={v.id}>
              الآية {v.id}
            </option>
          ))}
        </select>
        <input
          aria-label="البحث في الآيات"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ابحث في آيات السورة"
        />
        <Button
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              setTafsir(await fetchTafsir({ data: surah.id }));
            } catch {
              setError("التفسير غير متاح الآن، حاول مرة أخرى.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "جارٍ التحميل..." : "التفسير الميسّر"}
        </Button>
      </div>
      <section className="quran-reader">
        <div className="title-with-video">
          <h2>سورة {surah.name}</h2>
          <PlayVideo anchor={surahAnchor(surah.id)} label={`سورة ${surah.name}`} />
        </div>
        <div>
          {visible.map((v) => (
            <span key={v.id} className="ayah">
              {v.text}
              <span className="ayah-number">۞ {v.id} ۞</span>
              <PlayVideo inline anchor={verseAnchor(surah.id, v.id)} label={`سورة ${surah.name} — الآية ${v.id}`} />
            </span>
          ))}
        </div>
        {!visible.length && <p>لا توجد آيات مطابقة.</p>}
        {tafsir.length > 0 && (
          <section className="mt-8">
            <h2>التفسير الميسّر</h2>
            {tafsir
              .filter((t) => !verse || t.numberInSurah === verse)
              .map((t) => (
                <div className="tafsir-item" key={t.numberInSurah}>
                  <strong>
                    الآية {t.numberInSurah}
                    <PlayVideo inline anchor={tafsirAnchor(surah.id, t.numberInSurah)} label={`تفسير الآية ${t.numberInSurah} من سورة ${surah.name}`} />
                  </strong>
                  <p>{t.text}</p>
                </div>
              ))}
            <p className="mt-5 text-sm text-muted-foreground">
              المصدر: التفسير الميسّر، مجمع الملك فهد — عبر AlQuran Cloud.
            </p>
          </section>
        )}
      </section>
      {error && <p className="form-error">{error}</p>}
      <p className="mt-5 text-xs text-muted-foreground">{surah.source}</p>
    </main>
  );
}
