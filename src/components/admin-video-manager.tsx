import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Eye,
  EyeOff,
  ExternalLink,
  FolderInput,
  Link2,
  Pencil,
  Play,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
  Film,
  CheckSquare,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { normalizeArabic, videoThumbnail } from "@/lib/library";
import { getAdminVideoLibrary } from "@/lib/library.functions";
import {
  collectVideoLibrary,
  isLesson,
  isStoredPath,
  SIGN_LANGUAGE_MARK,
  isAnchorSource,
  lessonParagraphs,
  pageAnchor,
  paragraphAnchor,
  quizAnchor,
  surahAnchor,
  tafsirAnchor,
  verseAnchor,
  type Category,
  type Post,
  type VideoEntry,
} from "@/lib/video-library";
import { Empty } from "@/components/library-ui";
import { VideoPlayer, useMediaUrl } from "@/components/video-player";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Target = { value: string; label: string; title: string; categorySlug: string | null; group: string };
type StatusFilter = "" | "published" | "hidden" | "embedded" | "sign";
const MAX_UPLOAD_BYTES = 250 * 1024 * 1024;

/** Arabic names of the site's static pages; any page added later is listed by its path. */
const PAGE_NAMES: Record<string, string> = {
  "/": "الصفحة الرئيسية (العنوان الرئيسي)",
  "/#categories": "الصفحة الرئيسية — «اكتشف أبواب المعرفة»",
  "/#topics": "الصفحة الرئيسية — «زادك من المعرفة»",
  "/#daily": "الصفحة الرئيسية — «آيةٌ تضيء يومك»",
  "/sections": "صفحة أقسام الموقع",
  "/quran": "صفحة القرآن الكريم",
  "/quizzes": "صفحة المسابقات",
  "/search": "صفحة البحث",
  "/favorites": "صفحة المفضلة",
  "/contact": "صفحة التواصل",
  "/admission": "صفحة القبول والتسجيل",
  "/sign-language": "صفحة فيديوهات لغة الإشارة",
};
const PRIVATE_PAGES = /^\/(admin|account|login|reset-password)(\/|$)/;

type SurahInfo = { id: number; name: string; total_verses: number };

function buildTargets(
  categories: Category[],
  posts: Post[],
  quizzes: { id: string; title: string; category_slug: string | null }[],
  surahs: SurahInfo[],
  sitePaths: string[],
): Target[] {
  const sectionName = (slug: string | null) => categories.find((category) => category.slug === slug)?.name ?? "";
  const pages = [...new Set(["/", "/#categories", "/#topics", "/#daily", ...sitePaths])]
    .filter((path) => !path.includes("$") && !PRIVATE_PAGES.test(path))
    .map((path) => ({
      value: `page:${path}`,
      label: PAGE_NAMES[path] ?? `صفحة ${path}`,
      title: pageAnchor(path),
      categorySlug: null,
      group: "صفحات الموقع",
    }));
  const sections = categories.map((category) => ({
    value: `category:${category.slug}`,
    label: `قسم: ${category.name}`,
    title: category.name,
    categorySlug: category.slug,
    group: "الأقسام",
  }));
  const lessonPosts = posts.filter((post) => isLesson(post) && Boolean(post.category_slug));
  const lessons = lessonPosts.map((post) => ({
    value: `content:${post.id}`,
    label: `درس: ${post.title}${sectionName(post.category_slug) ? ` — ${sectionName(post.category_slug)}` : ""}`,
    title: post.title,
    categorySlug: post.category_slug!,
    group: "الدروس والموضوعات",
  }));
  const paragraphs = lessonPosts.flatMap((post) =>
    lessonParagraphs(post.body).map((paragraph, index) => ({
      value: `para:${post.id}:${index}`,
      label: `فقرة ${index + 1} من «${post.title}»: ${paragraph.slice(0, 70)}${paragraph.length > 70 ? "…" : ""}`,
      title: paragraphAnchor(post.id, paragraph),
      categorySlug: post.category_slug!,
      group: "فقرات داخل الدروس",
    })),
  );
  const quizTargets = quizzes.map((quiz) => ({
    value: `quiz:${quiz.id}`,
    label: `مسابقة: ${quiz.title}`,
    title: quizAnchor(quiz.id),
    categorySlug: quiz.category_slug,
    group: "المسابقات",
  }));
  const surahTargets = surahs.map((surah) => ({
    value: `quran:${surah.id}`,
    label: `سورة ${surah.name} (${surah.id})`,
    title: surahAnchor(surah.id),
    categorySlug: "quran",
    group: "القرآن الكريم والتفسير",
  }));
  return [...pages, ...sections, ...lessons, ...paragraphs, ...quizTargets, ...surahTargets];
}

