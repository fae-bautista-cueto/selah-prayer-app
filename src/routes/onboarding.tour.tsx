import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, BookMarked, Globe2, Search, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { GUEST_KEY } from "@/components/onboarding/OnboardingLayout";
import { HOME_ROUTE, SIGN_IN_ROUTE, markSignedInState } from "@/lib/auth-flow";
import { MobileBackBar } from "@/components/nav/MobileBackBar";

export const Route = createFileRoute("/onboarding/tour")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Welcome — Selah Guided Way" }] }),
  component: TourPage,
});

function TourPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !user) return;
    markSignedInState(user.id);
    if (user.provider === "firebase") {
      setName(user.displayName ?? user.email?.split("@")[0] ?? null);
      import("@/integrations/firebase/client")
        .then(({ getFirebaseUserProfile }) => getFirebaseUserProfile(user.id))
        .then((profile) => {
          if (profile?.displayName) setName(profile.displayName);
        })
        .catch(() => {});
      return;
    }
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        const n = (data?.display_name as string | null) ?? (user.email?.split("@")[0] ?? null);
        setName(n);
      });
  }, [user, loading]);

  const first = name?.split(" ")[0] ?? "friend";

  const features = [
    {
      icon: Sparkles,
      tone: "text-truth",
      title: "Truth",
      desc: "Share a struggle, emotion, or question in your own words. Explore verified Scripture across Bible versions with clear context.",
    },
    {
      icon: BookMarked,
      tone: "text-truth",
      title: "Bible",
      desc: "Read the whole truth chapter by chapter, highlight verses, and keep saved Scripture close at hand.",
    },
    {
      icon: Globe2,
      tone: "text-prayer",
      title: "Prayer Map",
      desc: "See where believers are praying around the world. Share your own and commit to pray for others.",
    },
    {
      icon: Search,
      tone: "text-primary",
      title: "Prayer Board",
      desc: "Browse the shared prayer board by theme, commit to pray, or opt in to mutual connections.",
    },
  ];

  function exploreAsGuest() {
    if (typeof window !== "undefined") localStorage.setItem(GUEST_KEY, "true");
    navigate({ to: HOME_ROUTE });
  }

  return (
    <div className="min-h-[100dvh] flex flex-col px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-6 sm:px-6 md:px-8 md:py-10 max-w-2xl mx-auto w-full animate-fade-in">
      <MobileBackBar label="Back to Truth" fallbackTo="/truth" />
      <div className="flex-1 flex flex-col justify-center space-y-6 sm:space-y-8 py-4">
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-primary">Welcome{name ? `, ${first}` : ""}</p>
          <h1 className="text-3xl md:text-[38px] md:leading-[1.15] font-semibold tracking-tight text-balance">
            Here&apos;s what&apos;s inside Selah Guided Way.
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground">Quiet spaces for Truth Search, Saved Bookmarks, Connections, and community prayer — use any of them, anytime.</p>
        </div>

        <ul className="space-y-3">
          {features.map((f, i) => {
            const Icon = f.icon;
            return (
              <li
                key={f.title}
                className="selah-card p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4 animate-fade-up"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <div className="shrink-0 inline-flex h-10 w-10 items-center justify-center rounded-full bg-background/60 border border-border">
                  <Icon className={`h-4 w-4 ${f.tone}`} />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium">{f.title}</p>
                  <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="sticky bottom-0 space-y-3 pt-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-background via-background/95 to-transparent">
        {user ? (
          <button
            onClick={() => navigate({ to: HOME_ROUTE, replace: true })}
            className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-cta px-6 py-3 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:scale-[1.01] active:scale-[0.99]"
          >
            Enter Selah Guided Way <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <>
            <Link
              to={SIGN_IN_ROUTE}
              className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-cta px-6 py-3 text-sm font-medium text-primary-foreground shadow-soft"
            >
              {loading ? "One moment…" : "Sign in to continue"} <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="text-center text-xs text-muted-foreground">
              <button
                type="button"
                onClick={exploreAsGuest}
                className="inline-flex min-h-9 items-center px-1 text-foreground hover:underline underline-offset-4"
              >
                Or look around first
              </button>{" "}
              — signing in keeps your verses and prayers.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
