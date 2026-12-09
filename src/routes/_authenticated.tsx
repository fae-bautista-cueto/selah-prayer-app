import { useEffect, useState } from "react";
import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { SIGN_IN_ROUTE } from "@/lib/auth-flow";
import { LoadingScreen } from "@/components/LoadingScreen";

export const Route = createFileRoute("/_authenticated")({
  // The Supabase session lives in localStorage, so the server can never see it.
  // Checking auth inside the layout after hydration avoids SSR/client hydration
  // mismatches caused by pre-hydration redirects while still blocking child routes.
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"checking" | "authed" | "unauthed">("checking");

  useEffect(() => {
    let cancelled = false;

    supabase.auth.getUser().then(({ data, error }) => {
      if (cancelled) return;
      if (error || !data.user) {
        setStatus("unauthed");
        navigate({ to: SIGN_IN_ROUTE, replace: true });
      } else {
        setStatus("authed");
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setStatus("unauthed");
        navigate({ to: SIGN_IN_ROUTE, replace: true });
      }
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [navigate]);

  if (status !== "authed") {
    return <LoadingScreen variant="fullscreen" />;
  }

  return <Outlet />;
}
