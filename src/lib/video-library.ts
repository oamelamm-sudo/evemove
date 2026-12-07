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

export function collectVideoLibrary(posts: Post[], categories: Category[]): VideoEntry[] {
  const categoryName = (slug: string | null) =>
    categories.find((category) => category.slug === slug)?.name ?? "";
  const entries: VideoEntry[] = [];
  for (const post of posts) {
    if (isVideoRecord(post)) {
      const lesson = findLinkedLesson(post, posts);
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
        placement: lesson
          ? `بجوار عنوان الدرس «${lesson.title}» ومكتبة «شاهد الفيديو»`
          : linkedToSection
            ? `صفحة قسم «${sectionName}» ومكتبة «شاهد الفيديو»`
            : "مكتبة «شاهد الفيديو»",
        pagePath: lesson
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
  const rest = posts.filter(
    (post) =>
      playable(post) &&
      post.category_slug === category.slug &&
      (isLesson(post) || (post.kind === "video" && !direct.includes(post))),
  );
  return [...direct, ...rest];
}

export const isStoredPath = (value: string) => Boolean(value) && !/^https?:\/\//i.test(value);
