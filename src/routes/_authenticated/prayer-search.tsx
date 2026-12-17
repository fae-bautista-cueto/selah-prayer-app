import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  HandHeart,
  MessageCircle,
  Pin,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
  createPrayerRequest,
  listPrayerRequests,
  offerPrayer,
  respondToRequest,
  type PrayerRequestRow,
} from "@/lib/prayer.functions";
import {
  createFirebasePrayer,
  listFirebasePrayers,
  offerFirebasePrayer,
} from "@/integrations/firebase/client";
import { guessCountry } from "@/lib/regions";
import { categoryColor } from "@/lib/mapStyle";
import { LoadingScreen } from "@/components/LoadingScreen";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { PrayersReceived } from "@/components/prayer/PrayersReceived";

export const Route = createFileRoute("/_authenticated/prayer-search")({
  head: () => ({ meta: [{ title: "Prayer Board — Selah" }] }),
  component: PrayerSearchPage,
});

const CATEGORIES = ["Anxiety", "Family", "Faith", "Healing", "Provision", "Direction"] as const;
const STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "answered", label: "Answered" },
] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number]["id"];
type BoardPrayerRow = PrayerRequestRow & { prayCount?: number };

const PAGE_SIZE = 24;

function PrayerSearchPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const list = useServerFn(listPrayerRequests);
  const createPrayer = useServerFn(createPrayerRequest);
  const pray = useServerFn(offerPrayer);
  const respond = useServerFn(respondToRequest);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [cat, setCat] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const [prayedIds, setPrayedIds] = useState<Record<string, boolean>>({});
  const [prayingId, setPrayingId] = useState<string | null>(null);

  const [encourageFor, setEncourageFor] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const [composerOpen, setComposerOpen] = useState(false);
  const [newMessage, setNewMessage] = useState("");
  const [newCategory, setNewCategory] = useState<string>("");
  const [newAnonymous, setNewAnonymous] = useState(false);

  const isFirebase = user?.provider === "firebase";

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["prayer-requests", user?.provider],
    enabled: Boolean(user),
    queryFn: async () => {
      if (isFirebase && user) {
        try {
          const rows = await listFirebasePrayers(user.id);
          return { items: rows as BoardPrayerRow[], error: null };
        } catch (err) {
          return {
            items: [] as BoardPrayerRow[],
            error: err instanceof Error ? err.message : "Couldn't load prayers.",
          };
        }
      }
      const res = await list();
      return { items: res.items as BoardPrayerRow[], error: res.error };
    },
    staleTime: 30_000,
  });

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const loadError = data?.error ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (cat && (r.category ?? "").toLowerCase() !== cat.toLowerCase()) return false;
      if (q) {
        const where =
          r.lat != null && r.lng != null ? guessCountry(r.lat, r.lng).toLowerCase() : "";
        const categoryText = (r.category ?? "").toLowerCase();
        const messageText =
          r.anonymous && where ? `a quiet prayer from ${where}` : r.message.toLowerCase();
        if (!messageText.includes(q) && !where.includes(q) && !categoryText.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [items, statusFilter, cat, query]);

  const visible = filtered.slice(0, page * PAGE_SIZE);
  const hasMore = filtered.length > visible.length;
  const hasActiveFilters = Boolean(query.trim() || cat || statusFilter !== "all");

  const prayMut = useMutation({
    mutationFn: async (id: string) => {
      setPrayingId(id);
      if (isFirebase) {
        await offerFirebasePrayer(id);
      } else {
        await pray({ data: { requestId: id } });
      }
      return id;
    },
    onSuccess: (id) => {
      setPrayedIds((prev) => ({ ...prev, [id]: true }));
      toast.success("You lifted this prayer up.");
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
    },
    onError: () => toast.error("Couldn't record prayer."),
    onSettled: () => setPrayingId(null),
  });

  const encourageMut = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: string }) => {
      if (isFirebase) return;
      await respond({ data: { requestId: id, body } });
    },
    onSuccess: () => {
      toast.success("Encouragement sent. Waiting for approval.");
      setEncourageFor(null);
      setNote("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const pinPrayerMut = useMutation({
    mutationFn: async () => {
      const trimmed = newMessage.trim();
      if (!trimmed) throw new Error("Please write a prayer request first.");
      if (isFirebase && user) {
        await createFirebasePrayer(user.id, {
          message: trimmed,
          anonymous: newAnonymous,
          category: newCategory || undefined,
        });
      } else {
        await createPrayer({
          data: {
            message: trimmed,
            anonymous: newAnonymous,
            category: newCategory || undefined,
          },
        });
      }
    },
    onSuccess: () => {
      toast.success("Pinned to the prayer board.");
      setNewMessage("");
      setNewCategory("");
      setNewAnonymous(false);
      setComposerOpen(false);
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't pin your prayer."),
  });

  function clearFilters() {
    setQuery("");
    setCat(null);
    setStatusFilter("all");
    setPage(1);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-14 sm:px-6 md:px-8 md:py-12 space-y-6 animate-fade-in">
      {/* Editorial Header + Pin CTA */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.18em] text-primary">
            <Pin className="h-3.5 w-3.5" /> Prayer Board
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance md:text-[40px] md:leading-[1.12]">
            Find prayers to lift up.
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Check the community board, pause to pray for someone, or pin a request of your own.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="inline-flex min-h-11 w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-prayer px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-all hover:opacity-95 active:scale-[0.98] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" /> Pin a prayer
        </button>
      </header>

      {loadError && (
        <div className="selah-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p className="text-muted-foreground">Couldn't load the prayer board right now.</p>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} /> Retry
          </button>
        </div>
      )}

      {/* Zero-Friction Board Filter Strip */}
      <section aria-label="Filter prayers" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search prayers or places…"
              aria-label="Search prayers or places"
              className="min-h-11 w-full rounded-full border border-border bg-card pl-10 pr-10 text-base sm:text-sm text-foreground placeholder:text-muted-foreground/75 focus:outline-none focus:ring-2 focus:ring-ring"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Prayer status"
            className="inline-flex self-start sm:self-auto rounded-full border border-border bg-card p-1"
          >
            {STATUS_FILTERS.map((opt) => {
              const active = statusFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.id);
                    setPage(1);
                  }}
                  aria-pressed={active}
                  className={cn(
                    "min-h-9 rounded-full px-3.5 text-xs font-medium whitespace-nowrap transition-colors",
                    active
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Single-row thumb-scrollable category rail on mobile, clean wrap on desktop */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap sm:overflow-visible">
          <button
            type="button"
            onClick={() => {
              setCat(null);
              setPage(1);
            }}
            aria-pressed={cat === null}
            className={cn(
              "inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-4 py-2 text-xs font-medium transition-all active:scale-[0.97]",
              cat === null
                ? "border-transparent bg-foreground text-background"
                : "border-border bg-card text-foreground hover:border-primary/40",
            )}
          >
            All topics
          </button>
          {CATEGORIES.map((c) => {
            const active = cat === c;
            const color = categoryColor(c);
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCat(active ? null : c);
                  setPage(1);
                }}
                aria-pressed={active}
                style={
                  active ? { backgroundColor: color, borderColor: color, color: "#fff" } : undefined
                }
                className={cn(
                  "inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-4 py-2 text-xs font-medium transition-all active:scale-[0.97]",
                  !active && "border-border bg-card text-foreground hover:border-primary/40",
                )}
              >
                <span className="inline-flex items-center gap-1.5">
                  {!active && (
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                  )}
                  {c}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs text-muted-foreground">
          <p className="tabular-nums">
            {isLoading
              ? "Checking the board…"
              : `${filtered.length} ${filtered.length === 1 ? "prayer" : "prayers"} on the board`}
          </p>
          <div className="flex items-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="font-medium text-primary hover:underline"
              >
                Clear filters
              </button>
            )}
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {/* Tactile Community Bulletin Board */}
      {isLoading ? (
        <div className="rounded-3xl border border-border/70 bg-secondary/35 p-6 sm:p-10">
          <LoadingScreen variant="inline" caption="Gathering prayers from the board…" />
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-border/70 bg-secondary/35 px-6 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-card border border-border text-primary shadow-soft">
            <Pin className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-foreground">
            {hasActiveFilters ? "No pinned prayers match right now" : "The board is quiet for now"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
            {hasActiveFilters
              ? "Try clearing your search or switching topics to see more requests."
              : "Be the first to pin a prayer request for the community to lift up."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-border bg-card px-5 py-2 text-sm font-medium text-foreground hover:bg-accent"
              >
                Show all prayers
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gradient-prayer px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft"
              >
                <Plus className="h-4 w-4" /> Pin the first prayer
              </button>
            )}
          </div>
        </div>
      ) : (
        <section
          aria-label="Community prayer notes"
          className="rounded-3xl border border-border/70 bg-secondary/35 p-3.5 sm:p-5 md:p-6 space-y-5"
        >
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 sm:gap-5">
            {visible.map((r) => {
              const isOwn = user?.id === r.user_id;
              const where =
                r.lat != null && r.lng != null ? guessCountry(r.lat, r.lng) : null;
              const hasPrayed = Boolean(prayedIds[r.id]);
              const isPrayingThis = prayingId === r.id && prayMut.isPending;
              const baseCount = typeof r.prayCount === "number" ? r.prayCount : 0;
              const displayCount = baseCount + (hasPrayed && !isFirebase ? 1 : 0);
              const pinTint = r.category ? categoryColor(r.category) : "hsl(var(--primary))";
              const noteBody =
                r.anonymous && where ? `A quiet prayer from ${where}.` : r.message;

              return (
                <li
                  key={r.id}
                  className="group flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-5 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md animate-fade-up"
                >
                  <div>
                    {/* Subtle pinned-note thumbtack marker */}
                    <div className="mb-3.5 flex justify-center" aria-hidden="true">
                      <span
                        className="h-2.5 w-2.5 rounded-full ring-2 ring-background shadow-xs"
                        style={{ backgroundColor: pinTint }}
                      />
                    </div>

                    {/* Zero-pill inline metadata */}
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                      {r.category && (
                        <span
                          className="font-semibold tracking-wide"
                          style={{ color: categoryColor(r.category) }}
                        >
                          {r.category}
                        </span>
                      )}
                      {r.category && <span aria-hidden="true">·</span>}
                      {where && (
                        <>
                          <span>{where}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</span>
                      {r.status === "answered" && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-success">Answered</span>
                        </>
                      )}
                    </div>

                    {/* Prayer Note Text */}
                    <p className="mt-3 text-[15px] leading-relaxed text-foreground whitespace-pre-line break-words">
                      {noteBody}
                    </p>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-5 border-t border-border/60 pt-3.5 space-y-3">
                    {isOwn ? (
                      <>
                        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground/80">Pinned by you</span>
                          {displayCount > 0 && (
                            <span className="inline-flex items-center gap-1 tabular-nums text-primary">
                              <HandHeart className="h-3.5 w-3.5" />
                              {displayCount} {displayCount === 1 ? "prayer" : "prayers"}
                            </span>
                          )}
                        </div>
                        <PrayersReceived requestId={r.id} />
                      </>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => prayMut.mutate(r.id)}
                            disabled={isPrayingThis}
                            className={cn(
                              "inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-all active:scale-[0.97] disabled:opacity-50",
                              hasPrayed
                                ? "border border-primary/25 bg-primary/10 text-primary"
                                : "bg-gradient-prayer text-primary-foreground shadow-soft hover:opacity-95",
                            )}
                          >
                            {hasPrayed ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <HandHeart className="h-3.5 w-3.5" />
                            )}
                            <span>{hasPrayed ? "Prayed" : "Pray"}</span>
                            {displayCount > 0 && (
                              <span className="tabular-nums opacity-85">· {displayCount}</span>
                            )}
                          </button>

                          {!isFirebase && (
                            <button
                              type="button"
                              onClick={() => {
                                setEncourageFor(r.id);
                                setNote("");
                              }}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-background/60 px-3.5 py-2 text-xs font-medium text-foreground hover:bg-accent active:scale-[0.97]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" /> Encourage
                            </button>
                          )}
                        </div>

                        {r.anonymous && (
                          <span className="text-[11px] text-muted-foreground">Anonymous</span>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                className="min-h-11 w-full sm:w-auto rounded-full border border-border bg-card px-6 py-2.5 text-sm font-medium text-foreground shadow-soft hover:bg-accent"
              >
                Show more prayers
              </button>
            </div>
          )}
        </section>
      )}

      {/* Pin a Prayer Composer Modal */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/20 backdrop-blur-sm animate-fade-in"
          onClick={() => setComposerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pin-prayer-title"
            className="max-h-[88dvh] overflow-y-auto w-full md:max-w-lg selah-card rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-6 md:m-3 space-y-4 animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 id="pin-prayer-title" className="text-base font-semibold text-foreground">
                  Pin a prayer to the board
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Share what you'd like others to lift up with you.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label="Close"
                className="-mr-1.5 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <textarea
                autoFocus
                rows={4}
                maxLength={1000}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Write a prayer request…"
                className="w-full rounded-2xl border border-border bg-background/60 p-3.5 text-base sm:text-sm text-foreground placeholder:text-muted-foreground/75 focus:outline-none focus:ring-2 focus:ring-ring resize-none"
              />
              <p className="text-right text-[11px] tabular-nums text-muted-foreground">
                {newMessage.length}/1000
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Topic (optional)</p>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => {
                  const active = newCategory === c;
                  const color = categoryColor(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewCategory(active ? "" : c)}
                      aria-pressed={active}
                      style={
                        active
                          ? { backgroundColor: color, borderColor: color, color: "#fff" }
                          : undefined
                      }
                      className={cn(
                        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all",
                        !active &&
                          "border-border bg-card text-foreground hover:border-primary/40",
                      )}
                    >
                      {!active && (
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                      )}
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border/80 bg-background/50 px-3.5 py-2.5 text-sm">
              <div>
                <span className="font-medium text-foreground">Post anonymously</span>
                <p className="text-xs text-muted-foreground">
                  Keep your name private on the board.
                </p>
              </div>
              <input
                type="checkbox"
                checked={newAnonymous}
                onChange={(e) => setNewAnonymous(e.target.checked)}
                className="h-5 w-5 rounded border-border accent-primary"
              />
            </label>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="min-h-11 rounded-full border border-border bg-card px-5 py-2 text-sm font-medium hover:bg-accent"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => pinPrayerMut.mutate()}
                disabled={!newMessage.trim() || pinPrayerMut.isPending}
                className="min-h-11 rounded-full bg-gradient-prayer px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
              >
                {pinPrayerMut.isPending ? "Pinning…" : "Pin prayer"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Encourage Modal (Supabase path) */}
      {encourageFor && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/20 backdrop-blur-sm animate-fade-in"
          onClick={() => setEncourageFor(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="encourage-title"
            className="max-h-[88dvh] overflow-y-auto w-full md:max-w-md selah-card rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:m-3 space-y-4 animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="encourage-title" className="text-sm font-semibold">
                Send encouragement
              </h2>
              <button
                type="button"
                onClick={() => setEncourageFor(null)}
                aria-label="Close"
                className="-mr-1.5 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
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
              <button
                type="button"
                onClick={() => setEncourageFor(null)}
                className="min-h-11 rounded-full border border-border bg-card px-5 py-2 text-sm hover:bg-accent"
              >
                Cancel
              </button>
              <button
                type="button"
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
