import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { BottomNav, DesktopSidebar } from "@/components/nav/AppNav";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-6xl font-light text-foreground">404</h1>
        <p className="mt-4 text-sm text-muted-foreground">This page is quiet — nothing here.</p>
        <Link to="/" className="inline-flex mt-6 px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm">
          Go home
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h2 className="text-base font-medium">Something didn't load.</h2>
        <p className="mt-2 text-sm text-muted-foreground">Take a breath. Try again.</p>
        <button
          onClick={() => { router.invalidate(); reset(); }}
          className="inline-flex mt-6 px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Selah — Truth and prayer in moments of need" },
      { name: "description", content: "A quiet space for biblical truth, prayer, and reflection." },
      { name: "theme-color", content: "#FAF8F4" },
      { property: "og:title", content: "Selah — Truth and prayer in moments of need" },
      { name: "twitter:title", content: "Selah — Truth and prayer in moments of need" },
      { property: "og:description", content: "A quiet space for biblical truth, prayer, and reflection." },
      { name: "twitter:description", content: "A quiet space for biblical truth, prayer, and reflection." },
      { property: "og:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/ba532d75-a639-45fc-a8aa-7c6b4bcf849a/id-preview-5b24fee6--51bd08f5-910c-4725-bc63-cfd2b56f570e.lovable.app-1778439910720.png" },
      { name: "twitter:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/ba532d75-a639-45fc-a8aa-7c6b4bcf849a/id-preview-5b24fee6--51bd08f5-910c-4725-bc63-cfd2b56f570e.lovable.app-1778439910720.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const hideChrome = path === "/auth";

  useEffect(() => {
    import("@/integrations/supabase/server-fn-fetch.client");
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen flex w-full">
        {!hideChrome && <DesktopSidebar />}
        <main className="flex-1 pb-20 md:pb-0">
          <Outlet />
        </main>
        {!hideChrome && <BottomNav />}
      </div>
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}
