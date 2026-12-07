import { Link } from "@tanstack/react-router";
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
import { supabase } from '@/integrations/supabase/client';
import { videoThumbnail } from "@/lib/library";
import { Button } from "./ui/button";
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
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <BookOpen />
          </span>
          <span>
            <strong>اعرف دينك</strong>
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
          <Link to="/login">تسجيل دخول المسؤول</Link>
        </nav>
        <div className="header-actions">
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
            <Link to="/login">تسجيل الدخول</Link>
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
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <Link to="/" className="brand">
          <BookOpen />
          <strong>اعرف دينك</strong>
        </Link>
        <p>معرفة موثّقة، وقلبٌ أقرب إلى الله.</p>
        <div>
          <Link to="/login">تسجيل دخول المسؤول</Link>
          <span>© اعرف دينك ٢٠٢٦</span>
        </div>
      </div>
    </footer>
  );
}
export function PageTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="page-title">
      <Link to="/">الرئيسية</Link>
      <h1>{title}</h1>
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
  return (
    <Link
      className={`category-card tone-${category.sort_order % 4}`}
      to={category.slug === "quran" || category.slug === "tafsir" ? "/quran" : "/category/$slug"}
      params={{ slug: category.slug }}
      search={{ surah: 1, verse: 0 }}
    >
      <span className="category-icon">
        <Icon />
      </span>
      <h3>{category.name}</h3>
      <p>{category.description}</p>
      <span className="category-arrow">
        <ArrowLeft />
      </span>
    </Link>
  );
}
export function PostCard({ post }: { post: Database["public"]["Tables"]["posts"]["Row"] }) {
  const [thumbnail,setThumbnail] = useState('');
  useEffect(()=>{
    if (!post.image_path || post.image_path.endsWith('.pdf')) {setThumbnail('');return;}
    let active=true;
    void supabase.storage.from('site-media').createSignedUrl(post.image_path,3600).then(({data})=>{if(active)setThumbnail(data?.signedUrl??'')});
    return ()=>{active=false};
  },[post.image_path]);
  const youtubeThumbnail = post.kind === "video" ? videoThumbnail(post.video_url) : null;
  return (
    <Link to="/topic/$id" params={{ id: post.id }} className="post-card">
      <div className="post-cover">
        {thumbnail || youtubeThumbnail ? (
          <img className="w-full h-full object-cover" src={thumbnail || youtubeThumbnail || ""} alt={post.title}/>
        ) : <><BookOpen /><span>{post.kind === "video" ? "شاهد الفيديو" : "من نور المعرفة"}</span></>}
      </div>
      <div className="post-card-content">
        <span className="eyebrow">{post.source}</span>
        <h3>{post.title}</h3>
        <p>{post.description}</p>
        <span className="text-link">
          {post.kind === 'video' ? 'شاهد الفيديو' : 'اقرأ الموضوع'} <ArrowLeft />
        </span>
      </div>
    </Link>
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
