import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { GUEST_KEY, ONBOARDED_KEY } from "@/components/onboarding/OnboardingLayout";
import { LoadingScreen } from "@/components/LoadingScreen";
import {
  cleanOAuthUrlParams,
  parseOAuthCallbackFromUrl,
  syncGoogleUserProfile,
} from "@/lib/google-auth";
import { HOME_ROUTE, NEW_USER_ONBOARDING_ROUTE, SIGN_IN_ROUTE, markSignedInState } from "@/lib/auth-flow";

export const Route = createFileRoute("/")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Selah Guided Way — A quiet guided way for honest faith" },
      {
        name: "description",
        content:
          "Search biblical truth, save Scripture bookmarks, and walk in simple community prayer and accountability.",
      },
    ],
  }),
  component: BootstrapPage,
});

function BootstrapPage() {
  const navigate = useNavigate();
  const { user, session, loading } = useAuth();

  useEffect(() => {
    if (loading) return;

    const oauthCallback = parseOAuthCallbackFromUrl();
    if (!user && oauthCallback.errorCode) {
      // Forward OAuth errors returned to `/` directly to `/auth` preserving query/hash
      const suffix =
        typeof window !== "undefined"
          ? `${window.location.search}${window.location.hash}`
          : "";
      if (suffix && typeof window !== "undefined") {
        window.location.replace(`${SIGN_IN_ROUTE}${suffix}`);
      } else {
        cleanOAuthUrlParams();
        navigate({ to: SIGN_IN_ROUTE, replace: true });
      }
      return;
    }

    if (user) {
      let cancelled = false;
      (async () => {
        const targetUser = session?.user ?? { id: user.id, user_metadata: user.user_metadata };
        const { isNewUser } = await syncGoogleUserProfile(targetUser);
        if (cancelled) return;
        markSignedInState();
        navigate({
          to: isNewUser ? NEW_USER_ONBOARDING_ROUTE : HOME_ROUTE,
          replace: true,
        });
      })();
      return () => {
        cancelled = true;
      };
    }

    const onboarded = typeof window !== "undefined" && localStorage.getItem(ONBOARDED_KEY) === "true";
    const guest = typeof window !== "undefined" && localStorage.getItem(GUEST_KEY) === "true";
    if (onboarded || guest) {
      navigate({ to: HOME_ROUTE, replace: true });
    } else {
      navigate({ to: "/onboarding/welcome", replace: true });
    }
  }, [user, session, loading, navigate]);

  return <LoadingScreen variant="fullscreen" />;
}
