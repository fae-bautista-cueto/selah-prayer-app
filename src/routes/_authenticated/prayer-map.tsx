import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listPrayerRequests, offerPrayer, createPrayerRequest,
  markPrayerAnswered, removePrayerRequest, respondToRequest, requestConnect, reportContent,
  type PrayerRequestRow,
} from "@/lib/prayer.functions";
import { useAuth } from "@/hooks/use-auth";
import { useState, useMemo } from "react";
import { toast } from "sonner";
import { Globe2, HandHeart, X, RefreshCw, MoreVertical, Flag, Link2, MessageCircle, CheckCircle2, Trash2, Pencil } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { WorldMap } from "@/components/prayer-map/WorldMap";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/prayer-map")({
  component: PrayerMapPage,
});

const CATEGORIES = ["Anxiety", "Family", "Faith", "Healing", "Provision", "Direction"] as const;

function PrayerMapPage() {
  const { user } = useAuth();
  const list = useServerFn(listPrayerRequests);
  const pray = useServerFn(offerPrayer);
  const create = useServerFn(createPrayerRequest);
  const markAns = useServerFn(markPrayerAnswered);
  const remove = useServerFn(removePrayerRequest);
  const respond = useServerFn(respondToRequest);
  const connect = useServerFn(requestConnect);
  const report = useServerFn(reportContent);
  const qc = useQueryClient();

  const [selected, setSelected] = useState<PrayerRequestRow | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [cat, setCat] = useState<string>("");
  const [anon, setAnon] = useState(true);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["prayer-requests"],
    queryFn: () => list(),
    staleTime: 30_000,
  });

  const items = data?.items ?? [];
  const loadError = data?.error ?? null;

  const filtered = useMemo(
    () => filter ? items.filter(r => (r.category ?? "").toLowerCase() === filter.toLowerCase()) : items,
    [items, filter],
  );

  const points = useMemo(
    () => filtered.filter(r => r.lat != null && r.lng != null).map(r => ({ id: r.id, lat: r.lat as number, lng: r.lng as number })),
    [filtered],
  );
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    points.forEach(p => {
      const k = `${Math.round(p.lat)}_${Math.round(p.lng)}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    });
    return m;
  }, [points]);

  const pinless = useMemo(() => filtered.filter(r => r.lat == null || r.lng == null), [filtered]);
  const byId = useMemo(() => new Map(items.map(r => [r.id, r])), [items]);

  const m = useMutation({
    mutationFn: (id: string) => pray({ data: { requestId: id } }),
    onSuccess: () => { toast.success("Held in prayer."); qc.invalidateQueries({ queryKey: ["prayer-requests"] }); },
    onError: () => toast.error("Couldn't record prayer."),
  });

  const submitMut = useMutation({
    mutationFn: () => create({ data: {
      message: msg.trim(), anonymous: anon,
      category: cat || undefined,
      lat: pin?.lat, lng: pin?.lng,
    }}),
    onSuccess: () => {
      toast.success("Prayer shared.");
      setMsg(""); setCat(""); setPin(null);
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function ownAction(fn: () => Promise<unknown>, msg: string) {
    fn().then(() => { toast.success(msg); qc.invalidateQueries({ queryKey: ["prayer-requests"] }); setSelected(null); setOpenMenu(null); })
      .catch((e: Error) => toast.error(e.message));
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 pb-32 md:px-8 md:py-14 space-y-8 animate-fade-in">
      <header>
        <span className="inline-flex items-center gap-2 rounded-full bg-[var(--gradient-prayer)] px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
          <Globe2 className="h-3 w-3" /> The Prayer Map
        </span>
        <h1 className="mt-4 text-3xl font-semibold md:text-[42px]">Prayer around the world.</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
          Quiet prayers from believers around the world.
          <a href="#guidelines" className="ml-2 underline underline-offset-4 hover:text-foreground">Community guidelines</a>
        </p>
      </header>

      {loadError && (
        <div className="selah-card flex items-center justify-between gap-3 p-4 text-sm">
          <p className="text-muted-foreground">Couldn't load prayer requests right now.</p>
          <button onClick={() => refetch()} disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gradient-cta)] px-3.5 py-1.5 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50">
            <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} /> Retry
          </button>
        </div>
      )}

      {/* Category filter chips */}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setFilter(null)} aria-pressed={filter === null}
          className={cn("rounded-full px-3.5 py-1.5 text-xs font-medium border transition-all active:scale-[0.97]",
            filter === null ? "bg-[var(--gradient-cta)] text-primary-foreground border-transparent" : "bg-card border-border text-foreground hover:border-primary/40")}>
          All
        </button>
        {CATEGORIES.map(c => {
          const active = filter === c;
          return (
            <button key={c} onClick={() => setFilter(active ? null : c)} aria-pressed={active}
              className={cn("rounded-full px-3.5 py-1.5 text-xs font-medium border transition-all active:scale-[0.97]",
                active ? "bg-[var(--gradient-cta)] text-primary-foreground border-transparent" : "bg-card border-border text-foreground hover:border-primary/40")}>
              {c}
            </button>
          );
        })}
      </div>

      <div className="selah-card relative overflow-hidden p-3 md:p-5">
        <div className="pointer-events-none absolute inset-0 opacity-60 bg-[var(--gradient-hero)]" />
        <div className="relative">
          <WorldMap points={points} pin={pin}
            onSelect={(id) => setSelected(byId.get(id) ?? null)}
            onPlace={(lat, lng) => setPin({ lat, lng })}
          />
        </div>
        {isLoading ? (
          <p className="text-xs text-center text-muted-foreground py-3">…</p>
        ) : points.length === 0 && !loadError ? (
          <p className="text-xs text-center text-muted-foreground py-3">
            {filter ? `No ${filter.toLowerCase()} prayers placed yet.` : "No prayers placed on the map yet. Be the first below."}
          </p>
        ) : null}
      </div>

      {/* Inline submission form */}
      <section className="selah-card p-4 md:p-5 space-y-3">
        <div>
          <h2 className="text-sm font-medium">Share a prayer</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Tap the map above to drop a pin (optional).</p>
        </div>
        <textarea value={msg} onChange={e => setMsg(e.target.value)} placeholder="What can we pray for?"
          rows={3} maxLength={1000}
          className="w-full rounded-2xl border border-border bg-background/60 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
        />
        <div className="flex flex-wrap gap-2">
          <select value={cat} onChange={e => setCat(e.target.value)}
            className="rounded-full border border-border bg-card px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-ring">
            <option value="">Category…</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <input type="checkbox" checked={anon} onChange={e => setAnon(e.target.checked)} className="rounded" /> Anonymous
          </label>
          {pin && <span className="text-[11px] text-muted-foreground">📍 {pin.lat.toFixed(1)}, {pin.lng.toFixed(1)} <button onClick={() => setPin(null)} className="underline ml-1">clear</button></span>}
          <button onClick={() => submitMut.mutate()} disabled={!msg.trim() || submitMut.isPending}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[var(--gradient-prayer)] px-4 py-1.5 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50">
            {submitMut.isPending ? "…" : "Share prayer"}
          </button>
        </div>
      </section>

      {pinless.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Recent prayers</h2>
          <ul className="space-y-2">
            {pinless.slice(0, 20).map(r => (
              <li key={r.id} className="selah-card p-4 animate-fade-up">
                <div className="flex items-start justify-between gap-3">
                  <button onClick={() => setSelected(r)} className="flex-1 text-left">
                    <div className="flex items-center gap-2">
                      {r.category && <span className="text-[10px] uppercase tracking-[0.2em] text-prayer">{r.category}</span>}
                      {r.status === "answered" && <span className="text-[10px] uppercase tracking-[0.2em] text-success">Answered</span>}
                    </div>
                    <p className="mt-1 line-clamp-3 text-sm text-foreground/90">{r.message}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</p>
                  </button>
                  <div className="relative">
                    <button onClick={() => setOpenMenu(openMenu === r.id ? null : r.id)} aria-label="More" className="text-muted-foreground hover:text-foreground p-1 rounded-full hover:bg-accent">
                      <MoreVertical className="h-4 w-4" />
                    </button>
                    {openMenu === r.id && (
                      <div className="absolute right-0 top-8 z-10 selah-card p-1 min-w-[180px] text-sm">
                        {r.user_id === user?.id ? (
                          <>
                            <button onClick={() => ownAction(() => markAns({ data: { id: r.id } }), "Marked answered.")}
                              className="w-full text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Mark answered
                            </button>
                            <button onClick={() => ownAction(() => remove({ data: { id: r.id } }), "Removed.")}
                              className="w-full text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2 text-destructive">
                              <Trash2 className="h-3.5 w-3.5" /> Remove
                            </button>
                          </>
                        ) : (
                          <>
                            <button onClick={() => respond({ data: { requestId: r.id } }).then(() => { toast.success("Sent. Waiting for approval."); setOpenMenu(null); }).catch((e: Error) => toast.error(e.message))}
                              className="w-full text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2">
                              <MessageCircle className="h-3.5 w-3.5" /> Respond
                            </button>
                            <button onClick={() => connect({ data: { requestId: r.id, recipientId: r.user_id } }).then(() => { toast.success("Connect request sent."); setOpenMenu(null); }).catch((e: Error) => toast.error(e.message))}
                              className="w-full text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2">
                              <Link2 className="h-3.5 w-3.5" /> Request to connect
                            </button>
                            <button onClick={() => report({ data: { subjectType: "prayer", subjectId: r.id } }).then(() => { toast.success("Reported."); setOpenMenu(null); qc.invalidateQueries({ queryKey: ["prayer-requests"] }); }).catch((e: Error) => toast.error(e.message))}
                              className="w-full text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2 text-destructive">
                              <Flag className="h-3.5 w-3.5" /> Report
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p id="guidelines" className="text-xs text-muted-foreground text-center pt-4">
        Selah is a support space — not a platform for doctrine, debate, or recruitment. Be kind. Be honest.
      </p>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/20 backdrop-blur-sm animate-fade-in" onClick={() => setSelected(null)}>
          <div className="w-full md:max-w-md selah-card p-6 m-3 space-y-4 animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                {selected.category && <p className="text-[10px] uppercase tracking-[0.2em] text-prayer">{selected.category}</p>}
                <p className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(selected.created_at), { addSuffix: true })}</p>
                {selected.lat != null && selected.lng != null && (() => {
                  const c = counts.get(`${Math.round(selected.lat)}_${Math.round(selected.lng)}`) ?? 1;
                  return <p className="text-[11px] text-muted-foreground mt-1">{c} prayer{c > 1 ? "s" : ""} in this region</p>;
                })()}
              </div>
              <button onClick={() => setSelected(null)} aria-label="Close" className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>
            <p className="text-base leading-relaxed text-foreground">{selected.message}</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => m.mutate(selected.id)} disabled={m.isPending}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--gradient-prayer)] px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50">
                <HandHeart className="h-4 w-4" /> Pray for this
              </button>
              {selected.user_id !== user?.id ? (
                <>
                  <button onClick={() => respond({ data: { requestId: selected.id } }).then(() => toast.success("Sent. Waiting for approval.")).catch((e: Error) => toast.error(e.message))}
                    className="inline-flex items-center gap-1.5 rounded-full bg-card border border-border px-3.5 py-2 text-xs hover:bg-accent">
                    <MessageCircle className="h-3.5 w-3.5" /> Respond
                  </button>
                  <button onClick={() => connect({ data: { requestId: selected.id, recipientId: selected.user_id } }).then(() => toast.success("Connect request sent.")).catch((e: Error) => toast.error(e.message))}
                    className="inline-flex items-center gap-1.5 rounded-full bg-card border border-border px-3.5 py-2 text-xs hover:bg-accent">
                    <Link2 className="h-3.5 w-3.5" /> Connect
                  </button>
                </>
              ) : (
                <button onClick={() => ownAction(() => markAns({ data: { id: selected.id } }), "Marked answered.")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-card border border-border px-3.5 py-2 text-xs hover:bg-accent">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark answered
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
