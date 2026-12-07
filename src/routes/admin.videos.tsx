import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getAdminStatus } from "@/lib/library.functions";
import { useAccount } from "@/lib/use-account";
import { Empty } from "@/components/library-ui";
import { AdminSessionBar } from "@/components/admin-session-bar";
import { AdminVideoManager } from "@/components/admin-video-manager";
import { pageHead } from "@/lib/library";

export const Route = createFileRoute("/admin/videos")({
  validateSearch: (search: Record<string, unknown>): { new?: boolean | undefined } => ({
    new: search["new"] === true || search["new"] === "true" ? true : undefined,
  }),
  head: () => {
    const page = pageHead("إدارة مكتبة الفيديوهات", "مكتبة فيديوهات الموقع — للمسؤول فقط.");
    return { ...page, meta: [...page.meta, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: AdminVideos,
});

function AdminVideos() {
  const { user, ready } = useAccount();
  const { new: openNew } = Route.useSearch();
  const navigate = useNavigate();
  const verifyAdmin = useServerFn(getAdminStatus);
  const [checked, setChecked] = useState(false);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let active = true;
    if (!ready) return;
    if (!user) {
      setAllowed(false);
      setChecked(true);
      void navigate({ to: "/login", replace: true });
      return;
    }
    setChecked(false);
    void verifyAdmin({ data: {} })
      .then((result) => {
        if (!active) return;
        setAllowed(result);
        if (!result) void navigate({ to: "/login", replace: true });
      })
      .catch(() => {
        if (!active) return;
        setAllowed(false);
        void navigate({ to: "/login", replace: true });
      })
      .finally(() => {
        if (active) setChecked(true);
      });
    return () => { active = false; };
  }, [ready, user, verifyAdmin, navigate]);

  if (!ready || !checked || !allowed) {
    return <Empty>جارٍ التحقق من صلاحية الوصول...</Empty>;
  }

  return (
    <main className="container page-main">
      <AdminSessionBar />
      <AdminVideoManager openNewOnLoad={openNew === true} />
    </main>
  );
}
