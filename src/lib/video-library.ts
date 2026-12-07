import type { Database } from "@/integrations/supabase/types";

export type Post = Database["public"]["Tables"]["posts"]["Row"];
export type Category = Database["public"]["Tables"]["categories"]["Row"];

export const isVideoRecord = (post: Post) => post.kind === "video" || post.kind === "video_hidden";

/**
 * Sign-language videos: standalone video records whose (otherwise unused) source_url holds this marker.
 * The topic page only renders source_url when it starts with https://, so the marker is never shown.
 */
export const SIGN_LANGUAGE_MARK = "sign-language";
export const isSignLanguageVideo = (post: Post) => isVideoRecord(post) && post.source_url === SIGN_LANGUAGE_MARK;
export const isLesson = (post: Post) => !isVideoRecord(post);

/**
 * One entry of «مكتبة فيديوهات الموقع».
 * - "standalone": a row in posts with kind video/video_hidden, linked to a lesson or a section via
 *   (category_slug, source = exact lesson title or exact section name).
 * - "embedded": a lesson whose own video_url holds a video (added from the topics admin form).
 * Both live in the same persistent posts table, so every video on the site is listed.
 */
export type VideoEntry = {
  key: string;
  type: "standalone" | "embedded";
  post: Post;
  /** Video name exactly as shown on the site. */
  title: string;
  /** Exact title of the linked lesson, when the video belongs to a lesson. */
  lessonTitle: string;
  lessonId: string | null;
  categorySlug: string;
  categoryName: string;
  /** Human description of where the video appears. */
  placement: string;
  /** Site path of the page showing the video. */
  pagePath: string;
  videoUrl: string;
  imagePath: string;
  published: boolean;
  /** Marked as a sign-language video («فيديو بلغة الإشارة»). */
  signLanguage: boolean;
  createdAt: string;
  updatedAt: string | null;
};

function updatedAtOf(post: Post) {
  const value = (post as Post & { updated_at?: string | null }).updated_at;
  return typeof value === "string" && value ? value : null;
}

export function findLinkedLesson(video: Post, posts: Post[]) {
  if (!video.category_slug || !video.source) return null;
  return (
    posts.find(
      (post) => isLesson(post) && post.category_slug === video.category_slug && post.title === video.source,
    ) ?? null
  );
}

