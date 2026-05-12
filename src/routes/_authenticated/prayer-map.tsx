import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPrayerRequests, offerPrayer, type PrayerRequestRow } from "@/lib/prayer.functions";
import { useState, useMemo } from "react";
import { toast } from "sonner";
import { Globe2, HandHeart, Plus, X, RefreshCw } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { WorldMap } from "@/components/prayer-map/WorldMap";

export const Route = createFileRoute("/_authenticated/prayer-map")({
  component: PrayerMapPage,
});

function PrayerMapPage() {
  const list = useServerFn(listPrayerRequests);
  const pray = useServerFn(offerPrayer);
  const qc = useQueryClient();
  const [selected, setSelected] = useState<PrayerRequestRow | null>(null);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["prayer-requests"],
    queryFn: () => list(),
    staleTime: 30_000,
  });

  const items = data?.items ?? [];
  const loadError = data?.error ?? null;

  const m = useMutation({
    mutationFn: (id: string) => pray({ data: { requestId: id } }),
    onSuccess: () => {
      toast.success("Held in prayer.");
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
    },
    onError: () => toast.error("Couldn't record prayer."),
  });

  const points = useMemo(
    () =>
      items
        .filter((r) => r.lat != null && r.lng != null)
        .map((r) => ({ id: r.id, lat: r.lat as number, lng: r.lng as number })),
    [items],
  );

  const pinless = useMemo(() => items.filter((r) => r.lat == null || r.lng == null), [items]);
  const byId = useMemo(() => new Map(items.map((r) => [r.id, r])), [items]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 pb-32 md:px-8 md:py-14 space-y-8 animate-fade-in">
      <header className="flex items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-[var(--gradient-prayer)] px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
            <Globe2 className="h-3 w-3" /> The Prayer Map
          </span>
          <h1 className="mt-4 text-3xl font-semibold md:text-[42px]">Prayer around the world.</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Quiet prayers from believers around the world.
          </p>
        </div>
        <Link
          to="/prayer-map/new"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--gradient-prayer)] px-3.5 py-2 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:scale-[1.02]"
        >
          <Plus className="h-3.5 w-3.5" /> Request
        </Link>
      </header>

      {loadError && (
        <div className="glass flex items-center justify-between gap-3 p-4 text-sm shadow-soft">
          <p className="text-muted-foreground">Couldn't load prayer requests right now.</p>
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gradient-cta)] px-3.5 py-1.5 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} /> Retry
          </button>
        </div>
      )}

      <div className="glass relative overflow-hidden p-3 shadow-soft md:p-5">
        <div className="pointer-events-none absolute inset-0 opacity-60 bg-[var(--gradient-hero)]" />
        <div className="relative">
          <WorldMap
            points={points}
            onSelect={(id) => setSelected(byId.get(id) ?? null)}
          />
        </div>
        {isLoading ? (
          <p className="text-xs text-center text-muted-foreground py-3">…</p>
        ) : points.length === 0 && !loadError ? (
          <p className="text-xs text-center text-muted-foreground py-3">
            No prayers placed on the map yet. Be the first.
          </p>
        ) : null}
      </div>

      {pinless.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Recent prayers
          </h2>
          <ul className="space-y-2">
            {pinless.slice(0, 20).map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => setSelected(r)}
                  className="glass w-full text-left p-4 shadow-soft transition-transform hover:scale-[1.005] animate-fade-up"
                >
                  <div className="flex items-center justify-between gap-3">
                    {r.category && (
                      <span className="text-[10px] uppercase tracking-[0.2em] text-prayer">{r.category}</span>
                    )}
                    <span className="text-[11px] text-muted-foreground">
                      {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm text-foreground/90">{r.message}</p>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/20 backdrop-blur-sm animate-fade-in"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full md:max-w-md glass p-6 m-3 space-y-4 animate-fade-up shadow-soft"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                {selected.category && (
                  <p className="text-[10px] uppercase tracking-[0.2em] text-prayer">{selected.category}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {formatDistanceToNow(new Date(selected.created_at), { addSuffix: true })}
                </p>
              </div>
              <button
                onClick={() => setSelected(null)}
                aria-label="Close"
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-base leading-relaxed text-foreground">{selected.message}</p>
            <button
              onClick={() => m.mutate(selected.id)}
              disabled={m.isPending}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--gradient-prayer)] px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
            >
              <HandHeart className="h-4 w-4" /> Pray for this
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
