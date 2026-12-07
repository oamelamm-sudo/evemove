import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getAdminStatus } from "./library.functions";
import { useAccount } from "./use-account";

/**
 * Admin-only pages: true once the server confirms the administrator (admin role in the database).
 * Anyone else is sent to the login page. The data itself is protected again on the server.
 */
export function useAdminGuard() {
  const { user, ready } = useAccount();
  const navigate = useNavigate();
  const verifyAdmin = useServerFn(getAdminStatus);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let active = true;
    if (!ready) return;
    if (!user) {
      setAllowed(false);
      void navigate({ to: "/login", replace: true });
      return;
    }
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
      });
    return () => {
      active = false;
    };
  }, [ready, user?.id, verifyAdmin, navigate]);

  return allowed;
}
