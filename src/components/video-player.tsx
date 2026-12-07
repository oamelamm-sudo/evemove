import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CirclePlay, Play } from "lucide-react";
import { getMediaUrl } from "@/lib/library.functions";
import { libraryOptions, videoEmbed, videoThumbnail } from "@/lib/library";
import { videosForAnchor } from "@/lib/video-library";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Database } from "@/integrations/supabase/types";

type Post = Database["public"]["Tables"]["posts"]["Row"];

/** Resolves a stored media path (private bucket) or https URL to a playable/viewable URL. */
export function useMediaUrl(path: string | null | undefined) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let active = true;
    if (!path) {
      setUrl("");
      return;
    }
    if (/^https:\/\//i.test(path)) {
      setUrl(path);
      return;
    }
    setUrl("");
    void getMediaUrl({ data: path }).then(
      (signed) => {
        if (active) setUrl(signed);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [path]);
  return url;
}

/** Plays a YouTube link or an uploaded file inside the site. */
export function VideoPlayer({ post, autoPlay = false }: { post: Post; autoPlay?: boolean }) {
  const embed = videoEmbed(post.video_url);
  const fileUrl = useMediaUrl(embed ? "" : post.video_url);
  if (embed) {
    return (
      <iframe
        className="media-frame"
        src={autoPlay ? `${embed}?autoplay=1` : embed}
        title={post.title}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
      />
    );
  }
  if (!fileUrl) return <div className="media-frame video-loading">جارٍ تجهيز الفيديو...</div>;
  return (
    <video className="media-frame" src={fileUrl} controls autoPlay={autoPlay} playsInline preload="metadata">
      متصفحك لا يدعم تشغيل الفيديو.
    </video>
  );
}

/** Video library card: thumbnail, title below it, and a blue «▶ شاهد الفيديو» button that plays in-page. */
export function VideoCard({ post, categoryName }: { post: Post; categoryName?: string }) {
  const [open, setOpen] = useState(false);
  const storedCover = useMediaUrl(post.image_path && !post.image_path.endsWith(".pdf") ? post.image_path : "");
  const cover = storedCover || videoThumbnail(post.video_url) || "";
  return (
    <article className="post-card video-card">
      <button type="button" className="post-cover video-cover" onClick={() => setOpen(true)} aria-label={`تشغيل ${post.title}`}>
        {cover ? (
          <img className="w-full h-full object-cover" src={cover} alt={post.title} loading="lazy" />
        ) : (
          <CirclePlay />
        )}
        <span className="video-cover-play" aria-hidden="true">
          <Play />
        </span>
      </button>
      <div className="post-card-content">
        <span className="eyebrow">{categoryName || post.source}</span>
        <h3>{post.title}</h3>
        {post.description && <p>{post.description}</p>}
        <button type="button" className="video-watch-button" onClick={() => setOpen(true)}>
          ▶ شاهد الفيديو
        </button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="video-dialog">
          <DialogTitle className="pr-8">{post.title}</DialogTitle>
          <DialogDescription className={post.description ? "" : "sr-only"}>
            {post.description || post.title}
          </DialogDescription>
          {open && <VideoPlayer post={post} autoPlay />}
          <Link className="text-link" to="/topic/$id" params={{ id: post.id }}>
            فتح صفحة الفيديو ومشاركتها
          </Link>
        </DialogContent>
      </Dialog>
    </article>
  );
}

/**
 * Small ▶ button placed beside (never instead of) a lesson or section title.
 * Renders nothing when no published video is linked, so it only appears on the right titles.
 */
export function VideoTitleButton({ videos, label }: { videos: Post[]; label: string }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  if (!videos.length) return null;
  const current = videos[Math.min(index, videos.length - 1)]!;
  return (
    <>
      <button
        type="button"
        className="title-video-button"
        title="شاهد الفيديو"
        aria-label={`شاهد الفيديو: ${label}`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setIndex(0);
          setOpen(true);
        }}
      >
        <Play aria-hidden="true" />
        <span className="title-video-label">Play Video</span>
        {videos.length > 1 && <span className="title-video-count">{videos.length}</span>}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="video-dialog">
          <DialogTitle className="pr-8">{current.title}</DialogTitle>
          <DialogDescription className="sr-only">فيديو مرتبط بـ «{label}»</DialogDescription>
          {open && <VideoPlayer key={current.id + current.video_url} post={current} autoPlay />}
          {videos.length > 1 && (
            <div className="video-dialog-list" role="list" aria-label="الفيديوهات المرتبطة">
              {videos.map((video, videoIndex) => (
                <button
                  key={video.id + video.kind}
                  type="button"
                  role="listitem"
                  className={videoIndex === index ? "is-active" : ""}
                  onClick={() => setIndex(videoIndex)}
                >
                  <Play aria-hidden="true" /> {video.title}
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * The site-wide «▶ Play Video» button. Put it beside any title, paragraph or item with an anchor
 * (see video-library.ts); it reads the central video library and renders nothing when no published
 * video is linked to that exact place.
 */
export function PlayVideo({ anchor, label, inline = false }: { anchor: string; label: string; inline?: boolean }) {
  const { data } = useQuery(libraryOptions);
  const videos = useMemo(() => videosForAnchor(anchor, data?.posts ?? []), [anchor, data?.posts]);
  if (!videos.length) return null;
  const button = <VideoTitleButton videos={videos} label={label} />;
  return inline ? <span className="inline-video">{button}</span> : button;
}
