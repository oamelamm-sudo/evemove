import { describe, expect, it } from "vitest";
import {
  collectVideoLibrary,
  describeAnchor,
  lessonParagraphs,
  pageAnchor,
  paragraphAnchor,
  quizAnchor,
  surahAnchor,
  tafsirAnchor,
  verseAnchor,
  videosForAnchor,
  videosForLesson,
  type Post,
} from "@/lib/video-library";

const base: Post = {
  id: "",
  title: "",
  description: "",
  body: "",
  kind: "article",
  category_slug: null,
  source: "",
  source_url: "",
  image_path: "",
  video_url: "",
  created_at: "2026-01-01T00:00:00Z",
};
const lesson: Post = {
  ...base,
  id: "l1",
  title: "فضل الوضوء",
  category_slug: "fiqh",
  body: "الوضوء شطر الإيمان.\n\nمن توضأ فأحسن الوضوء خرجت خطاياه.",
};
const video = (id: string, source: string, kind = "video", slug: string | null = null): Post => ({
  ...base,
  id,
  title: `فيديو ${id}`,
  kind,
  source,
  category_slug: slug,
  video_url: "https://www.youtube.com/watch?v=aaaaaaaaaaa",
});

describe("site-wide video anchors", () => {
  const posts = [
    lesson,
    video("v1", pageAnchor("/quran")),
    video("v2", verseAnchor(2, 255), "video", "quran"),
    video("v3", tafsirAnchor(2, 255), "video_hidden", "tafsir"),
    video("v4", paragraphAnchor("l1", "من توضأ فأحسن الوضوء خرجت خطاياه.")),
    video("v5", "فضل الوضوء", "video", "fiqh"),
  ];

  it("shows a video only at its exact place, and only when published", () => {
    expect(videosForAnchor(pageAnchor("/quran"), posts).map((p) => p.id)).toEqual(["v1"]);
    expect(videosForAnchor(pageAnchor("/quizzes"), posts)).toEqual([]);
    expect(videosForAnchor(verseAnchor(2, 255), posts).map((p) => p.id)).toEqual(["v2"]);
    expect(videosForAnchor(verseAnchor(2, 256), posts)).toEqual([]);
    expect(videosForAnchor(surahAnchor(2), posts)).toEqual([]);
    expect(videosForAnchor(tafsirAnchor(2, 255), posts)).toEqual([]); // hidden
    expect(videosForAnchor(quizAnchor("q"), posts)).toEqual([]);
  });

  it("links a paragraph by its own text, not by its position", () => {
    const [first, second] = lessonParagraphs(lesson.body);
    expect(lessonParagraphs(lesson.body)).toHaveLength(2);
    expect(videosForAnchor(paragraphAnchor("l1", second!), posts).map((p) => p.id)).toEqual(["v4"]);
    expect(videosForAnchor(paragraphAnchor("l1", first!), posts)).toEqual([]);
    expect(paragraphAnchor("l1", "  مِنْ  توضأ ")).toBe(paragraphAnchor("l1", "من توضأ"));
  });

  it("keeps lesson-title videos separate from anchored ones", () => {
    expect(videosForLesson(lesson, posts).map((p) => p.id)).toEqual(["v5"]);
  });

  it("describes every place for the admin library", () => {
    const context = { posts, quizzes: [{ id: "q", title: "مسابقة" }], surahName: () => "البقرة" };
    expect(describeAnchor(verseAnchor(2, 255), context)).toEqual({
      label: "سورة البقرة — بجوار الآية 255",
      path: "/quran?surah=2&verse=255",
    });
    expect(describeAnchor(pageAnchor("/#categories"), context).path).toBe("/");
    expect(describeAnchor(quizAnchor("q"), context).path).toBe("/quiz/q");
    const entries = collectVideoLibrary(posts, [], { quizzes: context.quizzes, surahName: context.surahName });
    expect(entries.find((entry) => entry.post.id === "v4")?.pagePath).toBe("/topic/l1");
    expect(entries.find((entry) => entry.post.id === "v1")?.placement).toContain("/quran");
  });
});
