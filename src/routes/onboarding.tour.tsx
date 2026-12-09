import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, BookMarked, Compass, Globe2, Search, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { GUEST_KEY } from "@/components/onboarding/OnboardingLayout";
import { HOME_ROUTE, SIGN_IN_ROUTE, markSignedInState } from "@/lib/auth-flow";

export const Route = createFileRoute("/onboarding/tour")({
  head: () => ({ meta: [{ title: "Welcome — Selah" }] }),
  component: TourPage,
});

function TourPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !user) return;
    markSignedInState();
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle()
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
      title: "Truth Search",
      desc: "Type a struggle. We surface verses from across the Bible, with their original context.",
    },
    {
      icon: Compass,
      tone: "text-primary",
      title: "Topic Discovery",
      desc: "Ask any personal question or theme and explore verified Scripture across translations.",
    },
    {
      icon: BookMarked,
      tone: "text-truth",
      title: "Bible & Journal",
      desc: "Read full chapters, highlight verses, and keep private reflections in one quiet place.",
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
      title: "Prayer Search",
      desc: "Filter prayers by country and category. Commit to pray or send a quiet word of encouragement.",
    },
  ];

  function exploreAsGuest() {
    if (typeof window !== "undefined") localStorage.setItem(GUEST_KEY, "true");
    navigate({ to: HOME_ROUTE });
  }

  return (
    <div className="min-h-[100dvh] flex flex-col px-5 py-10 md:px-8 md:py-14 max-w-2xl mx-auto w-full animate-fade-in">
      <div className="flex-1 flex flex-col justify-center space-y-8">
        <div className="space-y-2">
          <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Welcome{name ? `, ${first}` : ""}</p>
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-balance">
            Here's what's inside Selah.
          </h1>
          <p className="text-muted-foreground">Quiet spaces for Scripture, prayer, and reflection — use any of them, anytime.</p>
        </div>

        <ul className="space-y-3">
          {features.map((f, i) => {
            const Icon = f.icon;
            return (
              <li
                key={f.title}
                className="selah-card p-5 flex items-start gap-4 animate-fade-up"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <div className="shrink-0 inline-flex h-10 w-10 items-center justify-center rounded-full bg-background/60 border border-border">
                  <Icon className={`h-4 w-4 ${f.tone}`} />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium">{f.title}</p>
                  <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="sticky bottom-0 space-y-3 pt-6 pb-2 bg-gradient-to-t from-background via-background/90 to-transparent">
        {user ? (
          <button
            onClick={() => navigate({ to: HOME_ROUTE, replace: true })}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-cta px-6 py-3 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:scale-[1.01] active:scale-[0.99]"
          >
            Enter Selah <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <>
            <Link
              to={SIGN_IN_ROUTE}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-cta px-6 py-3 text-sm font-medium text-primary-foreground shadow-soft"
            >
              {loading ? "One moment…" : "Sign in to continue"} <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="text-center text-xs text-muted-foreground">
              <button
                type="button"
                onClick={exploreAsGuest}
                className="text-foreground hover:underline underline-offset-4"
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
