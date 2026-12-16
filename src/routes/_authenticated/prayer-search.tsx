import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search, HandHeart, MessageCircle, RefreshCw, X } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { listPrayerRequests, offerPrayer, respondToRequest, type PrayerRequestRow } from "@/lib/prayer.functions";
import { listFirebasePrayers, offerFirebasePrayer } from "@/integrations/firebase/client";
import { guessCountry } from "@/lib/regions";
import { useCountries } from "@/hooks/use-countries";
import { categoryColor } from "@/lib/mapStyle";
import { LoadingScreen } from "@/components/LoadingScreen";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { PrayersReceived } from "@/components/prayer/PrayersReceived";

export const Route = createFileRoute("/_authenticated/prayer-search")({
  head: () => ({ meta: [{ title: "Prayer Search — Selah" }] }),
  component: PrayerSearchPage,
});

const CATEGORIES = ["Anxiety", "Family", "Faith", "Healing", "Provision", "Direction"] as const;
const PAGE_SIZE = 20;

function PrayerSearchPage() {
  const { user } = useAuth();
  const countries = useCountries();
  const qc = useQueryClient();
  const list = useServerFn(listPrayerRequests);
  const pray = useServerFn(offerPrayer);
  const respond = useServerFn(respondToRequest);

  const [country, setCountry] = useState<string>("");
  const [cat, setCat] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [encourageFor, setEncourageFor] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const isFirebase = user?.provider === "firebase";

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["prayer-requests", user?.provider],
    enabled: Boolean(user),
    queryFn: async () => {
      if (isFirebase && user) {
        try {
          const rows = await listFirebasePrayers(user.id);
          return { items: rows as PrayerRequestRow[], error: null };
        } catch (err) {
          return { items: [] as PrayerRequestRow[], error: err instanceof Error ? err.message : "Couldn't load prayers." };
        }
      }
      return list();
    },
    staleTime: 30_000,
  });

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const loadError = data?.error ?? null;

  const filtered = useMemo(() => {
    let rows = items;
    if (cat) rows = rows.filter(r => (r.category ?? "").toLowerCase() === cat.toLowerCase());
    if (country) {
      const region = countries.find(r => r.code === country);
      if (region) {
        rows = rows.filter(r => r.lat != null && r.lng != null && guessCountry(r.lat as number, r.lng as number) === region.name);
      }
    }
    return rows;
  }, [items, cat, country, countries]);

  const visible = filtered.slice(0, page * PAGE_SIZE);
  const hasMore = filtered.length > visible.length;

  const prayMut = useMutation({
    mutationFn: async (id: string) => {
      if (isFirebase) {
        await offerFirebasePrayer(id);
      } else {
        await pray({ data: { requestId: id } });
      }
    },
    onSuccess: () => {
      toast.success("You committed to pray.");
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
    },
    onError: () => toast.error("Couldn't record prayer."),
  });

  const encourageMut = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: string }) => {
      if (isFirebase) return;
      await respond({ data: { requestId: id, body } });
    },
    onSuccess: () => { toast.success("Encouragement sent. Waiting for approval."); setEncourageFor(null); setNote(""); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 pb-12 sm:px-6 md:px-8 md:py-14 space-y-6 sm:space-y-8 animate-fade-in">
      <header>
        <span className="inline-flex items-center gap-2 rounded-full bg-gradient-prayer px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
          <Search className="h-3 w-3" /> Prayer Search
        </span>
        <h1 className="mt-4 text-3xl font-semibold md:text-[42px]">Find prayers to lift up.</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
          Filter by country and category. Commit to pray, or send a quiet word of encouragement.
        </p>
      </header>

      {loadError && (
        <div className="selah-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p className="text-muted-foreground">Couldn't load prayer requests right now.</p>
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Retry
          </button>
        </div>
      )}

      <section className="selah-card p-4 md:p-5 space-y-3.5">
        <div className="flex flex-wrap gap-2 items-center">
          <label className="text-xs font-medium text-muted-foreground">Country</label>
          <select
            value={country}
            onChange={(e) => { setCountry(e.target.value); setPage(1); }}
            className="min-h-11 max-w-full min-w-0 flex-1 sm:flex-initial truncate rounded-full border border-border bg-card px-3.5 py-2 text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="">Anywhere</option>
            {countries.map(r => <option key={r.code} value={r.code}>{r.name}</option>)}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => { setCat(null); setPage(1); }}
            aria-pressed={cat === null}
            className={cn("inline-flex min-h-10 items-center rounded-full px-4 py-2 text-xs font-medium border transition-all active:scale-[0.97]",
              cat === null ? "bg-foreground text-background border-transparent" : "bg-card border-border text-foreground hover:border-primary/40")}
          >
            All
          </button>
          {CATEGORIES.map(c => {
            const active = cat === c;
            const color = categoryColor(c);
            return (
              <button
                key={c}
                onClick={() => { setCat(active ? null : c); setPage(1); }}
                aria-pressed={active}
                style={active ? { backgroundColor: color, borderColor: color, color: "#fff" } : undefined}
                className={cn("inline-flex min-h-10 items-center rounded-full px-4 py-2 text-xs font-medium border transition-all active:scale-[0.97]",
                  !active && "bg-card border-border text-foreground hover:border-primary/40")}
              >
                <span className="inline-flex items-center gap-1.5">
                  {!active && <span className="h-2 w-2 rounded-full" style={{ background: color }} />}
                  {c}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {isLoading ? (
        <LoadingScreen variant="inline" caption="Gathering prayers…" />
      ) : visible.length === 0 ? (
        <div className="selah-card p-6 text-center text-sm text-muted-foreground">
          No prayers match these filters yet.
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? "prayer" : "prayers"} found
          </p>
          <ul className="space-y-3">
            {visible.map(r => {
              const isOwn = user?.id === r.user_id;
              const where = r.lat != null && r.lng != null ? guessCountry(r.lat as number, r.lng as number) : null;
              return (
                <li key={r.id} className="selah-card p-4 md:p-5 space-y-3 animate-fade-up">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {r.category && (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-white"
                            style={{ background: categoryColor(r.category) }}
                          >
                            {r.category}
                          </span>
                        )}
                        {where && (
                          <span className="text-[11px] text-muted-foreground">📍 {where}</span>
                        )}
                        {r.status === "answered" && (
                          <span className="text-[10px] uppercase tracking-[0.2em] text-success">Answered</span>
                        )}
                      </div>
                      <p className="text-sm text-foreground/90 leading-relaxed">
                        {r.anonymous && where ? `A quiet prayer from ${where}.` : r.message}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                      </p>
                    </div>
                  </div>

                  {isOwn && <PrayersReceived requestId={r.id} />}

                  {!isOwn && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => prayMut.mutate(r.id)}
                        disabled={prayMut.isPending}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-gradient-prayer px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50 active:scale-[0.97]"
                      >
                        <HandHeart className="h-3.5 w-3.5" /> Commit to pray
                      </button>
                      <button
                        onClick={() => { setEncourageFor(r.id); setNote(""); }}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 py-2 text-xs font-medium hover:bg-accent active:scale-[0.97]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> Encourage
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => setPage(p => p + 1)}
                className="min-h-11 w-full sm:w-auto rounded-full bg-card border border-border px-5 py-2.5 text-sm font-medium hover:bg-accent"
              >
                Show more
              </button>
            </div>
          )}
        </>
      )}

      {encourageFor && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/20 backdrop-blur-sm animate-fade-in" onClick={() => setEncourageFor(null)}>
          <div className="max-h-[88dvh] overflow-y-auto w-full md:max-w-md selah-card rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:m-3 space-y-4 animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium">Send encouragement</h2>
              <button onClick={() => setEncourageFor(null)} aria-label="Close" className="-mr-1.5 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Your message goes to the person who shared this prayer once approved.
            </p>
            <textarea
              autoFocus
              rows={4}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="A short word of support…"
              className="w-full rounded-2xl border border-border bg-background/60 p-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setEncourageFor(null)} className="min-h-11 rounded-full px-5 py-2 text-sm bg-card border border-border hover:bg-accent">Cancel</button>
              <button
                onClick={() => encourageMut.mutate({ id: encourageFor, body: note.trim() })}
                disabled={!note.trim() || encourageMut.isPending}
                className="min-h-11 rounded-full bg-gradient-cta px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
              >
                {encourageMut.isPending ? "Sending…" : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
