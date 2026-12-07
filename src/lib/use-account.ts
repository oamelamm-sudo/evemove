import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
export function useAccount() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return { user, ready };
}

/** True only when the signed-in account passes the server-side admin check (ADMIN_EMAIL + admin role). */
export function useIsAdmin() {
  const { user, ready } = useAccount();
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    let active = true;
    if (!ready || !user) {
      setIsAdmin(false);
      return;
    }
    void import("./library.functions")
      .then(({ getAdminStatus }) => getAdminStatus({ data: {} }))
      .then((allowed) => {
        if (active) setIsAdmin(allowed === true);
      })
      .catch(() => {
        if (active) setIsAdmin(false);
      });
    return () => {
      active = false;
    };
  }, [ready, user?.id]);
  return isAdmin;
}