/** The form value for an existing video's place, plus the verse/tafsir part for Qur'an anchors. */
function targetValueForEntry(entry: VideoEntry, posts: Post[]): { value: string; verse: number; tafsir: boolean } {
  const source = entry.post.source;
  if (entry.type === "standalone" && isAnchorSource(source)) {
    const [kind, ...rest] = source.slice(1).split(":");
    if (kind === "page") return { value: `page:${rest.join(":")}`, verse: 0, tafsir: false };
    if (kind === "quiz") return { value: `quiz:${rest[0]}`, verse: 0, tafsir: false };
    if (kind === "quran" || kind === "tafsir")
      return { value: `quran:${rest[0]}`, verse: Number(rest[1] ?? 0), tafsir: kind === "tafsir" };
    if (kind === "para") {
      const lesson = posts.find((post) => post.id === rest[0]);
      const index = lesson ? lessonParagraphs(lesson.body).findIndex((p) => paragraphAnchor(lesson.id, p) === source) : -1;
      return { value: index >= 0 ? `para:${rest[0]}:${index}` : "", verse: 0, tafsir: false };
    }
  }
  if (entry.lessonId && entry.type === "standalone") return { value: `content:${entry.lessonId}`, verse: 0, tafsir: false };
  return { value: entry.categorySlug ? `category:${entry.categorySlug}` : "", verse: 0, tafsir: false };
}

function formatDate(value: string | null) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleDateString("ar-EG", { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return value.slice(0, 10);
  }
}

