import { useCallback, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { fetchAuthSession } from "@/lib/api/auth";
import {
  clearAuthSession,
  readAuthSession,
  refreshAuthSession,
} from "@/lib/api/config";

function subscribeAuth(callback) {
  /* istanbul ignore next -- server-side render guard */
  if (typeof window === "undefined") return () => {};
  window.addEventListener("releviz-auth", callback);
  return () => {
    window.removeEventListener("releviz-auth", callback);
  };
}

export function useSessionValidation(setSession, setLoading) {
  const pathname = usePathname();
  const previousPathname = useRef(pathname);
  const lastValidatedAt = useRef(0);
  const validation = useRef(null);

  const loadSession = useCallback(() => {
    setSession(readAuthSession());
  }, [setSession]);

  useEffect(() => {
    return subscribeAuth(loadSession);
  }, [loadSession]);

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        await refreshAuthSession();
      } catch {
        clearAuthSession();
      } finally {
        if (!cancelled) {
          setSession(readAuthSession());
          setLoading(false);
        }
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, [setLoading, setSession]);

  // A session revoked from another browser is only discovered by asking the
  // API: the cached access token still looks usable locally, and cached pages
  // make no authenticated request until the next mutation.
  const revalidateSession = useCallback(
    async ({ minInterval = 0 } = {}) => {
      if (!readAuthSession()) return;
      if (validation.current) return validation.current;
      if (Date.now() - lastValidatedAt.current < minInterval) return;
      validation.current = (async () => {
        try {
          await fetchAuthSession();
        } catch (error) {
          // Only a definitive 401 signs the browser out; a network blip or a
          // server error must not.
          if (error.status === 401) clearAuthSession();
        } finally {
          lastValidatedAt.current = Date.now();
          validation.current = null;
          setSession(readAuthSession());
        }
      })();
      return validation.current;
    },
    [setSession],
  );

  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    revalidateSession();
  }, [pathname, revalidateSession]);

  useEffect(() => {
    /* istanbul ignore next -- server-side render guard */
    if (typeof window === "undefined" || typeof document === "undefined") {
      return undefined;
    }
    const onFocus = () => {
      revalidateSession({ minInterval: 30_000 });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") onFocus();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [revalidateSession]);
}