export function collectVideoLibrary(
  posts: Post[],
  categories: Category[],
  extra: { quizzes?: { id: string; title: string }[]; surahName?: (id: number) => string } = {},
): VideoEntry[] {
  const context = { posts, quizzes: extra.quizzes ?? [], ...(extra.surahName ? { surahName: extra.surahName } : {}) };
  const categoryName = (slug: string | null) =>
    categories.find((category) => category.slug === slug)?.name ?? "";
  const entries: VideoEntry[] = [];
  for (const post of posts) {
    if (isVideoRecord(post)) {
      const lesson = isAnchorSource(post.source) ? null : findLinkedLesson(post, posts);
      const anchor = isAnchorSource(post.source) ? describeAnchor(post.source, context) : null;
      const sectionName = categoryName(post.category_slug);
      const linkedToSection = !lesson && Boolean(sectionName) && post.source === sectionName;
      entries.push({
        key: `video:${post.id}`,
        type: "standalone",
        post,
        title: post.title,
        lessonTitle: lesson?.title ?? "",
        lessonId: lesson?.id ?? null,
        categorySlug: post.category_slug ?? "",
        categoryName: sectionName,
        placement: anchor
          ? `${anchor.label} ومكتبة «شاهد الفيديو»`
          : lesson
          ? `بجوار عنوان الدرس «${lesson.title}» ومكتبة «شاهد الفيديو»`
          : linkedToSection
            ? `صفحة قسم «${sectionName}» ومكتبة «شاهد الفيديو»`
            : "مكتبة «شاهد الفيديو»",
        pagePath: anchor
          ? anchor.path
          : lesson
          ? `/topic/${lesson.id}`
          : linkedToSection
            ? `/category/${post.category_slug}`
            : `/topic/${post.id}`,
        videoUrl: post.video_url,
        imagePath: post.image_path,
        published: post.kind === "video",
        signLanguage: isSignLanguageVideo(post),
        createdAt: post.created_at,
        updatedAt: updatedAtOf(post),
      });
    } else if (post.video_url.trim()) {
      entries.push({
        key: `embedded:${post.id}`,
        type: "embedded",
        post,
        title: post.title,
        lessonTitle: post.title,
        lessonId: post.id,
        categorySlug: post.category_slug ?? "",
        categoryName: categoryName(post.category_slug),
        placement: `داخل صفحة الدرس «${post.title}»`,
        pagePath: `/topic/${post.id}`,
        videoUrl: post.video_url,
        imagePath: post.image_path.endsWith(".pdf") ? "" : post.image_path,
        published: true,
        signLanguage: false,
        createdAt: post.created_at,
        updatedAt: updatedAtOf(post),
      });
    }
  }
  return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Published videos to play from the ▶ button beside a lesson title (its own video first). */
export function videosForLesson(lesson: Post, posts: Post[]): Post[] {
  const linked = posts.filter(
    (post) =>
      post.kind === "video" &&
      Boolean(post.video_url) &&
      post.category_slug === lesson.category_slug &&
      post.source === lesson.title,
  );
  return lesson.video_url.trim() ? [lesson, ...linked] : linked;
}

/** Published videos linked directly to a section (source = exact section name). */
export function videosForSection(category: Category, posts: Post[]): Post[] {
  return posts.filter(
    (post) =>
      post.kind === "video" &&
      Boolean(post.video_url) &&
      post.category_slug === category.slug &&
      post.source === category.name,
  );
}

/**
 * Every published video belonging to a section card: videos linked to the section itself first,
 * then videos linked to its lessons and videos stored inside its lessons.
 * The «شاهد الفيديو» section collects every published video on the site.
 */
export function allVideosInSection(category: Category, posts: Post[]): Post[] {
  const playable = (post: Post) => Boolean(post.video_url.trim());
  if (category.slug === "videos") {
    return posts.filter((post) => playable(post) && (post.kind === "video" || isLesson(post)));
  }
  const direct = videosForSection(category, posts);
  // Videos linked to a page or a quiz belong there, not to the section card.
  const otherPlace = (post: Post) => post.source.startsWith("@page:") || post.source.startsWith("@quiz:");
  const rest = posts.filter(
    (post) =>
      playable(post) &&
      !otherPlace(post) &&
      post.category_slug === category.slug &&
      (isLesson(post) || (post.kind === "video" && !direct.includes(post))),
  );
  return [...direct, ...rest];
}

export const isStoredPath = (value: string) => Boolean(value) && !/^https?:\/\//i.test(value);

/* ───────────────────────── Site-wide video anchors ─────────────────────────
 * Besides sections and lessons (category_slug + exact title, above), a video can be linked to any
 * other place on the site. Its `source` then holds an anchor that names that exact place:
 *   @page:/quran              a page (any static page of the site, present or future)
 *   @page:/#categories        a part of a page (home-page blocks)
 *   @quran:2                  a surah title in the Qur'an reader
 *   @quran:2:255              a verse
 *   @tafsir:2:255             the tafsir paragraph of a verse
 *   @quiz:<id>                a quiz (its card and its page title)
 *   @para:<lessonId>:<key>    one paragraph inside a lesson (key = start of the paragraph text)
 * The ▶ button only appears where a published video's anchor matches exactly.
 */
export const ANCHOR_PREFIX = "@";
export const isAnchorSource = (source: string | null | undefined) => Boolean(source?.startsWith(ANCHOR_PREFIX));

export const pageAnchor = (path: string) => `@page:${path}`;
export const surahAnchor = (surah: number) => `@quran:${surah}`;
export const verseAnchor = (surah: number, verse: number) => `@quran:${surah}:${verse}`;
export const tafsirAnchor = (surah: number, verse: number) => `@tafsir:${surah}:${verse}`;
export const quizAnchor = (quizId: string) => `@quiz:${quizId}`;

/** Paragraphs of a lesson body, exactly as written (one non-empty line = one paragraph). */
export function lessonParagraphs(body: string) {
  return body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}
function paragraphKey(paragraph: string) {
  return paragraph
    .normalize("NFD")
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
}
export const paragraphAnchor = (lessonId: string, paragraph: string) =>
  `@para:${lessonId}:${paragraphKey(paragraph)}`;

/** Published, playable videos linked to one anchor. */
export function videosForAnchor(anchor: string, posts: Post[]): Post[] {
  return posts.filter(
    (post) => post.kind === "video" && Boolean(post.video_url.trim()) && post.source === anchor,
  );
}

/** Human description and site path of an anchor (used by the admin library). */
export function describeAnchor(
  anchor: string,
  context: { posts: Post[]; quizzes: { id: string; title: string }[]; surahName?: (id: number) => string },
): { label: string; path: string } {
  const surah = (id: number) => context.surahName?.(id) || `رقم ${id}`;
  const [kind, ...rest] = anchor.slice(1).split(":");
  if (kind === "page") {
    const path = rest.join(":");
    const [route, part] = path.split("#");
    const blocks: Record<string, string> = {
      categories: "قسم «اكتشف أبواب المعرفة»",
      topics: "قسم «زادك من المعرفة»",
      daily: "قسم «آيةٌ تضيء يومك»",
    };
    const name = route === "/" ? "الصفحة الرئيسية" : `صفحة ${route}`;
    return { label: part ? `${name} — ${blocks[part] ?? part}` : `عنوان ${name}`, path: route || "/" };
  }
  if (kind === "quran") {
    const [s, v] = rest.map(Number);
    return v
      ? { label: `سورة ${surah(s!)} — بجوار الآية ${v}`, path: `/quran?surah=${s}&verse=${v}` }
      : { label: `عنوان سورة ${surah(s!)}`, path: `/quran?surah=${s}&verse=0` };
  }
  if (kind === "tafsir") {
    const [s, v] = rest.map(Number);
    return { label: `تفسير الآية ${v} من سورة ${surah(s!)}`, path: `/quran?surah=${s}&verse=${v}` };
  }
  if (kind === "quiz") {
    const quiz = context.quizzes.find((item) => item.id === rest[0]);
    return { label: `مسابقة «${quiz?.title ?? "محذوفة"}» (بطاقتها وعنوان صفحتها)`, path: `/quiz/${rest[0]}` };
  }
  if (kind === "para") {
    const lesson = context.posts.find((post) => post.id === rest[0]);
    const key = rest.slice(1).join(":");
    return {
      label: `فقرة «${key}…» في الدرس «${lesson?.title ?? "محذوف"}»`,
      path: `/topic/${rest[0]}`,
    };
  }
  return { label: anchor, path: "/" };
}