async function uploadToStorage(file: File, kind: "video" | "cover") {
  if (kind === "video" && !file.type.startsWith("video/")) throw new Error("اختر ملف فيديو صالحاً.");
  if (kind === "cover" && !file.type.startsWith("image/")) throw new Error("اختر صورة صالحة.");
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("الحد الأقصى لحجم الملف 250 ميجابايت.");
  const extension = file.name.split(".").pop()?.toLowerCase() || (kind === "video" ? "mp4" : "jpg");
  const path = `videos/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from("site-media")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error("تعذّر رفع الملف. تأكد من صلاحية التخزين وحجم الملف المسموح به.");
  return path;
}

export function AdminVideoManager({ openNewOnLoad = false }: { openNewOnLoad?: boolean }) {
  const queryClient = useQueryClient();
  const getAdminLibrary = useServerFn(getAdminVideoLibrary);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-video-library"],
    queryFn: () => getAdminLibrary({ data: {} }),
    staleTime: 30000,
  });

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  // add / edit form
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<VideoEntry | null>(null);
  const [targetValue, setTargetValue] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [coverPath, setCoverPath] = useState("");
  const [isPublished, setIsPublished] = useState(true);
  const [isSignLanguage, setIsSignLanguage] = useState(false);
  const [uploadedThisForm, setUploadedThisForm] = useState<string[]>([]);

  // dialogs
  const [previewEntry, setPreviewEntry] = useState<VideoEntry | null>(null);
  const [replaceEntry, setReplaceEntry] = useState<VideoEntry | null>(null);
  const [replaceUrl, setReplaceUrl] = useState("");
  const [moveEntries, setMoveEntries] = useState<VideoEntry[]>([]);
  const [moveTarget, setMoveTarget] = useState("");
  const [moveSearch, setMoveSearch] = useState("");
  const [autoOpened, setAutoOpened] = useState(false);

  const posts = data?.posts ?? [];
  const categories = data?.categories ?? [];
  const quizzes = data?.quizzes ?? [];
  const router = useRouter();
  const sitePaths = useMemo(() => Object.keys(router.routesByPath), [router]);
  const { data: surahs = [] } = useQuery({
    queryKey: ["quran-surah-names"],
    queryFn: async () => {
      const { data: rows, error } = await supabase.from("quran_surahs").select("id,name,total_verses").order("id");
      if (error) throw error;
      return (rows ?? []) as SurahInfo[];
    },
    staleTime: Infinity,
  });
  const surahName = useCallback((id: number) => surahs.find((surah) => surah.id === id)?.name ?? "", [surahs]);
  const entries = useMemo(
    () => collectVideoLibrary(posts, categories, { quizzes, surahName }),
    [posts, categories, quizzes, surahName],
  );
  const targets = useMemo(
    () => buildTargets(categories, posts, quizzes, surahs, sitePaths),
    [categories, posts, quizzes, surahs, sitePaths],
  );
  const [targetSearch, setTargetSearch] = useState("");
  const [verse, setVerse] = useState(0);
  const [tafsir, setTafsir] = useState(false);
  /** Resolves a chosen place; for a surah, the verse number and «التفسير» narrow it to one verse. */
  const targetFor = (value: string, verseNumber = 0, isTafsir = false): Target | null => {
    const target = targets.find((item) => item.value === value) ?? null;
    if (!target || !value.startsWith("quran:") || !verseNumber) return target;
    const surahId = Number(value.slice("quran:".length));
    return {
      ...target,
      title: isTafsir ? tafsirAnchor(surahId, verseNumber) : verseAnchor(surahId, verseNumber),
      categorySlug: isTafsir ? "tafsir" : "quran",
    };
  };
  /** Every place on the site where the same video (same link or file) appears. */
  const placesOf = (entry: VideoEntry) =>
    entries.filter((other) => other.videoUrl === entry.videoUrl).map((other) => other.placement);

  const filtered = entries.filter((entry) => {
    if (categoryFilter && entry.categorySlug !== categoryFilter) return false;
    if (statusFilter === "published" && !(entry.type === "standalone" && entry.published)) return false;
    if (statusFilter === "hidden" && entry.published) return false;
    if (statusFilter === "embedded" && entry.type !== "embedded") return false;
    if (statusFilter === "sign" && !entry.signLanguage) return false;
    if (!search.trim()) return true;
    return normalizeArabic(`${entry.title} ${entry.lessonTitle} ${entry.categoryName} ${entry.placement}`).includes(
      normalizeArabic(search),
    );
  });
  const selectedEntries = entries.filter((entry) => selected.has(entry.key));
  const allFilteredSelected = filtered.length > 0 && filtered.every((entry) => selected.has(entry.key));

  useEffect(() => {
    if (!openNewOnLoad || autoOpened || !data) return;
    setAutoOpened(true);
    openNewForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openNewOnLoad, autoOpened, data]);

  // Drop selections that no longer exist after a refresh.
  useEffect(() => {
    setSelected((current) => {
      const keys = new Set(entries.map((entry) => entry.key));
      const next = new Set([...current].filter((key) => keys.has(key)));
      return next.size === current.size ? current : next;
    });
  }, [entries]);

  if (isLoading) return <Empty>جارٍ تحميل مكتبة الفيديوهات...</Empty>;
  if (isError || !data)
    return <Empty>تعذّر تحميل المكتبة. حدّث الصفحة أو تحقق من صلاحية المسؤول.</Empty>;

  const notify = (text: string, error = false) => setMessage({ text, error });

  async function refreshAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["library"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-video-library"] }),
    ]);
    await refetch();
  }

  /** Remove stored files that no other post still references. */
  async function removeUnusedFiles(paths: string[], ignorePostIds: string[]) {
    const stored = [...new Set(paths.filter(isStoredPath))];
    const stillUsed = new Set(
      posts
        .filter((post) => !ignorePostIds.includes(post.id))
        .flatMap((post) => [post.video_url, post.image_path]),
    );
    const removable = stored.filter((path) => !stillUsed.has(path));
    if (removable.length) await supabase.storage.from("site-media").remove(removable);
  }

  function resetForm() {
    setEditing(null);
    setTitle("");
    setDescription("");
    setVideoUrl("");
    setCoverPath("");
    setIsPublished(true);
    setIsSignLanguage(false);
    setUploadedThisForm([]);
  }

  function openNewForm() {
    resetForm();
    setTargetValue("");
    setVerse(0);
    setTafsir(false);
    setTargetSearch("");
    setMessage(null);
    setFormOpen(true);
  }

  function openEditForm(entry: VideoEntry) {
    resetForm();
    setEditing(entry);
    const place = targetValueForEntry(entry, posts);
    setTargetValue(place.value);
    setVerse(place.verse);
    setTafsir(place.tafsir);
    setTitle(entry.title);
    setDescription(entry.type === "standalone" ? entry.post.description : "");
    setVideoUrl(entry.videoUrl);
    setCoverPath(entry.type === "standalone" ? entry.imagePath : "");
    setIsPublished(entry.published);
    setIsSignLanguage(entry.signLanguage);
    setMessage(null);
    setFormOpen(true);
  }

  async function closeForm() {
    // Clean up files uploaded in a form that was never saved.
    if (uploadedThisForm.length) await removeUnusedFiles(uploadedThisForm, []);
    resetForm();
    setFormOpen(false);
  }

  async function handleFormUpload(file: File, kind: "video" | "cover") {
    setBusy(true);
    setMessage(null);
    try {
      const path = await uploadToStorage(file, kind);
      setUploadedThisForm((current) => [...current, path]);
      if (kind === "video") setVideoUrl(path);
      else setCoverPath(path);
      notify(kind === "video" ? "تم رفع ملف الفيديو. اضغط «حفظ» لتثبيته." : "تم رفع الصورة المصغرة.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذّر رفع الملف.", true);
    } finally {
      setBusy(false);
    }
  }

  async function saveForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = videoUrl.trim();
    if (!url) return notify("أدخل رابط الفيديو أو ارفع ملف فيديو.", true);
    if (url.startsWith("http") && !/^https:\/\//i.test(url))
      return notify("استخدم رابطاً آمناً يبدأ بـ https://", true);

    setBusy(true);
    setMessage(null);
    try {
      if (editing?.type === "embedded") {
        // A lesson's own video: only the link changes; the lesson title stays exactly as it is.
        const previous = editing.videoUrl;
        const { error } = await supabase.from("posts").update({ video_url: url }).eq("id", editing.post.id);
        if (error) throw error;
        if (previous !== url) await removeUnusedFiles([previous], [editing.post.id]);
      } else {
        const target = targetFor(targetValue, verse, tafsir);
        if (!target) throw new Error("اختر المكان الذي يظهر فيه الفيديو في الموقع.");
        if (targetValue.startsWith("quran:") && verse) {
          const total = surahs.find((surah) => `quran:${surah.id}` === targetValue)?.total_verses ?? 0;
          if (total && verse > total) throw new Error(`هذه السورة ${total} آية فقط.`);
        }
        if (!title.trim()) throw new Error("أدخل اسم الفيديو.");
        if (!coverPath && !videoThumbnail(url))
          throw new Error("ارفع صورة مصغرة للفيديو (أو استخدم رابط YouTube لتُجلب صورته تلقائياً).");
        const values = {
          title: title.trim(),
          description: description.trim(),
          source: target.title,
          category_slug: target.categorySlug,
          kind: isPublished ? "video" : "video_hidden",
          image_path: coverPath,
          video_url: url,
          source_url: isSignLanguage ? SIGN_LANGUAGE_MARK : "",
        };
        if (editing) {
          const { error } = await supabase.from("posts").update(values).eq("id", editing.post.id);
          if (error) throw error;
          await removeUnusedFiles(
            [editing.post.video_url, editing.post.image_path].filter(
              (path) => path !== values.video_url && path !== values.image_path,
            ),
            [editing.post.id],
          );
        } else {
          const { error } = await supabase
            .from("posts")
            .insert({ ...values, body: "" });
          if (error) throw error;
        }
      }
      setUploadedThisForm([]);
      resetForm();
      setFormOpen(false);
      notify(editing ? "تم حفظ التعديلات، وتظهر الآن في الموقع." : "تمت إضافة الفيديو إلى مكتبة الموقع.");
      await refreshAll();
    } catch (error) {
      notify(
        error instanceof Error && error.message
          ? error.message
          : "تعذّر الحفظ. تحقق من صلاحية المسؤول في قاعدة البيانات.",
        true,
      );
    } finally {
      setBusy(false);
    }
  }

  async function replaceVideo(entry: VideoEntry, newUrl: string) {
    const url = newUrl.trim();
    if (!url) return notify("أدخل الرابط الجديد أو ارفع ملفاً.", true);
    if (url.startsWith("http") && !/^https:\/\//i.test(url))
      return notify("استخدم رابطاً آمناً يبدأ بـ https://", true);
    setBusy(true);
    try {
      // Only the video changes; name, lesson and section stay as they are.
      const { error } = await supabase.from("posts").update({ video_url: url }).eq("id", entry.post.id);
      if (error) throw error;
      if (entry.videoUrl !== url) await removeUnusedFiles([entry.videoUrl], [entry.post.id]);
      setReplaceEntry(null);
      setReplaceUrl("");
      notify(`تم استبدال فيديو «${entry.title}» مع الاحتفاظ باسمه ومكانه.`);
      await refreshAll();
    } catch {
      notify("تعذّر استبدال الفيديو.", true);
    } finally {
      setBusy(false);
    }
  }

  async function moveOne(entry: VideoEntry, target: Target) {
    if (entry.type === "standalone") {
      const { error } = await supabase
        .from("posts")
        .update({ source: target.title, category_slug: target.categorySlug })
        .eq("id", entry.post.id);
      if (error) throw error;
      return;
    }
    // A lesson's own video becomes a library video linked to the new place.
    // The lesson itself (title, text) is never renamed.
    const { error: insertError } = await supabase.from("posts").insert({
      title: entry.title,
      description: "",
      body: "",
      source: target.title,
      source_url: "",
      category_slug: target.categorySlug,
      kind: "video",
      image_path: "",
      video_url: entry.videoUrl,
    });
    if (insertError) throw insertError;
    const { error } = await supabase.from("posts").update({ video_url: "" }).eq("id", entry.post.id);
    if (error) throw error;
  }

  async function runMove() {
    const target = targetFor(moveTarget);
    if (!target) return notify("اختر القسم أو الدرس الجديد.", true);
    setBusy(true);
    let done = 0;
    for (const entry of moveEntries) {
      try {
        await moveOne(entry, target);
        done += 1;
      } catch {
        // keep going; reported below
      }
    }
    setBusy(false);
    setMoveEntries([]);
    setMoveTarget("");
    setSelected(new Set());
    notify(
      done === moveEntries.length
        ? `تم نقل ${done} فيديو إلى «${target.label}».`
        : `تم نقل ${done} من ${moveEntries.length}. تعذّر نقل الباقي.`,
      done !== moveEntries.length,
    );
    await refreshAll();
  }

  async function deleteOne(entry: VideoEntry) {
    if (entry.type === "standalone") {
      const { error } = await supabase.from("posts").delete().eq("id", entry.post.id);
      if (error) throw error;
      await removeUnusedFiles([entry.post.video_url, entry.post.image_path], [entry.post.id]);
    } else {
      // Remove only the video from the lesson; the lesson stays.
      const { error } = await supabase.from("posts").update({ video_url: "" }).eq("id", entry.post.id);
      if (error) throw error;
      await removeUnusedFiles([entry.videoUrl], [entry.post.id]);
    }
  }

  async function runDelete(list: VideoEntry[]) {
    if (!list.length) return;
    const names = list.length === 1 ? `«${list[0]!.title}»` : `${list.length} فيديو`;
    if (!confirm(`هل تريد حذف ${names} نهائياً؟ لن يُحذف أي درس، فقط الفيديو.`)) return;
    setBusy(true);
    let done = 0;
    for (const entry of list) {
      try {
        await deleteOne(entry);
        done += 1;
      } catch {
        // reported below
      }
    }
    setBusy(false);
    setSelected(new Set());
    notify(
      done === list.length ? `تم حذف ${done} فيديو.` : `تم حذف ${done} من ${list.length}. تعذّر حذف الباقي.`,
      done !== list.length,
    );
    await refreshAll();
  }

  async function setPublished(list: VideoEntry[], publish: boolean) {
    const standalone = list.filter((entry) => entry.type === "standalone");
    if (!standalone.length) return notify("فيديوهات الدروس تظهر دائماً مع الدرس، ولا يمكن إخفاؤها منفردة.", true);
    setBusy(true);
    const { error } = await supabase
      .from("posts")
      .update({ kind: publish ? "video" : "video_hidden" })
      .in(
        "id",
        standalone.map((entry) => entry.post.id),
      );
    setBusy(false);
    if (error) return notify("تعذّر تغيير حالة النشر.", true);
    setSelected(new Set());
    notify(publish ? `تم نشر ${standalone.length} فيديو للزوار.` : `تم إخفاء ${standalone.length} فيديو عن الزوار.`);
    await refreshAll();
  }

  const toggleSelected = (key: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const stats = {
    total: entries.length,
    published: entries.filter((entry) => entry.type === "standalone" && entry.published).length,
    hidden: entries.filter((entry) => !entry.published).length,
    embedded: entries.filter((entry) => entry.type === "embedded").length,
  };
  const editingEmbedded = editing?.type === "embedded";

  return (
    <section className="vlib" aria-labelledby="vlib-title">
      <header className="vlib-header">
        <div>
          <span className="vlib-kicker">لوحة المسؤول · إدارة مكتبة الفيديوهات</span>
          <h1 id="vlib-title">مكتبة فيديوهات الموقع</h1>
          <p>كل فيديو في «كلية التربية النوعية» في مكان واحد، مرتبط بالدرس والقسم الذي يظهر فيه. أي تعديل هنا يظهر فوراً في الموقع.</p>
        </div>
        <Button className="vlib-add" onClick={openNewForm} disabled={busy}>
          ➕ إضافة فيديو جديد
        </Button>
      </header>

      <div className="vlib-stats">
        <div><strong>{stats.total}</strong><span>إجمالي الفيديوهات</span></div>
        <div><strong>{stats.published}</strong><span>منشور في المكتبة</span></div>
        <div><strong>{stats.embedded}</strong><span>داخل الدروس</span></div>
        <div><strong>{stats.hidden}</strong><span>مخفي</span></div>
      </div>

      <div className="vlib-toolbar">
        <label className="vlib-search">
          <Search aria-hidden="true" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث باسم الفيديو أو الدرس أو مكان ظهوره..."
            aria-label="البحث باسم الفيديو أو الدرس"
          />
        </label>
        <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} aria-label="تصفية حسب القسم">
          <option value="">كل الأقسام</option>
          {categories.map((category) => (
            <option key={category.slug} value={category.slug}>{category.name}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)} aria-label="تصفية حسب الحالة">
          <option value="">كل الحالات</option>
          <option value="published">منشور</option>
          <option value="hidden">مخفي</option>
          <option value="embedded">داخل الدروس</option>
          <option value="sign">🤟 لغة الإشارة</option>
        </select>
      </div>

      {message && (
        <p className={message.error ? "form-error vlib-message" : "form-success vlib-message"} role="status">
          {message.text}
        </p>
      )}

      {selectedEntries.length > 0 && (
        <div className="vlib-bulk" role="region" aria-label="إجراءات الفيديوهات المحددة">
          <strong><CheckSquare aria-hidden="true" /> {selectedEntries.length} محدد</strong>
          <div>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void setPublished(selectedEntries, true)}><Eye /> نشر</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void setPublished(selectedEntries, false)}><EyeOff /> إخفاء</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { setMoveEntries(selectedEntries); setMoveTarget(""); }}><FolderInput /> نقل</Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => void runDelete(selectedEntries)}><Trash2 /> حذف المحدد</Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>إلغاء التحديد</Button>
          </div>
        </div>
      )}

      {formOpen && (
        <form className="vlib-form" onSubmit={saveForm}>
          <div className="vlib-form-head">
            <h2>{editing ? "تعديل الفيديو" : "إضافة فيديو جديد"}</h2>
            <Button type="button" variant="ghost" size="icon" onClick={() => void closeForm()} aria-label="إغلاق"><X /></Button>
          </div>
          {editingEmbedded && (
            <p className="vlib-note">
              هذا الفيديو جزء من الدرس «{editing.lessonTitle}». يمكن تعديل رابطه هنا دون المساس باسم الدرس.
              لنقله إلى مكان آخر استخدم زر «نقل».
            </p>
          )}
          <div className="vlib-form-grid">
            {!editingEmbedded && (
              <>
                <div className="field vlib-span">
                  <label htmlFor="vlib-target">مكان ظهور الفيديو في الموقع</label>
                  <TargetSelect
                    id="vlib-target"
                    targets={targets}
                    value={targetValue}
                    onChange={(value) => {
                      setTargetValue(value);
                      if (!value.startsWith("quran:")) {
                        setVerse(0);
                        setTafsir(false);
                      }
                    }}
                    search={targetSearch}
                    onSearch={setTargetSearch}
                  />
                  {targetValue.startsWith("quran:") && (
                    <div className="vlib-verse">
                      <label htmlFor="vlib-verse">رقم الآية (اتركه 0 ليظهر بجوار اسم السورة)</label>
                      <input
                        id="vlib-verse"
                        type="number"
                        min={0}
                        max={286}
                        value={verse}
                        onChange={(event) => setVerse(Math.max(0, Number(event.target.value) || 0))}
                      />
                      {verse > 0 && (
                        <label className="vlib-check" htmlFor="vlib-tafsir">
                          <input id="vlib-tafsir" type="checkbox" checked={tafsir} onChange={(event) => setTafsir(event.target.checked)} />
                          بجوار تفسير الآية (بدلاً من نص الآية)
                        </label>
                      )}
                    </div>
                  )}
                  <small className="text-muted-foreground">
                    يظهر زر «▶ Play Video» بجوار هذا المكان فقط. ابحث باسم الصفحة أو القسم أو الدرس أو نص الفقرة أو السورة.
                  </small>
                </div>
                <div className="field">
                  <label htmlFor="vlib-title-input">اسم الفيديو</label>
                  <input id="vlib-title-input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} required />
                </div>
                <div className="field vlib-span">
                  <label htmlFor="vlib-description">وصف الفيديو (اختياري)</label>
                  <textarea id="vlib-description" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
                </div>
              </>
            )}
            <div className="field vlib-span">
              <label htmlFor="vlib-url">رابط الفيديو</label>
              <input
                id="vlib-url"
                dir="ltr"
                value={videoUrl}
                onChange={(event) => setVideoUrl(event.target.value)}
                placeholder="https://www.youtube.com/watch?v=... أو ارفع ملفاً"
              />
            </div>
            <div className="field">
              <label><Upload className="inline size-4" /> أو ارفع ملف فيديو من جهازك</label>
              <input
                type="file"
                accept="video/mp4,video/webm,video/ogg,video/quicktime"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleFormUpload(file, "video");
                  event.currentTarget.value = "";
                }}
              />
            </div>
            {!editingEmbedded && (
              <div className="field">
                <label><Upload className="inline size-4" /> الصورة المصغرة</label>
                <input
                  type="file"
                  accept="image/*"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleFormUpload(file, "cover");
                    event.currentTarget.value = "";
                  }}
                />
                <CoverPreview path={coverPath} videoUrl={videoUrl} />
              </div>
            )}
            {!editingEmbedded && (
              <label className="vlib-check vlib-span" htmlFor="vlib-published">
                <input id="vlib-published" type="checkbox" checked={isPublished} onChange={(event) => setIsPublished(event.target.checked)} />
                نشر الفيديو للزوار (أزل العلامة لحفظه مخفياً)
              </label>
            )}
            {!editingEmbedded && (
              <label className="vlib-check vlib-span" htmlFor="vlib-sign">
                <input id="vlib-sign" type="checkbox" checked={isSignLanguage} onChange={(event) => setIsSignLanguage(event.target.checked)} />
                🤟 فيديو بلغة الإشارة (يظهر أيضاً في صفحة «فيديوهات لغة الإشارة»)
              </label>
            )}
          </div>
          <div className="form-actions">
            <Button disabled={busy}><Save /> {busy ? "جارٍ الحفظ..." : "حفظ"}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void closeForm()}>إلغاء</Button>
          </div>
        </form>
      )}

      {filtered.length ? (
        <div className="vlib-table" role="table" aria-label="فيديوهات الموقع">
          <div className="vlib-row vlib-head" role="row">
            <span role="columnheader">
              <input
                type="checkbox"
                aria-label="تحديد كل الفيديوهات الظاهرة"
                checked={allFilteredSelected}
                onChange={() =>
                  setSelected((current) => {
                    const next = new Set(current);
                    if (allFilteredSelected) filtered.forEach((entry) => next.delete(entry.key));
                    else filtered.forEach((entry) => next.add(entry.key));
                    return next;
                  })
                }
              />
            </span>
            <span role="columnheader">الفيديو</span>
            <span role="columnheader">الدرس والقسم</span>
            <span role="columnheader">الرابط</span>
            <span role="columnheader">التاريخ</span>
            <span role="columnheader">الحالة</span>
            <span role="columnheader">إجراءات</span>
          </div>
          {filtered.map((entry) => (
            <div className={selected.has(entry.key) ? "vlib-row is-selected" : "vlib-row"} role="row" key={entry.key}>
              <span role="cell" className="vlib-select">
                <input
                  type="checkbox"
                  aria-label={`تحديد ${entry.title}`}
                  checked={selected.has(entry.key)}
                  onChange={() => toggleSelected(entry.key)}
                />
              </span>
              <span role="cell" className="vlib-video">
                <button type="button" className="vlib-thumb" onClick={() => setPreviewEntry(entry)} aria-label={`معاينة ${entry.title}`}>
                  <EntryThumbnail entry={entry} />
                  <span className="vlib-thumb-play"><Play /></span>
                </button>
                <span className="min-w-0">
                  <strong className="vlib-name">{entry.title}</strong>
                  <small className="vlib-placement">{entry.placement}</small>
                  {placesOf(entry).length > 1 && (
                    <details className="vlib-places">
                      <summary>يظهر في {placesOf(entry).length} أماكن</summary>
                      <ul>{placesOf(entry).map((place, index) => <li key={index}>{place}</li>)}</ul>
                    </details>
                  )}
                  {entry.signLanguage && <small className="video-status is-sign">🤟 لغة الإشارة</small>}
                </span>
              </span>
              <span role="cell" className="vlib-lesson">
                <span>{entry.lessonTitle || <em className="text-muted-foreground">بدون درس محدد</em>}</span>
                <small>{entry.categoryName || "قسم غير محدد"}</small>
              </span>
              <span role="cell" className="vlib-link">
                {isStoredPath(entry.videoUrl) ? (
                  <span title={entry.videoUrl}><Film aria-hidden="true" /> ملف مرفوع</span>
                ) : (
                  <a href={entry.videoUrl} target="_blank" rel="noreferrer" dir="ltr" title={entry.videoUrl}>
                    <Link2 aria-hidden="true" /> {entry.videoUrl.replace(/^https?:\/\/(www\.)?/, "").slice(0, 28)}
                  </a>
                )}
              </span>
              <span role="cell" className="vlib-dates">
                <small>أُضيف: {formatDate(entry.createdAt)}</small>
                {entry.updatedAt && <small>عُدّل: {formatDate(entry.updatedAt)}</small>}
              </span>
              <span role="cell">
                {entry.type === "embedded" ? (
                  <small className="video-status is-lesson">داخل الدرس</small>
                ) : (
                  <small className={entry.published ? "video-status is-published" : "video-status is-hidden"}>
                    {entry.published ? "منشور" : "مخفي"}
                  </small>
                )}
              </span>
              <span role="cell" className="vlib-actions">
                <Button size="icon" variant="ghost" title="فتح مكان ظهوره في الموقع" asChild>
                  <a href={entry.pagePath} target="_blank" rel="noreferrer" aria-label={`فتح مكان ظهور ${entry.title}`}><ExternalLink /></a>
                </Button>
                <Button size="icon" variant="ghost" title="تعديل" disabled={busy} onClick={() => openEditForm(entry)}><Pencil /></Button>
                <Button size="icon" variant="ghost" title="استبدال الفيديو" disabled={busy} onClick={() => { setReplaceEntry(entry); setReplaceUrl(""); }}><RefreshCw /></Button>
                <Button size="icon" variant="ghost" title="نقل إلى قسم أو درس آخر" disabled={busy} onClick={() => { setMoveEntries([entry]); setMoveTarget(targetValueForEntry(entry, posts).value); }}><FolderInput /></Button>
                {entry.type === "standalone" && (
                  <Button size="icon" variant="ghost" title={entry.published ? "إخفاء" : "نشر"} disabled={busy} onClick={() => void setPublished([entry], !entry.published)}>
                    {entry.published ? <EyeOff /> : <Eye />}
                  </Button>
                )}
                <Button size="icon" variant="ghost" className="vlib-danger" title="حذف" disabled={busy} onClick={() => void runDelete([entry])}><Trash2 /></Button>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <Empty>
          {search || categoryFilter || statusFilter
            ? "لا توجد فيديوهات تطابق البحث."
            : "لا توجد فيديوهات في الموقع حتى الآن. استخدم «إضافة فيديو جديد»."}
        </Empty>
      )}

      <Dialog open={Boolean(previewEntry)} onOpenChange={(open) => !open && setPreviewEntry(null)}>
        <DialogContent className="video-dialog">
          <DialogTitle className="pr-8">{previewEntry?.title}</DialogTitle>
          <DialogDescription>{previewEntry?.placement}</DialogDescription>
          {previewEntry && <VideoPlayer post={{ ...previewEntry.post, video_url: previewEntry.videoUrl, title: previewEntry.title }} />}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(replaceEntry)} onOpenChange={(open) => !open && setReplaceEntry(null)}>
        <DialogContent>
          <DialogTitle className="pr-8">استبدال الفيديو</DialogTitle>
          <DialogDescription>
            سيُستبدل ملف أو رابط «{replaceEntry?.title}» فقط، ويبقى اسمه ومكانه في الموقع كما هما.
          </DialogDescription>
          <div className="field">
            <label htmlFor="vlib-replace-url">الرابط الجديد</label>
            <input id="vlib-replace-url" dir="ltr" value={replaceUrl} onChange={(event) => setReplaceUrl(event.target.value)} placeholder="https://..." />
          </div>
          <div className="field">
            <label><Upload className="inline size-4" /> أو ارفع ملف الفيديو الجديد</label>
            <input
              type="file"
              accept="video/mp4,video/webm,video/ogg,video/quicktime"
              disabled={busy}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.currentTarget.value = "";
                if (!file || !replaceEntry) return;
                setBusy(true);
                try {
                  const path = await uploadToStorage(file, "video");
                  setBusy(false);
                  await replaceVideo(replaceEntry, path);
                } catch (error) {
                  setBusy(false);
                  notify(error instanceof Error ? error.message : "تعذّر رفع الملف.", true);
                }
              }}
            />
          </div>
          <div className="form-actions">
            <Button disabled={busy || !replaceUrl.trim()} onClick={() => replaceEntry && void replaceVideo(replaceEntry, replaceUrl)}>
              <RefreshCw /> {busy ? "جارٍ الاستبدال..." : "استبدال بالرابط"}
            </Button>
            <Button variant="outline" onClick={() => setReplaceEntry(null)}>إلغاء</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={moveEntries.length > 0} onOpenChange={(open) => !open && setMoveEntries([])}>
        <DialogContent>
          <DialogTitle className="pr-8">نقل {moveEntries.length > 1 ? `${moveEntries.length} فيديو` : "الفيديو"}</DialogTitle>
          <DialogDescription>
            اختر القسم أو الدرس الجديد. تبقى أسماء الفيديوهات والدروس كما هي.
          </DialogDescription>
          <div className="field">
            <label htmlFor="vlib-move-target">المكان الجديد</label>
            <TargetSelect
              id="vlib-move-target"
              targets={targets}
              value={moveTarget}
              onChange={setMoveTarget}
              search={moveSearch}
              onSearch={setMoveSearch}
            />
          </div>
          <div className="form-actions">
            <Button disabled={busy || !moveTarget} onClick={() => void runMove()}><FolderInput /> نقل</Button>
            <Button variant="outline" onClick={() => setMoveEntries([])}>إلغاء</Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function EntryThumbnail({ entry }: { entry: VideoEntry }) {
  const stored = useMediaUrl(entry.imagePath);
  const url = stored || videoThumbnail(entry.videoUrl) || "";
  return url ? <img src={url} alt="" loading="lazy" /> : <Film aria-hidden="true" />;
}

function CoverPreview({ path, videoUrl }: { path: string; videoUrl: string }) {
  const stored = useMediaUrl(path);
  const url = stored || videoThumbnail(videoUrl) || "";
  if (!url) return null;
  return <img className="vlib-cover-preview" src={url} alt="معاينة الصورة المصغرة" />;
}

/** Searchable, grouped list of every place a video can be linked to. */
function TargetSelect({
  id,
  targets,
  value,
  onChange,
  search,
  onSearch,
}: {
  id: string;
  targets: Target[];
  value: string;
  onChange: (value: string) => void;
  search: string;
  onSearch: (value: string) => void;
}) {
  const term = normalizeArabic(search);
  const shown = targets.filter((target) => target.value === value || !term || normalizeArabic(target.label).includes(term));
  const groups = [...new Set(shown.map((target) => target.group))];
  return (
    <div className="vlib-target-picker">
      <input
        type="search"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        placeholder="ابحث عن المكان: صفحة، قسم، درس، فقرة، مسابقة، سورة..."
        aria-label="البحث عن مكان ظهور الفيديو"
      />
      <select id={id} required value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">اختر المكان ({shown.length})</option>
        {groups.map((group) => (
          <optgroup key={group} label={group}>
            {shown
              .filter((target) => target.group === group)
              .map((target) => (
                <option key={target.value} value={target.value}>{target.label}</option>
              ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
