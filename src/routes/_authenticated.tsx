import { useEffect } from "react";
import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { SIGN_IN_ROUTE } from "@/lib/auth-flow";
import { LoadingScreen } from "@/components/LoadingScreen";

export const Route = createFileRoute("/_authenticated")({
  // Sessions live client-side (Supabase localStorage or Firebase Auth), so
  // checking auth after hydration avoids SSR mismatches while gating routes.
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate({ to: SIGN_IN_ROUTE, replace: true });
    }
  }, [loading, user, navigate]);

  if (loading || !user) {
    return <LoadingScreen variant="fullscreen" />;
  }

  return <Outlet />;
}
