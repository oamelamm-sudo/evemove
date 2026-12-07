import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Fragment, useEffect, useState } from "react";
import { Bookmark, Share2 } from "lucide-react";
import { libraryOptions, pageHead } from "@/lib/library";
import { PlayVideo, VideoPlayer, VideoTitleButton, useMediaUrl } from "@/components/video-player";
import { paragraphAnchor, videosForLesson, type Post } from "@/lib/video-library";
import { useAccount } from "@/lib/use-account";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/library-ui";
export const Route = createFileRoute("/topic/$id")({
  loader: ({ context }) => context.queryClient.ensureQueryData(libraryOptions),
  head: ({ loaderData, params }) => {
    const post = loaderData?.posts.find((p) => p.id === params.id);
    return pageHead(post?.title ?? "الموضوع", post?.description ?? "موضوع إسلامي موثّق بمصادره");
  },
  component: Topic,
});
function Topic() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(libraryOptions);
  const post = data.posts.find((p) => p.id === id);
  const { user } = useAccount();
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");
  const image = useMediaUrl(post?.image_path);
  useEffect(() => {
    if (user)
      void supabase
        .from("favorites")
        .select("post_id")
        .eq("user_id", user.id)
        .eq("post_id", id)
        .maybeSingle()
        .then(({ data }) => setSaved(Boolean(data)));
  }, [user, id]);
  if (!post) return <Empty>الموضوع غير موجود.</Empty>;
  return (
    <main className="container page-main reading">
      <div className="page-title">
        <Link to="/sections">المكتبة الإسلامية</Link>
      </div>
      <div className="title-with-video">
        <h1>{post.title}</h1>
        {post.kind !== "video" && <VideoTitleButton videos={videosForLesson(post, data.posts)} label={post.title} />}
      </div>
      <p className="text-muted-foreground leading-8">{post.description}</p>
      <div className="toolbar mt-6">
        <Button
          variant={saved ? "secondary" : "outline"}
          onClick={async () => {
            if (!user) {
              setNotice("سجّل الدخول لحفظ الموضوع في مفضلتك.");
              return;
            }
            const r = saved
              ? await supabase.from("favorites").delete().eq("user_id", user.id).eq("post_id", id)
              : await supabase.from("favorites").insert({ user_id: user.id, post_id: id });
            if (r.error) setNotice("تعذّر حفظ التغيير.");
            else setSaved(!saved);
          }}
        >
          <Bookmark />
          {saved ? "محفوظ في المفضلة" : "إضافة إلى المفضلة"}
        </Button>
        <Button
          variant="outline"
          onClick={async () => {
            try {
              if (navigator.share) await navigator.share({ title: post.title, url: location.href });
              else {
                await navigator.clipboard.writeText(location.href);
                setNotice("تم نسخ رابط الموضوع.");
              }
            } catch {
              setNotice("لم تتم المشاركة.");
            }
          }}
        >
          <Share2 />
          مشاركة
        </Button>
      </div>
      {notice && <p className="form-success">{notice}</p>}
      {image && post.kind !== "video" && (post.image_path.endsWith('.pdf') ? <a className="text-link" href={image} target="_blank" rel="noreferrer">فتح الملف المرفق</a> : <img className="w-full rounded-lg" src={image} alt={post.title} />)}{" "}
      {post.video_url && <VideoPlayer post={post} />}
      <LessonBody post={post} posts={data.posts} />
      <div className="source-box">
        <strong>المصادر والمراجع</strong>
        <p>{post.source}</p>
        {post.source_url.startsWith("https://") && (
          <a href={post.source_url} target="_blank" rel="noreferrer" className="text-link">
            الاطلاع على المصدر
          </a>
        )}
      </div>
    </main>
  );
}

/**
 * The lesson text exactly as written. When a video is linked to one of its paragraphs, a small
 * «▶ Play Video» appears at the end of that paragraph; the text itself is never changed.
 */
function LessonBody({ post, posts }: { post: Post; posts: Post[] }) {
  const prefix = `@para:${post.id}:`;
  const hasParagraphVideos = posts.some((item) => item.kind === "video" && item.source.startsWith(prefix));
  if (!hasParagraphVideos) return <div className="reading-body">{post.body}</div>;
  const lines = post.body.split("\n");
  return (
    <div className="reading-body">
      {lines.map((line, index) => (
        <Fragment key={index}>
          {line}
          {line.trim() && (
            <PlayVideo inline anchor={paragraphAnchor(post.id, line)} label={line.trim().slice(0, 60)} />
          )}
          {index < lines.length - 1 && "\n"}
        </Fragment>
      ))}
    </div>
  );
}
