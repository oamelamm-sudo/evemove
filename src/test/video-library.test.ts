import { describe, expect, it } from "vitest";
import {
  collectVideoLibrary,
  videosForLesson,
  videosForSection,
  type Category,
  type Post,
} from "@/lib/video-library";

const base: Post = {
  id: "",
  title: "",
  description: "",
  body: "",
  source: "",
  source_url: "",
  category_slug: "fiqh",
  image_path: "",
  video_url: "",
  kind: "article",
  created_at: "2026-01-01T00:00:00Z",
};
const post = (values: Partial<Post>): Post => ({ ...base, ...values });
const categories: Category[] = [
  { slug: "fiqh", name: "الفقه", description: "", icon: "Scale", sort_order: 1 },
];

const lesson = post({ id: "l1", title: "أحكام الوضوء" });
const lessonWithOwnVideo = post({ id: "l2", title: "صفة الصلاة", video_url: "https://youtu.be/abcdefghijk" });
const linked = post({ id: "v1", kind: "video", title: "شرح الوضوء", source: "أحكام الوضوء", video_url: "videos/a.mp4" });
const hidden = post({ id: "v2", kind: "video_hidden", title: "مسودة", source: "أحكام الوضوء", video_url: "videos/b.mp4" });
const sectionVideo = post({ id: "v3", kind: "video", title: "مقدمة الفقه", source: "الفقه", video_url: "videos/c.mp4" });
const all = [lesson, lessonWithOwnVideo, linked, hidden, sectionVideo];

describe("video library", () => {
  it("lists every video on the site, including videos inside lessons", () => {
    const entries = collectVideoLibrary(all, categories);
    expect(entries.map((entry) => entry.key).sort()).toEqual(
      ["embedded:l2", "video:v1", "video:v2", "video:v3"].sort(),
    );
  });

  it("keeps the exact video and lesson names and links to the right page", () => {
    const entry = collectVideoLibrary(all, categories).find((item) => item.key === "video:v1")!;
    expect(entry.title).toBe("شرح الوضوء");
    expect(entry.lessonTitle).toBe("أحكام الوضوء");
    expect(entry.categoryName).toBe("الفقه");
    expect(entry.pagePath).toBe("/topic/l1");
    const section = collectVideoLibrary(all, categories).find((item) => item.key === "video:v3")!;
    expect(section.pagePath).toBe("/category/fiqh");
  });

  it("shows the ▶ button only for lessons with published videos", () => {
    expect(videosForLesson(lesson, all).map((item) => item.id)).toEqual(["v1"]);
    expect(videosForLesson(lessonWithOwnVideo, all).map((item) => item.id)).toEqual(["l2"]);
    expect(videosForLesson(post({ id: "l3", title: "درس بلا فيديو" }), all)).toEqual([]);
    expect(videosForSection(categories[0]!, all).map((item) => item.id)).toEqual(["v3"]);
  });
});

describe("section video button", () => {
  it("collects every published video of a section and nothing for sections without videos", async () => {
    const { allVideosInSection } = await import("@/lib/video-library");
    expect(allVideosInSection(categories[0]!, all).map((item) => item.id).sort()).toEqual(["l2", "v1", "v3"].sort());
    const empty = { slug: "duas", name: "الأدعية", description: "", icon: "", sort_order: 2 };
    expect(allVideosInSection(empty, all)).toEqual([]);
  });
});
