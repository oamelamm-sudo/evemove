import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { libraryOptions, pageHead } from "@/lib/library";
import { isSignLanguageVideo } from "@/lib/video-library";
import { PageTitle, Empty } from "@/components/library-ui";
import { VideoCard } from "@/components/video-player";

export const Route = createFileRoute("/sign-language")({
  loader: ({ context }) => context.queryClient.ensureQueryData(libraryOptions),
  head: () => pageHead("فيديوهات لغة الإشارة", "دروس «كلية التربية النوعية» بلغة الإشارة لإخواننا من الصم وضعاف السمع."),
  component: SignLanguage,
});

/** Published videos the administrator marked «فيديو بلغة الإشارة» in the video library. */
function SignLanguage() {
  const { data } = useSuspenseQuery(libraryOptions);
  const videos = data.posts.filter(
    (post) => post.kind === "video" && isSignLanguageVideo(post) && post.video_url.trim(),
  );
  const categoryName = (slug: string | null) =>
    data.categories.find((category) => category.slug === slug)?.name ?? "";
  return (
    <main className="container page-main">
      <PageTitle
        title="فيديوهات لغة الإشارة 🤟"
        description="دروس الموقع مترجمة إلى لغة الإشارة لإخواننا من الصم وضعاف السمع."
      />
      {videos.length ? (
        <div className="posts-grid">
          {videos.map((post) => (
            <VideoCard key={post.id} post={post} categoryName={categoryName(post.category_slug)} />
          ))}
        </div>
      ) : (
        <Empty>لم تُنشر فيديوهات بلغة الإشارة بعد.</Empty>
      )}
    </main>
  );
}
