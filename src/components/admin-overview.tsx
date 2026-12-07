import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  BookOpen,
  ClipboardCheck,
  Clapperboard,
  FileQuestion,
  FolderTree,
  Hand,
  PenLine,
  Trophy,
  Users,
  Medal,
  Type,
} from "lucide-react";
import { libraryOptions } from "@/lib/library";
import { isLesson, isSignLanguageVideo } from "@/lib/video-library";
import { ADMISSION_STATUS_TEXT, admissionStatus, readAdmission } from "@/lib/admission";

type Card = {
  title: string;
  description: string;
  icon: React.ReactNode;
  stat?: string;
  tab?: string;
  to?: "/admin/videos" | "/admin/questions" | "/admin/students";
};

/** «نظرة عامة»: every admin area of the site in one place. */
export function AdminOverview({ onTab }: { onTab: (tab: string) => void }) {
  const { data } = useSuspenseQuery(libraryOptions);
  const lessons = data.posts.filter(isLesson).length;
  const videos = data.posts.filter((post) => post.kind === "video" || post.kind === "video_hidden").length;
  const signVideos = data.posts.filter(isSignLanguageVideo).length;
  const admission = readAdmission(data.siteTexts);
  const cards: Card[] = [
    { title: "الموضوعات والدروس", description: "إضافة وتعديل وحذف المحتوى والدروس.", icon: <BookOpen />, stat: `${lessons} موضوع`, tab: "posts" },
    { title: "الأقسام", description: "إدارة أقسام الموقع ومواده وترتيبها.", icon: <FolderTree />, stat: `${data.categories.length} قسم`, tab: "categories" },
    { title: "مكتبة الفيديوهات", description: "إضافة وتعديل واستبدال ونقل وحذف الفيديوهات.", icon: <Clapperboard />, stat: `${videos} فيديو`, to: "/admin/videos" },
    { title: "فيديوهات لغة الإشارة", description: "علّم الفيديو بـ«لغة الإشارة» في المكتبة ليظهر في صفحتها.", icon: <Hand />, stat: `${signVideos} فيديو`, to: "/admin/videos" },
    { title: "بنك الأسئلة", description: "الأسئلة والمستويات والأقسام والشرح والمصادر.", icon: <FileQuestion />, stat: "إدارة الأسئلة", to: "/admin/questions" },
    { title: "المسابقات", description: "إنشاء المسابقات وتعديلها وحذفها.", icon: <Trophy />, stat: `${data.quizzes.length} مسابقة`, tab: "quizzes" },
    { title: "نتائج المتسابقين ونظام النقاط", description: "مراجعة النتائج وتعديل النقاط.", icon: <Medal />, stat: "النتائج", tab: "results" },
    { title: "حسابات الطلاب", description: "عرض الطلاب وإيقاف الحسابات أو تفعيلها أو حذفها.", icon: <Users />, stat: "إدارة الحسابات", to: "/admin/students" },
    { title: "القبول والتسجيل", description: "الشروط والمعلومات ومواعيد التسجيل.", icon: <ClipboardCheck />, stat: ADMISSION_STATUS_TEXT[admissionStatus(admission)], tab: "admission" },
    { title: "نصوص الموقع", description: "تعديل نصوص الصفحة الرئيسية والتذييل.", icon: <Type />, stat: "بيانات الموقع", tab: "texts" },
  ];
  return (
    <div className="admin-overview">
      <h2 className="text-xl font-bold">نظرة عامة</h2>
      <p className="text-muted-foreground">كل صلاحيات المسؤول الرئيسي في مكان واحد. اختر ما تريد إدارته.</p>
      <div className="admin-cards">
        {cards.map((card) => {
          const body = (
            <>
              <span className="admin-card-icon">{card.icon}</span>
              <strong>{card.title}</strong>
              <span>{card.description}</span>
              {card.stat && <small>{card.stat}</small>}
              <PenLine className="admin-card-go" aria-hidden="true" />
            </>
          );
          return card.to ? (
            <Link key={card.title} to={card.to} className="admin-card">{body}</Link>
          ) : (
            <button key={card.title} type="button" className="admin-card" onClick={() => card.tab && onTab(card.tab)}>
              {body}
            </button>
          );
        })}
      </div>
    </div>
  );
}
