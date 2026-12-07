import { Link, useLocation } from "@tanstack/react-router";
import {
  BookOpen,
  BookText,
  ScrollText,
  Mountain,
  Landmark,
  Sun,
  HandHeart,
  Scale,
  ShieldCheck,
  Sparkles,
  Lightbulb,
  MessageCircleQuestion,
  CalendarDays,
  CirclePlay,
  Trophy,
  ArrowLeft,
  Bookmark,
  Search,
  Menu,
  X,
} from "lucide-react";
import { useState, useEffect } from "react";
import { getMediaUrl } from "@/lib/library.functions";
import { useAccount, useIsAdmin } from "@/lib/use-account";
import { useSiteText } from "@/lib/site-texts";
import { Button } from "./ui/button";
import { PlayVideo, VideoCard, VideoTitleButton } from "./video-player";
import { ThemeToggle } from "./theme-toggle";
import { useQuery } from "@tanstack/react-query";
import { libraryOptions } from "@/lib/library";
import { allVideosInSection, pageAnchor, videosForLesson } from "@/lib/video-library";
import type { Database } from "@/integrations/supabase/types";
export const icons: Record<string, typeof BookOpen> = {
  BookOpen,
  BookText,
  ScrollText,
  Mountain,
  Landmark,
  Sun,
  HandHeart,
  Scale,
  ShieldCheck,
  Sparkles,
  Lightbulb,
  MessageCircleQuestion,
  CalendarDays,
  CirclePlay,
  Trophy,
};
export function Header() {
  const [open, setOpen] = useState(false);
  const isAdmin = useIsAdmin();
  const { user } = useAccount();
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <BookOpen />
          </span>
          <span>
            <strong>كلية التربية النوعية</strong>
            <small>علمٌ ينفع، وإيمانٌ يرتقي</small>
          </span>
        </Link>
        <nav className={open ? "main-nav is-open" : "main-nav"}>
          <Link to="/" onClick={() => setOpen(false)}>
            الرئيسية
          </Link>
          <Link to="/quran" search={{ surah: 1, verse: 0 }}>
            القرآن الكريم
          </Link>
          <Link to="/sections">أقسام الموقع</Link>
          <Link to="/category/$slug" params={{ slug: "videos" }}>
            شاهد الفيديو
          </Link>
          <Link to="/quizzes">المسابقات</Link>
          <Link to="/category/$slug" params={{ slug: "leaderboard" }}>المتصدرون 🏆</Link>
          {isAdmin ? (
            <Link to="/admin" className="mobile-login-link">لوحة الإدارة</Link>
          ) : user ? (
            <Link to="/account" className="mobile-login-link">حسابي</Link>
          ) : (
            <Link to="/login" className="mobile-login-link">تسجيل الدخول</Link>
          )}
        </nav>
        <div className="header-actions">
          <ThemeToggle />
          <Button variant="ghost" size="icon" asChild title="البحث">
            <Link to="/search" search={{ q: "", category: "" }}>
              <Search />
            </Link>
          </Button>
          <Button variant="ghost" size="icon" asChild title="المفضلة">
            <Link to="/favorites">
              <Bookmark />
            </Link>
          </Button>
          <Button variant="outline" asChild className="login-link">
            {isAdmin ? (
              <Link to="/admin">لوحة الإدارة</Link>
            ) : user ? (
              <Link to="/account">حسابي</Link>
            ) : (
              <Link to="/login">تسجيل الدخول</Link>
            )}
          </Button>
          <Button
            className="mobile-menu"
            variant="ghost"
            size="icon"
            aria-label="القائمة"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
    </header>
  );
}
export function Footer() {
  const isAdmin = useIsAdmin();
  const footerText = useSiteText("site_text_footer");
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <Link to="/" className="brand">
          <BookOpen />
          <strong>كلية التربية النوعية</strong>
        </Link>
        {/* The admin is still verified on the server (ADMIN_EMAIL + admin role) on /login and /admin. */}
        <p className="footer-admin">
          {/* Signed-in administrator: straight to the dashboard. Otherwise: the site's only login page,
              which itself forwards the administrator to the dashboard after signing in. */}
          <Link to={isAdmin ? "/admin" : "/login"} className="footer-admin-link" rel="nofollow">
            🔐 دخول المسؤول
          </Link>
        </p>
        <nav className="footer-links" aria-label="روابط إضافية">
          <Link to="/admission">القبول والتسجيل</Link>
          <Link to="/sign-language">فيديوهات لغة الإشارة 🤟</Link>
        </nav>
        <div>
          <span>{footerText}</span>
        </div>
      </div>
    </footer>
  );
}
export function PageTitle({
  title,
  description,
  titleAction,
}: {
  title: string;
  description?: string;
  titleAction?: React.ReactNode;
}) {
  // Every page title on the site (present and future) can carry a video linked to its page path.
  const pathname = useLocation({ select: (location) => location.pathname });
  return (
    <div className="page-title">
      <Link to="/">الرئيسية</Link>
      <div className="title-with-video">
        <h1>{title}</h1>
        {titleAction}
        <PlayVideo anchor={pageAnchor(pathname)} label={title} />
      </div>
      {description && <p>{description}</p>}
    </div>
  );
}
export function CategoryCard({
  category,
}: {
  category: Database["public"]["Tables"]["categories"]["Row"];
}) {
  const Icon = icons[category.icon] ?? BookOpen;
  const { data: library } = useQuery(libraryOptions);
  const sectionVideos = allVideosInSection(category, library?.posts ?? []);
  return (
    <div className={`category-card tone-${category.sort_order % 4}`}>
      <span className="category-icon">
        <Icon />
      </span>
      <div className="title-with-video">
        <h3>
          {/* Stretched over the card so the whole card stays one link, exactly as before. */}
          <Link
            className="stretched-link"
            to={category.slug === "quran" || category.slug === "tafsir" ? "/quran" : "/category/$slug"}
            params={{ slug: category.slug }}
            search={{ surah: 1, verse: 0 }}
          >
            {category.name}
          </Link>
        </h3>
        <VideoTitleButton videos={sectionVideos} label={category.name} />
      </div>
      <p>{category.description}</p>
      <span className="category-arrow">
        <ArrowLeft />
      </span>
    </div>
  );
}
export function PostCard({ post }: { post: Database["public"]["Tables"]["posts"]["Row"] }) {
  if (post.kind === "video") return <VideoCard post={post} />;
  return <TopicCard post={post} />;
}
function TopicCard({ post }: { post: Database["public"]["Tables"]["posts"]["Row"] }) {
  const [thumbnail,setThumbnail] = useState('');
  const { data: library } = useQuery(libraryOptions);
  useEffect(()=>{
    if (!post.image_path || post.image_path.endsWith('.pdf')) {setThumbnail('');return;}
    if (/^https:\/\//i.test(post.image_path)) {setThumbnail(post.image_path);return;}
    let active=true;
    void getMediaUrl({data:post.image_path}).then((signed)=>{if(active)setThumbnail(signed)},()=>undefined);
    return ()=>{active=false};
  },[post.image_path]);
  const lessonVideos = videosForLesson(post, library?.posts ?? []);
  return (
    <article className="post-card topic-card">
      <div className="post-cover">
        {thumbnail ? (
          <img className="w-full h-full object-cover" src={thumbnail} alt={post.title}/>
        ) : <><BookOpen /><span>من نور المعرفة</span></>}
      </div>
      <div className="post-card-content">
        <span className="eyebrow">{post.source}</span>
        <div className="title-with-video">
          <h3>
            {/* The title link stretches over the whole card, so the card stays clickable as before. */}
            <Link to="/topic/$id" params={{ id: post.id }} className="stretched-link">{post.title}</Link>
          </h3>
          <VideoTitleButton videos={lessonVideos} label={post.title} />
        </div>
        <p>{post.description}</p>
        <span className="text-link">
          اقرأ الموضوع <ArrowLeft />
        </span>
      </div>
    </article>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="empty-state">
      <BookOpen />
      <p>{children}</p>
    </div>
  );
}
