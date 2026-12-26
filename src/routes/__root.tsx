import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { onAuthStateChanged } from "firebase/auth";
import { supabase } from "@/integrations/supabase/client";
import { getFirebaseAuth, isFirebaseConfigured } from "@/integrations/firebase/client";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import { BottomNav, DesktopSidebar, MobileTopBar } from "@/components/nav/AppNav";
import { PWAInstallButton } from "@/components/pwa/PWAInstallButton";
import { OfflineIndicator } from "@/components/pwa/OfflineIndicator";

import appCss from "../styles.css?url";
import { LoadingScreen } from "@/components/LoadingScreen";
import { clearPrivateLocalUserState } from "@/lib/auth-flow";

function NotFoundComponent() {
  const router = useRouter();
  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-md text-center">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-primary">Selah Guided Way</p>
        <h1 className="mt-2 text-5xl font-semibold tracking-tight text-foreground tabular-nums">404</h1>
        <p className="mt-3 text-sm text-muted-foreground">This page is quiet — nothing here.</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => router.history.back()}
            className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground hover:bg-accent"
          >
            Go back
          </button>
          <Link
            to="/truth"
            className="inline-flex min-h-11 items-center rounded-full bg-gradient-cta px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-soft"
          >
            Go to Truth
          </Link>
        </div>
      </div>
    </div>
  );
}

const CHUNK_RELOAD_KEY = "selah:chunk-reload-ts";

function isDynamicImportError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return (
    msg.includes("Failed to fetch dynamically imported module") ||
    msg.includes("Importing a module script failed") ||
    msg.includes("error loading dynamically imported module") ||
    msg.includes("ChunkLoadError")
  );
}

function reloadOnceForStaleChunk(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? "0");
    if (Date.now() - last < 15_000) return false;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();
  const isChunkErr = isDynamicImportError(error);

  useEffect(() => {
    if (isChunkErr) {
      reloadOnceForStaleChunk();
    } else {
      console.error(error);
    }
  }, [error, isChunkErr]);

  if (isChunkErr) {
    return <LoadingScreen variant="fullscreen" caption="Refreshing…" />;
  }

  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="w-[calc(100%-1rem)] max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">!</div>
        <h2 className="text-base font-medium text-foreground">We couldn't load that screen</h2>
        <p className="mt-2 text-sm text-muted-foreground">This is on us, not your connection.</p>
        <button
          type="button"
          onClick={() => { router.invalidate(); reset(); }}
          className="inline-flex min-h-11 mt-6 items-center justify-center px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "google-site-verification", content: "s5eZlLvnauvtRaBm31v4RmPwt9hSTqHY8OhmhcpVYZw" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "referrer", content: "strict-origin-when-cross-origin" },
      { title: "Selah Guided Way — Truth, prayer, and community" },
      { name: "description", content: "A quiet guided way for Truth Search, saved Scripture bookmarks, mutual connections, and simple community prayer." },
      { name: "theme-color", content: "#FAF8F4" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Selah Guided Way" },
      { property: "og:title", content: "Selah Guided Way — Truth, prayer, and community" },
      { name: "twitter:title", content: "Selah Guided Way — Truth, prayer, and community" },
      { property: "og:description", content: "A quiet guided way for Truth Search, saved Scripture bookmarks, mutual connections, and simple community prayer." },
      { name: "twitter:description", content: "A quiet guided way for Truth Search, saved Scripture bookmarks, mutual connections, and simple community prayer." },
      { property: "og:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/ba532d75-a639-45fc-a8aa-7c6b4bcf849a/id-preview-5b24fee6--51bd08f5-910c-4725-bc63-cfd2b56f570e.lovable.app-1778439910720.png" },
      { name: "twitter:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/ba532d75-a639-45fc-a8aa-7c6b4bcf849a/id-preview-5b24fee6--51bd08f5-910c-4725-bc63-cfd2b56f570e.lovable.app-1778439910720.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,500;0,600;1,400&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.json" },
      { rel: "icon", type: "image/svg+xml", href: "/icon.svg" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/pwa-192x192.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  pendingComponent: () => <LoadingScreen variant="fullscreen" />,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const hideChrome =
    path === "/auth" || path === "/reset-password" || path.startsWith("/onboarding") || path === "/";

  // Single app-wide auth subscribers: keep router + cache in step with identity changes only.
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      if (event === "SIGNED_OUT") {
        void queryClient.cancelQueries();
        queryClient.clear();
        clearPrivateLocalUserState();
        router.invalidate();
        return;
      }
      router.invalidate();
      queryClient.invalidateQueries();
    });

    let unsubFirebase: (() => void) | undefined;
    if (isFirebaseConfigured) {
      const fbAuth = getFirebaseAuth();
      if (fbAuth) {
        let initialized = false;
        let prevUid: string | null = fbAuth.currentUser?.uid ?? null;
        unsubFirebase = onAuthStateChanged(fbAuth, (fbUser) => {
          const nextUid = fbUser?.uid ?? null;
          if (!initialized) {
            initialized = true;
            prevUid = nextUid;
            return;
          }
          if (prevUid && !nextUid) {
            prevUid = null;
            void queryClient.cancelQueries();
            queryClient.clear();
            clearPrivateLocalUserState();
            router.invalidate();
            return;
          }
          if (nextUid && nextUid !== prevUid) {
            prevUid = nextUid;
            router.invalidate();
            queryClient.invalidateQueries();
          }
        });
      }
    }

    return () => {
      sub.subscription.unsubscribe();
      unsubFirebase?.();
    };
  }, [router, queryClient]);

  // Recover seamlessly if a split route module becomes stale after a dev re-optimization or deploy.
  useEffect(() => {
    function onPreloadError(event: Event) {
      if (reloadOnceForStaleChunk()) event.preventDefault();
    }
    window.addEventListener("vite:preloadError", onPreloadError);
    return () => window.removeEventListener("vite:preloadError", onPreloadError);
  }, []);


  // Register the PWA service worker in production so installability and offline support work
  // cleanly without interfering with Vite dev SSR/module requests.
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    if (import.meta.env.DEV) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => undefined);
      return;
    }
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Service worker registration can fail in restricted private tabs; degrade silently.
    });
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-[100dvh] flex w-full overflow-x-clip">
        {!hideChrome && <DesktopSidebar />}
        <div className="flex flex-1 min-w-0 flex-col">
          {!hideChrome && <MobileTopBar />}
          <main
            className={
              hideChrome
                ? "flex-1 min-w-0"
                : "flex-1 min-w-0 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-8"
            }
          >
            <Outlet />
          </main>
        </div>
        {!hideChrome && <PWAInstallButton variant="mobile-banner" />}
        {!hideChrome && <BottomNav />}
      </div>
      <OfflineIndicator />
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}
