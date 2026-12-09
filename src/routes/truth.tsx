import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useMemo, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useServerFn } from "@tanstack/react-start";
import { generateGuidance } from "@/lib/guidance.functions";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Compass, Search, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { SoftSignupModal } from "@/components/SoftSignupModal";
import { consumeTrialAction, trialRemaining, trialExhausted, trialAlreadyCounted, TRIAL_LIMIT } from "@/lib/trial";
import { searchLocalBible } from "@/lib/bible-search";

export const Route = createFileRoute("/truth")({
  head: () => ({
    meta: [
      { title: "Truth — Selah" },
      { name: "description", content: "Search your struggle and find biblical truth from across the Bible." },
    ],
  }),
  component: TruthPage,
});

const CHIPS = ["Anxiety", "Fear", "Grief", "Anger", "Lust", "Confusion"] as const;
const TAG_MAP: Record<string, string> = {
  Anxiety: "anxiety", Fear: "fear", Grief: "grief", Anger: "anger", Lust: "lust", Confusion: "confusion",
};

type Verse = {
  id: string; reference: string; text: string;
  book_category: string; tags: string[]; why_applies: string | null;
};

function TruthPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [emotion, setEmotion] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{ q: string; e: string | null } | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [diving, setDiving] = useState<string | null>(null);
  const [signupOpen, setSignupOpen] = useState(false);
  const [signupForced, setSignupForced] = useState(false);
  const [remaining, setRemaining] = useState<number>(TRIAL_LIMIT);
  const [showTour, setShowTour] = useState(false);

  useEffect(() => {
    setRemaining(trialRemaining());
    if (typeof window !== "undefined" && !localStorage.getItem("selah:tour-truth")) {
      setShowTour(true);
    }
  }, []);

  const { data: profileIdentity } = useQuery({
    queryKey: ["profile-identity", user?.id],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async () => {
      if (!user?.id) return null;
      const { data: row } = await supabase
        .from("profiles")
        .select("display_name, avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      return {
        name: (row?.display_name as string | null) ?? (user.email?.split("@")[0] ?? null),
        avatar: (row?.avatar_url as string | null) ?? null,
      };
    },
  });
  const greetName = user ? (profileIdentity?.name ?? user.email?.split("@")[0] ?? null) : null;

  const generate = useServerFn(generateGuidance);

  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["truth-search", submitted?.q ?? "", submitted?.e ?? ""],
    enabled: submitted !== null,
    queryFn: async () => {
      const tag = submitted?.e ? TAG_MAP[submitted.e] : null;
      let q = supabase.from("verses").select("*").limit(50);
      if (tag) q = q.contains("tags", [tag]);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      let rows = (data ?? []) as Verse[];
      const needle = submitted?.q?.toLowerCase() ?? "";
      if (needle.length > 1) {
        if (!tag) {
          for (const [kw, t] of Object.entries(TAG_MAP)) {
            if (needle.includes(kw.toLowerCase())) { rows = rows.filter(v => v.tags.includes(t)); break; }
          }
        }
        rows = rows
          .map(v => ({ v, s: (v.text.toLowerCase().includes(needle) ? 2 : 0) + (v.reference.toLowerCase().includes(needle) ? 1 : 0) }))
          .sort((a, b) => b.s - a.s)
          .map(x => x.v);
      }
      const seen = new Set<string>();
      const diverse: Verse[] = [];
      for (const v of rows) {
        if (!seen.has(v.book_category)) { diverse.push(v); seen.add(v.book_category); }
        if (diverse.length >= 5) break;
      }
      for (const v of rows) {
        if (diverse.length >= 5) break;
        if (!diverse.includes(v)) diverse.push(v);
      }
      // Top up from the local WEB Bible so a search always finds Scripture.
      if (diverse.length < 5) {
        const extra = await searchLocalBible(supabase, {
          query: submitted?.q,
          tag,
          limit: 5 - diverse.length,
        });
        const have = new Set(diverse.map((v) => v.reference));
        for (const v of extra) if (!have.has(v.reference)) diverse.push(v as Verse);
      }
      return diverse.slice(0, 5);
    },
    staleTime: 30_000,
  });

  // A "use" = one completed Truth search for a new set of terms. Counted only once
  // results come back, and never for repeats of the same search.
  const searchKey = submitted ? `search:${submitted.q.toLowerCase()}|${submitted.e ?? ""}` : null;

  useEffect(() => {
    if (user || !searchKey || isFetching || isError || data === undefined) return;
    const { remaining: r } = consumeTrialAction(searchKey);
    setRemaining(r);
  }, [user, searchKey, isFetching, isError, data]);

  /** Blocks a new search when the guest is out of uses (browsing stays free). */
  function canStartSearch(key: string): boolean {
    if (user) return true;
    if (!trialExhausted() || trialAlreadyCounted(key)) return true;
    setSignupForced(true);
    setSignupOpen(true);
    return false;
  }

  function startSearch(q: string, e: string | null) {
    const key = `search:${q.toLowerCase()}|${e ?? ""}`;
    if (!canStartSearch(key)) return;
    dismissTour();
    setSubmitted({ q, e });
  }

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!query.trim() && !emotion) return;
    startSearch(query.trim(), emotion);
  }

  function toggleEmotion(c: string) {
    const next = emotion === c ? null : c;
    setEmotion(next);
    // Selecting/deselecting a feeling alone is free; it only searches when there's something to search.
    if (next || query.trim()) startSearch(query.trim(), next);
  }

  async function goDeeper(verse: Verse) {
    if (user) {
      setDiving(verse.id);
      try {
        const { sessionId } = await generate({
          data: {
            input: query.trim() || verse.reference,
            category: emotion ?? undefined,
            reference: verse.reference,
          },
        });
        navigate({ to: "/truth/$sessionId", params: { sessionId } });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn't go deeper.");
        setDiving(null);
      }
      return;
    }
    // Guest: reading the inline context preview is browsing — it never costs a use.
    setExpanded(expanded === verse.id ? null : verse.id);
  }

  function dismissTour() {
    if (!showTour) return;
    setShowTour(false);
    if (typeof window !== "undefined") localStorage.setItem("selah:tour-truth", "1");
  }

  const results = useMemo(() => data ?? [], [data]);
  const showTrialChip = !user;
  const discoverQuery = [submitted?.q, submitted?.e].filter(Boolean).join(" ").trim();

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 pb-32 md:px-8 md:py-14 space-y-8 animate-fade-in">
      <header className="space-y-3">
        <span className="inline-flex items-center gap-2 rounded-full bg-gradient-truth px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
          <Sparkles className="h-3 w-3" /> The Truth Layer
        </span>
        {greetName && (
          <p className="text-sm text-muted-foreground">Hello, <span className="text-foreground font-medium">{greetName.split(" ")[0]}</span>.</p>
        )}
        <h1 className="text-3xl md:text-[42px] font-semibold tracking-tight text-balance">
          What are you going through?
        </h1>
        <p className="text-muted-foreground text-pretty">
          Search a struggle or tap an emotion. We'll surface verses from across the Bible.
        </p>
        {showTrialChip && (
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-[11px] text-muted-foreground">
              {remaining > 0 ? (
                <>
                  <span className="text-foreground font-medium">{remaining} of {TRIAL_LIMIT}</span> free searches left
                </>
              ) : (
                <span className="text-foreground font-medium">You've used all {TRIAL_LIMIT} free searches</span>
              )}
            </p>
            <p className="text-[11px] text-muted-foreground/80">
              One search counts as one use. Reading verses, opening context, and browsing are always free.
            </p>
          </div>
        )}
      </header>

      <form onSubmit={submit} className="selah-card selah-glow p-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="I'm anxious about the future…"
              className="w-full min-w-0 bg-transparent py-3 pl-10 pr-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
          </div>
          <button
            type="submit"
            aria-label="Find truth"
            disabled={!query.trim() && !emotion}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-cta px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-70 active:scale-[0.97] transition"
          >
            <span>Find Truth</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>

      {showTour && !user && (
        <p className="text-xs text-center text-muted-foreground -mt-4 animate-fade-in">
          Type a word, or tap a feeling below. You have {remaining} free tries.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {CHIPS.map((c) => {
          const active = emotion === c;
          return (
            <button
              key={c} type="button" onClick={() => toggleEmotion(c)}
              aria-pressed={active}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-medium border transition-all active:scale-[0.97]",
                active
                  ? "bg-gradient-cta text-primary-foreground border-transparent shadow-soft"
                  : "bg-background/60 text-foreground border-border hover:border-primary/40"
              )}
            >
              {c}
            </button>
          );
        })}
      </div>

      {submitted && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
              {isFetching
                ? "Searching…"
                : isError
                  ? "Search interrupted"
                  : `${results.length} ${results.length === 1 ? "verse" : "verses"} for you`}
            </h2>
            {discoverQuery && !isFetching && (
              <Link
                to="/discover"
                search={{ q: discoverQuery }}
                className="inline-flex items-center gap-1 text-xs text-primary hover:underline underline-offset-4"
              >
                <Compass className="h-3.5 w-3.5" />
                Explore deeper in Discover
                <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </div>

          {isError && !isFetching && (
            <div className="selah-card p-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                We couldn't complete that search right now.
              </p>
              <button
                type="button"
                onClick={() => refetch()}
                className="rounded-full bg-gradient-cta px-4 py-1.5 text-xs font-medium text-primary-foreground shadow-soft"
              >
                Try again
              </button>
            </div>
          )}

          {!isError && results.length === 0 && !isFetching && (
            <p className="selah-card p-5 text-sm text-muted-foreground">
              Nothing matched yet. Try a different word, pick an emotion, or explore this topic in{" "}
              <Link
                to="/discover"
                search={discoverQuery ? { q: discoverQuery } : {}}
                className="text-primary hover:underline underline-offset-4"
              >
                Discover
              </Link>
              .
            </p>
          )}

          <ul className="space-y-3">
            {results.map((v) => {
              const isOpen = expanded === v.id;
              const isDiving = diving === v.id;
              return (
                <li key={v.id} className="selah-card p-4 md:p-5 space-y-3 animate-fade-up">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.25em] text-truth">{v.reference}</p>
                    <p className="mt-2 text-base leading-relaxed text-foreground">{v.text}</p>
                    {v.why_applies && (
                      <p className="mt-2 text-xs text-muted-foreground italic">{v.why_applies}</p>
                    )}
                  </div>
                  <button
                    onClick={() => goDeeper(v)}
                    disabled={isDiving}
                    aria-expanded={isOpen}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50 active:scale-[0.97]"
                  >
                    {isDiving ? "Opening…" : "Go deeper"}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  {isOpen && !user && (
                    <div className="rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground leading-relaxed animate-fade-in space-y-2.5">
                      <p>
                        <span className="font-medium text-foreground">A glimpse of context.</span>{" "}
                        This passage sits in the <span className="font-medium">{v.book_category.replace(/-/g, " ")}</span> writings of Scripture.
                        {v.why_applies ? ` ${v.why_applies}` : ""}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <p className="text-[11px] text-muted-foreground/85">
                          Sign in to read the full historical context and save this verse to your journal.
                        </p>
                        <button
                          type="button"
                          onClick={() => { setSignupForced(false); setSignupOpen(true); }}
                          className="shrink-0 rounded-full bg-primary px-3 py-1 text-[11px] font-medium text-primary-foreground hover:opacity-90"
                        >
                          Sign in
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!submitted && (
        <div className="text-xs text-center text-muted-foreground py-6 space-y-2">
          <p>Type a struggle or tap an emotion to begin.</p>
          <p>
            Want to explore a deeper question across Bible translations?{" "}
            <Link to="/discover" className="text-primary hover:underline underline-offset-4">
              Try Topic Discovery
            </Link>
          </p>
        </div>
      )}

      <SoftSignupModal
        open={signupOpen}
        onClose={() => setSignupOpen(false)}
        forced={signupForced}
        title={signupForced ? "Create an account to keep going" : undefined}
        reason={
          signupForced
            ? "You've used your free previews. Create a free account to continue searching, praying, and saving what speaks to you."
            : "Create a free account to read the full historical context and save verses to your private journal."
        }
      />
    </div>
  );
}
