import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { SIGN_IN_ROUTE } from "@/lib/auth-flow";

export const Route = createFileRoute("/_authenticated")({
  // The Supabase session lives in localStorage, so the server can never see it.
  // Skipping SSR for this subtree avoids redirect loops and auth flashes.
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: SIGN_IN_ROUTE, replace: true });
    return { user: data.user };
  },
  component: () => <Outlet />,
});
