import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { GUEST_KEY } from "@/components/onboarding/OnboardingLayout";
import { LoadingScreen } from "@/components/LoadingScreen";
import { getFirebaseAuth } from "@/integrations/firebase/client";
import {
  cleanOAuthUrlParams,
  hasPendingFirebaseRedirect,
  isNewFirebaseUserSync,
  isNewSupabaseUserSync,
  parseOAuthCallbackFromUrl,
  syncFirebaseGoogleUserProfile,
  syncGoogleUserProfile,
} from "@/lib/google-auth";
import {
  HOME_ROUTE,
  NEW_USER_ONBOARDING_ROUTE,
  SIGN_IN_ROUTE,
  hasCompletedLocalOnboarding,
  markSignedInState,
  readCachedSessionHint,
} from "@/lib/auth-flow";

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
    const oauthCallback = parseOAuthCallbackFromUrl();
    const pendingRedirect = hasPendingFirebaseRedirect();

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

    // Returning users and guests with a local cache skip the full-screen loading wait
    // and open /truth immediately while auth, profile, and bookmarks hydrate in the background.
    if (!oauthCallback.hasAuthPayload && !pendingRedirect) {
      const cachedHint = readCachedSessionHint();
      const guest = typeof window !== "undefined" && localStorage.getItem(GUEST_KEY) === "true";
      if (
        hasCompletedLocalOnboarding(user?.id ?? cachedHint?.uid) ||
        guest ||
        Boolean(cachedHint)
      ) {
        if (user) {
          markSignedInState(user.id);
        }
        navigate({ to: HOME_ROUTE, replace: true });
        return;
      }
    }

    if (user) {
      let isNewUser = false;
      if (user.provider === "firebase") {
        const fbUser = getFirebaseAuth()?.currentUser;
        isNewUser = hasCompletedLocalOnboarding(user.id)
          ? false
          : fbUser
            ? isNewFirebaseUserSync(fbUser)
            : false;
        if (fbUser) {
          void syncFirebaseGoogleUserProfile(fbUser);
        }
      } else {
        const targetUser = session?.user ?? { id: user.id, user_metadata: user.user_metadata };
        isNewUser = hasCompletedLocalOnboarding(user.id)
          ? false
          : isNewSupabaseUserSync(targetUser);
        void syncGoogleUserProfile(targetUser);
      }
      markSignedInState(user.id);
      navigate({
        to: isNewUser ? NEW_USER_ONBOARDING_ROUTE : HOME_ROUTE,
        replace: true,
      });
      return;
    }

    if (loading) return;

    navigate({ to: "/onboarding/welcome", replace: true });
  }, [user, session, loading, navigate]);

  return <LoadingScreen variant="fullscreen" />;
}
