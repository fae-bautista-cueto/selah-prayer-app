// Patches window.fetch so that requests to TanStack server functions
// (`/_serverFn/...`) automatically carry the current Supabase access token.
import { supabase } from "./client";

if (typeof window !== "undefined" && !(window as any).__selahServerFnFetchPatched) {
  (window as any).__selahServerFnFetchPatched = true;
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (url && url.includes("/_serverFn/")) {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (token) {
          const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
          if (!headers.has("authorization")) {
            headers.set("authorization", `Bearer ${token}`);
          }
          return originalFetch(input, { ...init, headers });
        }
      } catch (e) {
        console.warn("[server-fn-fetch] could not attach auth header", e);
      }
    }
    return originalFetch(input, init);
  };
}

export {};
