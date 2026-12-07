import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/lib/use-account";
import { libraryOptions, pageHead } from "@/lib/library";
import { PageTitle, PostCard, Empty } from "@/components/library-ui";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/favorites")({
  loader: ({ context }) => context.queryClient.ensureQueryData(libraryOptions),
  head: () => pageHead("مفضلتي", "موضوعاتك المحفوظة في مكتبة كلية التربية النوعية."),
  component: Favorites,
});
function Favorites() {
  const { user, ready } = useAccount();
  const { data } = useSuspenseQuery(libraryOptions);
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    if (user)
      void supabase
        .from("favorites")
        .select("post_id")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(500)
        .then(({ data }) => setIds(data?.map((p) => p.post_id) ?? []));
  }, [user]);
  return (
    <main className="container page-main">
      <PageTitle title="مفضلتي" description="زادك الذي اخترت العودة إليه" />
      {!ready ? (
        <Empty>جارٍ التحميل...</Empty>
      ) : !user ? (
        <Empty>
          سجّل الدخول لعرض مفضلتك.
          <div className="mt-5">
            <Button asChild>
              <Link to="/login">تسجيل الدخول</Link>
            </Button>
          </div>
        </Empty>
      ) : ids.length ? (
        <div className="posts-grid">
          {data.posts
            .filter((p) => ids.includes(p.id))
            .map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
        </div>
      ) : (
        <Empty>لم تحفظ موضوعات بعد.</Empty>
      )}
    </main>
  );
}
